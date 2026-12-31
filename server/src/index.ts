import './env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import QRCode from 'qrcode';
import { pool } from './db/pool.js';
import { requireAdmin, requireRoles, requireUsher } from './middleware/auth.js';
import { requestToPay, getRequestToPayStatus } from './services/momo.js';
import { sendSMS } from './services/sms.js';
import { getUploadUrl } from './services/r2.js';
import { getEmailDeliveryStatus, sendEmail } from './services/email.js';
import { renderEmailTemplate } from './services/email-template.js';
import { createTicketCode } from './services/ticket-code.js';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type {
  AdminPasswordRecord, PaymentSettingsRecord, ProgramRecord,
  PageSettingsRecord, RegistrationProgramRecord, RegistrationRecord
} from './db/records.js';

const app = express();
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));

const htmlEscape = (value: string): string => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '"': '&quot;',
    "'": '&#39;',
    '<': '&lt;',
    '>': '&gt;'
  };
  return value.replace(/[&"'<>]/g, character => entities[character]);
};

const xmlEscape = (value: string): string => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
    '<': '&lt;',
    '>': '&gt;'
  };
  return value.replace(/[&"'<>]/g, character => entities[character]);
};

const isTicketCodeCollision = (error: unknown): boolean =>
  typeof error === 'object'
  && error !== null
  && 'code' in error
  && error.code === '23505'
  && 'constraint' in error
  && error.constraint === 'registrations_ticket_code_key';
const pricingTiersSchema = z.array(z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  price_ghs: z.coerce.number().finite().min(0).max(1_000_000),
  benefits: z.array(z.string().trim().min(1).max(500)).max(30)
}).strict()).max(20).superRefine((tiers, context) => {
  if (new Set(tiers.map(tier => tier.id)).size !== tiers.length) {
    context.addIssue({ code: 'custom', message: 'Tier IDs must be unique' });
  }
});
const slugifyProgramName = (name: string): string =>
  name.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'program';

async function uniqueProgramSlug(name: string, excludeId?: string): Promise<string> {
  const baseSlug = slugifyProgramName(name);
  for (let suffix = 1; ; suffix += 1) {
    const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
    const existing = excludeId
      ? await pool.query('SELECT 1 FROM programs WHERE slug=$1 AND id<>$2 LIMIT 1', [slug,excludeId])
      : await pool.query('SELECT 1 FROM programs WHERE slug=$1 LIMIT 1', [slug]);
    if (!existing.rows.length) return slug;
  }
}

const normalizePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('233')) return `0${digits.slice(3)}`;
  return digits.startsWith('0') ? digits : `0${digits}`;
};

type MessageVariables = Record<string, string | number | null | undefined>;

const applyMessageTemplate = (template: string, values: MessageVariables): string =>
  template.replace(/\{([a-z_]+)\}/gi, (token, key: string) => {
    const value = values[key];
    return value === undefined || value === null ? token : String(value);
  });

async function loadPageSettings(): Promise<Record<string, unknown>> {
  const { rows } = await pool.query<PageSettingsRecord>('SELECT page_settings FROM platform_settings WHERE id=1');
  return rows[0]?.page_settings || {};
}

function messageTemplate(settings: Record<string, unknown>, key: string, fallback: string): string {
  const value = settings[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

async function sendTrackedSms(
  phone: string,
  message: string,
  purpose: string,
  programId?: string,
  registrationId?: string
): Promise<'SENT' | 'SKIPPED' | 'FAILED'> {
  let status: 'SENT' | 'SKIPPED' | 'FAILED' = 'SENT';
  let providerResponse: string | null = null;
  let errorMessage: string | null = null;
  try {
    const result = await sendSMS(phone, message);
    if (typeof result === 'object') status = 'SKIPPED';
    else providerResponse = result;
  } catch (error: unknown) {
    status = 'FAILED';
    errorMessage = error instanceof Error ? error.message : 'SMS delivery failed';
  }
  await pool.query(
    `INSERT INTO sms_logs (registration_id,program_id,purpose,recipient,message,status,provider_response,error)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [registrationId || null,programId || null,purpose,phone,message,status,providerResponse,errorMessage]
  );
  return status;
}

async function sendTrackedEmail(
  to: string,
  subject: string,
  body: string,
  heading = subject,
  preheader = '',
  ticketCode?: string
): Promise<'SENT' | 'SKIPPED' | 'FAILED'> {
  let status: 'SENT' | 'SKIPPED' | 'FAILED' = 'SENT';
  let errorMessage: string | null = null;
  let html = '';
  try {
    const attachments = ticketCode ? [{
      filename: 'success-africa-ticket-qr.png',
      content: await QRCode.toBuffer(ticketCode, { type: 'png', width: 440, margin: 2 }),
      cid: 'ticket-qr'
    }] : [];
    const emailBody = ticketCode
      ? `${body}\n\nYour ticket QR code is included below for quick check-in.`
      : body;
    html = renderEmailTemplate({
      heading,
      body: emailBody,
      preheader,
      includeTicketQrCode: Boolean(ticketCode)
    });
    const result = await sendEmail(to, subject, emailBody, html, attachments);
    if (!result.sent) {
      status = 'SKIPPED';
      errorMessage = 'No SMTP or Resend email provider is configured';
    }
  } catch (error: unknown) {
    status = 'FAILED';
    errorMessage = error instanceof Error ? error.message : 'Email delivery failed';
  }
  await pool.query(
    `INSERT INTO email_logs (recipient,subject,body,status,error) VALUES ($1,$2,$3,$4,$5)`,
    [to,subject,html || body,status,errorMessage]
  );
  return status;
}

type BroadcastRecipient = {
  id: string;
  program_id: string;
  full_name: string;
  phone: string;
  email: string;
  ticket_code: string;
  program: string;
  date_display: string | null;
  venue: string | null;
  city: string | null;
};

type DeliveryStatus = 'SENT' | 'SKIPPED' | 'FAILED';

async function loadBroadcastRecipients(
  programId: string | null,
  channel: 'sms' | 'email'
): Promise<BroadcastRecipient[]> {
  const fields = `r.id,r.program_id,r.full_name,r.phone,BTRIM(r.email) AS email,r.ticket_code,p.title AS program,p.date_display,p.venue,p.city`;
  const eligibility = `r.communications_opt_in=true AND r.payment_status IN ('FREE','PAID')`;
  if (programId) {
    const { rows } = await pool.query<BroadcastRecipient>(`
      SELECT ${fields}
      FROM registrations r JOIN programs p ON p.id=r.program_id
      WHERE r.program_id=$1 AND ${eligibility}
      ORDER BY r.created_at DESC,r.id DESC`, [programId]);
    return rows;
  }

  const phoneDigits = `REGEXP_REPLACE(r.phone,'[^0-9]','','g')`;
  const normalizedPhone = `(CASE WHEN ${phoneDigits} LIKE '233%' THEN '0' || SUBSTRING(${phoneDigits} FROM 4) WHEN ${phoneDigits} LIKE '0%' THEN ${phoneDigits} ELSE '0' || ${phoneDigits} END)`;
  const destination = channel === 'sms' ? normalizedPhone : 'LOWER(BTRIM(r.email))';
  const { rows } = await pool.query<BroadcastRecipient>(`
    SELECT DISTINCT ON (${destination}) ${fields}
    FROM registrations r JOIN programs p ON p.id=r.program_id
    WHERE ${eligibility}
    ORDER BY ${destination},r.created_at DESC,r.id DESC`);
  return rows;
}

function summarizeDeliveries(statuses: DeliveryStatus[]) {
  return {
    recipients: statuses.length,
    sent: statuses.filter(status => status === 'SENT').length,
    skipped: statuses.filter(status => status === 'SKIPPED').length,
    failed: statuses.filter(status => status === 'FAILED').length
  };
}

function broadcastVariables(recipient: BroadcastRecipient): MessageVariables {
  return {
    name: recipient.full_name,
    ticket_code: recipient.ticket_code,
    program: recipient.program,
    date: recipient.date_display || '',
    venue: recipient.venue || '',
    city: recipient.city || ''
  };
}

async function sendVolunteerPaymentConfirmation(application: {
  program_id: string;
  program_title: string;
  full_name: string;
  email: string;
  phone: string;
  amount_due_ghs: string | number;
}): Promise<void> {
  const amount = `GHS ${Number(application.amount_due_ghs).toFixed(2)}`;
  await sendTrackedEmail(
    application.email,
    `Volunteer fee payment confirmed · ${application.program_title}`,
    `Hello ${application.full_name},\n\nYour volunteer application fee of ${amount} for ${application.program_title} has been confirmed. Your application is now ready for review. The volunteer application fee is non-refundable.`
  );
  await sendTrackedSms(
    application.phone,
    `Your volunteer application fee of ${amount} for ${application.program_title} is confirmed and your application is ready for review.`,
    'volunteer_payment_confirmed',
    application.program_id
  );
}

async function inviteAdmin(email: string, role: 'SUPER_ADMIN' | 'PROGRAM_ADMIN' | 'USHER' | 'FINANCE', name = 'Administrator'): Promise<'SENT' | 'SKIPPED' | 'FAILED'> {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const { rows } = await pool.query<{ email: string }>(
    `UPDATE admin_roles
     SET invitation_token_hash=$1,invitation_expires_at=NOW()+INTERVAL '48 hours'
     WHERE LOWER(email)=LOWER($2) AND role=$3 AND active=true
     RETURNING email`,
    [tokenHash,email,role]
  );
  if (!rows.length) throw new Error('Admin account not found');
  const baseUrl = (process.env.CLIENT_URL || 'https://www.lecgroup.org').replace(/\/$/, '');
  const setupUrl = `${baseUrl}/admin/?set-password=${encodeURIComponent(token)}`;
  const roleLabel = {
    SUPER_ADMIN: 'super administrator',
    PROGRAM_ADMIN: 'program administrator',
    USHER: 'usher',
    FINANCE: 'finance'
  }[role];
  return sendTrackedEmail(
    email,
    `Create your LEC Group ${roleLabel} password`,
    `Hello ${name},\n\nYour ${roleLabel} account has been added. Create your own password using this secure link:\n\n${setupUrl}\n\nThis link expires in 48 hours. If you did not expect this invitation, you can ignore this email.`
  );
}

const formQuestionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  label: z.string().trim().min(1).max(160),
  type: z.enum(['short_text','paragraph','email','number','date','single_choice','multiple_choice','dropdown','checkbox']),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(120)).max(30),
  allow_other: z.boolean().optional().default(false),
  system: z.boolean().optional().default(false),
  visible: z.boolean().optional().default(true)
});

type FormKey = 'registration' | 'masterclass' | 'partner' | 'volunteer';

const httpUrlSchema = z.string().trim().url().refine(value => /^https?:\/\//i.test(value), 'URL must use HTTP or HTTPS');
const imageUrlSchema = z.union([httpUrlSchema, z.string().trim().regex(/^\/(?!\/).+/, 'Use an absolute URL or a site-relative path')]);
const optionalSocialUrlSchema = z.string().trim().max(2048).refine(value => value === '' || httpUrlSchema.safeParse(value).success).optional();
const socialLinksSchema = z.object({
  social_facebook: optionalSocialUrlSchema,
  social_instagram: optionalSocialUrlSchema,
  social_linkedin: optionalSocialUrlSchema,
  social_youtube: optionalSocialUrlSchema,
  social_twitter: optionalSocialUrlSchema
});
const notificationTemplatesSchema = z.object({
  registration_email_subject: z.string().trim().max(200).optional(),
  registration_email_heading: z.string().trim().max(200).optional(),
  registration_email_preheader: z.string().trim().max(500).optional(),
  registration_email_body: z.string().trim().max(5000).optional(),
  registration_sms_template: z.string().trim().max(500).optional(),
  waitlist_email_subject: z.string().trim().max(200).optional(),
  waitlist_email_heading: z.string().trim().max(200).optional(),
  waitlist_email_preheader: z.string().trim().max(500).optional(),
  waitlist_email_body: z.string().trim().max(5000).optional(),
  event_reminder_sms_template: z.string().trim().max(500).optional(),
  post_event_sms_template: z.string().trim().max(500).optional()
});
const optionalText = (limit = 5000) => z.string().trim().max(limit).nullable().optional();
const optionalOrder = z.coerce.number().int().min(0).optional();
const optionalPublished = z.boolean().optional();
const contentUpdateSchemas = {
  speakers: z.object({
    name: z.string().trim().min(1).max(160).optional(),
    role: optionalText(160),
    organization: optionalText(200),
    bio: optionalText(),
    photo_url: optionalText(2048),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  testimonials: z.object({
    quote: z.string().trim().min(1).max(5000).optional(),
    person_name: z.string().trim().min(1).max(160).optional(),
    person_role: optionalText(200),
    photo_url: optionalText(2048),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  itinerary_items: z.object({
    date_label: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    venue: optionalText(200),
    time_label: optionalText(100),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  impact_stats: z.object({
    value: z.string().trim().min(1).max(80).optional(),
    label: z.string().trim().min(1).max(160).optional(),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  media_items: z.object({
    title: optionalText(200),
    image_url: imageUrlSchema.optional(),
    caption: optionalText(2000),
    category: optionalText(120),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  program_agenda: z.object({
    program_id: z.string().uuid().optional(),
    time_label: optionalText(100),
    title: z.string().trim().min(1).max(200).optional(),
    description: optionalText(5000),
    speaker_name: optionalText(160),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  faqs: z.object({
    question: z.string().trim().min(1).max(500).optional(),
    answer: z.string().trim().min(1).max(5000).optional(),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict(),
  sponsors: z.object({
    name: z.string().trim().min(1).max(160).optional(),
    logo_url: imageUrlSchema.optional(),
    website_url: z.string().trim().max(2048).refine(value => !value || httpUrlSchema.safeParse(value).success).nullable().optional(),
    tier: optionalText(120),
    published: optionalPublished,
    sort_order: optionalOrder
  }).strict()
};

class FormAnswerError extends Error {}

async function validateCustomAnswers(formKey: FormKey, answers: unknown): Promise<Record<string, unknown>> {
  const parsedAnswers = z.record(z.string(), z.unknown()).parse(answers ?? {});
  const result = await pool.query<{ fields: Array<z.infer<typeof formQuestionSchema>> }>(
    'SELECT fields FROM form_definitions WHERE form_key=$1',
    [formKey]
  );
  const fields = result.rows[0]?.fields ?? [];
  const allowedIds = new Set(fields.map(field => field.id));
  const unknownId = Object.keys(parsedAnswers).find(id => !allowedIds.has(id));
  if (unknownId) throw new FormAnswerError(`Unknown form question: ${unknownId}`);

  for (const field of fields) {
    if (field.visible === false) {
      delete parsedAnswers[field.id];
      continue;
    }
    const answer = parsedAnswers[field.id];
    const isEmpty = answer === undefined || answer === null || answer === '' || (Array.isArray(answer) && answer.length === 0);
    if (field.required && isEmpty) throw new FormAnswerError(`${field.label} is required`);
    if (isEmpty) continue;

    if (field.type === 'checkbox') {
      if (typeof answer !== 'boolean') throw new FormAnswerError(`${field.label} must be answered with true or false`);
    } else if (field.type === 'multiple_choice') {
      if (!Array.isArray(answer)
        || answer.length > field.options.length + Number(field.allow_other)
        || new Set(answer).size !== answer.length
        || answer.some(value => typeof value !== 'string' || value.length > 5000)) {
        throw new FormAnswerError(`Select valid answers for ${field.label}`);
      }
      const otherAnswers = answer.filter((value): value is string =>
        typeof value === 'string' && !field.options.includes(value)
      );
      if (otherAnswers.length > 1 || otherAnswers.some(value => !value.trim()) || (otherAnswers.length > 0 && !field.allow_other)) {
        throw new FormAnswerError(`Select valid answers for ${field.label}`);
      }
    } else {
      if (typeof answer !== 'string') throw new FormAnswerError(`${field.label} must be text`);
      if (field.type === 'single_choice' && !field.options.includes(answer) && !(field.allow_other && answer.trim())) {
        throw new FormAnswerError(`Select a valid option for ${field.label}`);
      }
      if (field.type === 'dropdown' && !field.options.includes(answer)) {
        throw new FormAnswerError(`Select a valid option for ${field.label}`);
      }
      if (field.type === 'email' && !z.email().safeParse(answer).success) throw new FormAnswerError(`${field.label} must be a valid email address`);
      if (field.type === 'number' && (!answer.trim() || !Number.isFinite(Number(answer)))) throw new FormAnswerError(`${field.label} must be a number`);
      if (field.type === 'date' && !z.iso.date().safeParse(answer).success) throw new FormAnswerError(`${field.label} must be a valid date`);
      if (answer.length > 5000) throw new FormAnswerError(`${field.label} is too long`);
    }
  }
  return parsedAnswers;
}

app.get('/api/health', async (_, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Health check could not reach the database', error);
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});

app.get('/api/forms/:formKey', async (req, res, next) => {
  try {
    const key = z.enum(['registration','masterclass','partner','volunteer']).parse(req.params.formKey);
    const { rows } = await pool.query('SELECT fields FROM form_definitions WHERE form_key=$1', [key]);
    res.json(rows[0]?.fields || []);
  } catch (error) { next(error); }
});

const formKeySchema = z.enum(['registration','masterclass','partner','volunteer']);

function validateFormFields(fieldsValue: unknown): Array<z.infer<typeof formQuestionSchema>> {
  const fields = z.array(formQuestionSchema).max(30).parse(fieldsValue);
  const ids = fields.map(field => field.id);
  if (new Set(ids).size !== ids.length) throw new FormAnswerError('Question IDs must be unique');
  if (fields.some(field => field.allow_other && !['single_choice','multiple_choice'].includes(field.type))) {
    throw new FormAnswerError('The Other answer is only available for multiple-choice and checkbox questions');
  }
  if (fields.some(field => field.allow_other && field.options.includes(`__LECGROUP_OTHER_OPTION__:${field.id}`))) {
    throw new FormAnswerError('An answer option uses a reserved value');
  }
  if (fields.some(field => field.system && field.required && !field.visible)) {
    throw new FormAnswerError('Required built-in questions cannot be hidden');
  }
  if (fields.some(field => {
    const normalizedOptions = field.options.map(option => option.trim().toLowerCase());
    return new Set(normalizedOptions).size !== normalizedOptions.length;
  })) {
    throw new FormAnswerError('Answer choices must be unique, ignoring case and surrounding spaces');
  }
  if (fields.some(field => ['single_choice','multiple_choice','dropdown'].includes(field.type) && field.options.length === 0)) {
    throw new FormAnswerError('Choice questions must have at least one answer option');
  }
  return fields;
}

async function saveFormDefinitions(
  keys: Array<z.infer<typeof formKeySchema>>,
  fieldsValue: unknown
): Promise<Record<string, Array<z.infer<typeof formQuestionSchema>>>> {
  const fields = validateFormFields(fieldsValue);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const saved: Record<string, Array<z.infer<typeof formQuestionSchema>>> = {};
    for (const key of keys) {
      const { rows: currentRows } = await client.query<{ fields: Array<z.infer<typeof formQuestionSchema>> }>(
        'SELECT fields FROM form_definitions WHERE form_key=$1 FOR UPDATE',
        [key]
      );
      const currentSystemFields = (currentRows[0]?.fields || []).filter(field => field.system);
      let fieldsForForm = fields;
      if (keys.length > 1) {
        fieldsForForm = [...currentSystemFields, ...fields.filter(field => !field.system)];
      } else {
        const incomingSystemFields = new Map(fields.filter(field => field.system).map(field => [field.id, field]));
        if (currentSystemFields.some(field => !incomingSystemFields.has(field.id))) {
          throw new FormAnswerError('Built-in questions cannot be removed');
        }
        if (currentSystemFields.some(field => incomingSystemFields.get(field.id)?.type !== field.type)) {
          throw new FormAnswerError('Built-in question types cannot be changed');
        }
      }
      const validatedFields = validateFormFields(fieldsForForm);
      const { rows } = await client.query(
        `INSERT INTO form_definitions (form_key,fields,updated_at) VALUES ($1,$2::jsonb,NOW())
         ON CONFLICT (form_key) DO UPDATE SET fields=EXCLUDED.fields,updated_at=NOW() RETURNING fields`,
        [key,JSON.stringify(validatedFields)]
      );
      saved[key] = rows[0].fields;
      await client.query(
        `INSERT INTO audit_logs (action,entity_type,details) VALUES ('form.updated','form',$1)`,
        [JSON.stringify({ form_key: key, field_count: validatedFields.length })]
      );
    }
    await client.query('COMMIT');
    return saved;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

app.put('/api/admin/forms/:formKey', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const key = formKeySchema.parse(req.params.formKey);
    const saved = await saveFormDefinitions([key], req.body.fields);
    res.json(saved[key]);
  } catch (error) { next(error); }
});

app.put('/api/admin/forms', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      form_keys: z.array(formKeySchema).min(1).max(4)
    }).parse(req.body);
    if (new Set(data.form_keys).size !== data.form_keys.length) {
      return res.status(400).json({ error: 'Form targets must be unique' });
    }
    const saved = await saveFormDefinitions(data.form_keys, req.body.fields);
    res.json(saved);
  } catch (error) { next(error); }
});

app.get('/api/programs', async (_, res, next) => {
  try {
    const { rows } = await pool.query<ProgramRecord & { remaining_seats: string }>(`
      SELECT p.*, GREATEST(p.capacity - COUNT(r.id) FILTER (WHERE r.payment_status IN ('FREE','PAID','PENDING_API','PENDING_VERIFY')), 0) AS remaining_seats
      FROM programs p LEFT JOIN registrations r ON r.program_id=p.id
      WHERE p.status='OPEN'
      GROUP BY p.id ORDER BY p.created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.get('/sitemap.xml', async (_, res, next) => {
  try {
    const { rows } = await pool.query<{ slug: string }>(
      `SELECT slug FROM programs WHERE status='OPEN' ORDER BY created_at DESC`
    );
    const siteUrl = 'https://www.lecgroup.org';
    const staticPaths = ['/', '/programs/', '/gallery/', '/masterclasses/', '/careers/', '/partner/', '/privacy/', '/terms/'];
    const locations = [
      ...staticPaths.map(path => new URL(path, siteUrl).toString()),
      ...rows.map(program => new URL(`/program/?slug=${encodeURIComponent(program.slug)}`, siteUrl).toString())
    ];
    const entries = locations
      .map(location => `  <url><loc>${xmlEscape(location)}</loc></url>`)
      .join('\n');

    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=3600');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`
    );
  } catch (error) { next(error); }
});

app.get('/api/share/program/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query<ProgramRecord>(
      `SELECT * FROM programs WHERE slug=$1 AND status <> 'DRAFT' LIMIT 1`,
      [req.params.slug]
    );
    if (!rows.length) return res.status(404).type('text').send('Program not found');

    const program = rows[0];
    const siteUrl = new URL(process.env.CLIENT_URL || 'https://www.lecgroup.org').origin;
    const programUrl = new URL(`/program/?slug=${encodeURIComponent(program.slug)}`, siteUrl).toString();
    const fallbackImageUrl = new URL('/images/LEC-logo.png', siteUrl).toString();
    let imageUrl = fallbackImageUrl;
    if (program.banner_url) {
      const candidateImageUrl = new URL(program.banner_url, siteUrl);
      if (candidateImageUrl.protocol === 'http:' || candidateImageUrl.protocol === 'https:') {
        imageUrl = candidateImageUrl.toString();
      }
    }

    const title = `${program.title} | LEC Group`;
    const description = (program.description?.replace(/\s+/g, ' ').trim()
      || `${program.type === 'SUMMIT' ? 'Success Africa Summit' : program.type === 'MASTERCLASS' ? 'LEC Masterclass' : program.category?.trim() || 'Other'} by LEC Group.`)
      .slice(0, 300);
    const safeTitle = htmlEscape(title);
    const safeDescription = htmlEscape(description);
    const safeProgramUrl = htmlEscape(programUrl);
    const safeImageUrl = htmlEscape(imageUrl);

    res.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
    res.type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}">
    <link rel="canonical" href="${safeProgramUrl}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="LEC Group">
    <meta property="og:title" content="${safeTitle}">
    <meta property="og:description" content="${safeDescription}">
    <meta property="og:url" content="${safeProgramUrl}">
    <meta property="og:image" content="${safeImageUrl}">
    <meta property="og:image:alt" content="${safeTitle}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle}">
    <meta name="twitter:description" content="${safeDescription}">
    <meta name="twitter:image" content="${safeImageUrl}">
    <meta http-equiv="refresh" content="0;url=${safeProgramUrl}">
  </head>
  <body>
    <p>Opening <a href="${safeProgramUrl}">${safeTitle}</a>...</p>
  </body>
</html>`);
  } catch (error) { next(error); }
});

app.get('/api/programs/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query<ProgramRecord & { remaining_seats: string }>(`
      SELECT p.*, GREATEST(p.capacity - COUNT(r.id) FILTER (WHERE r.payment_status IN ('FREE','PAID','PENDING_API','PENDING_VERIFY')), 0) AS remaining_seats
      FROM programs p LEFT JOIN registrations r ON r.program_id=p.id
      WHERE p.slug=$1 AND p.status <> 'DRAFT' GROUP BY p.id`, [req.params.slug]);
    if (!rows.length) return res.status(404).json({ error: 'Program not found' });
    const speakers = await pool.query(`SELECT s.*, ps.topic FROM speakers s JOIN program_speakers ps ON ps.speaker_id=s.id WHERE ps.program_id=$1 AND s.published=true ORDER BY s.sort_order,s.name`, [rows[0].id]);
    res.json({ ...rows[0], speakers: speakers.rows });
  } catch (error) { next(error); }
});

app.get('/api/settings/payment', async (_, res, next) => {
  try {
    const { rows } = await pool.query<PaymentSettingsRecord>(`SELECT momo_api_enabled,fallback_enabled,fallback_network,fallback_number,fallback_account_name,fallback_instructions FROM platform_settings WHERE id=1`);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/settings/pages', async (_, res, next) => {
  try {
    const { rows } = await pool.query<PageSettingsRecord>(`SELECT page_settings FROM platform_settings WHERE id=1`);
    res.json(rows[0]?.page_settings || {});
  } catch (error) { next(error); }
});

app.get('/api/content/home', async (_, res, next) => {
  try {
    const [speakers, testimonials, itinerary, stats, media, faqs, sponsors] = await Promise.all([
      pool.query(`SELECT * FROM speakers WHERE published=true ORDER BY sort_order,name LIMIT 20`),
      pool.query(`SELECT * FROM testimonials WHERE published=true ORDER BY sort_order,id`),
      pool.query(`SELECT * FROM itinerary_items WHERE published=true ORDER BY sort_order,date_label`),
      pool.query(`SELECT * FROM impact_stats WHERE published=true ORDER BY sort_order`),
      pool.query(`SELECT * FROM media_items WHERE published=true ORDER BY sort_order,id LIMIT 6`),
      pool.query(`SELECT * FROM faqs WHERE published=true ORDER BY sort_order,id`),
      pool.query(`SELECT * FROM sponsors WHERE published=true ORDER BY sort_order,id`)
    ]);
    res.json({
      speakers: speakers.rows,
      testimonials: testimonials.rows,
      itinerary: itinerary.rows,
      impactStats: stats.rows,
      media: media.rows,
      faqs: faqs.rows,
      sponsors: sponsors.rows
    });
  } catch (error) { next(error); }
});

app.get('/api/content/gallery', async (_, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id,title,image_url,caption,category FROM media_items WHERE published=true ORDER BY sort_order,id`
    );
    res.json(rows);
  } catch (error) { next(error); }
});

app.get('/api/metadata', async (_, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM site_metadata WHERE id=1`);
    res.json(rows[0] || {});
  } catch (error) { next(error); }
});

app.get('/api/programs/:slug/agenda', async (req, res, next) => {
  try {
    const program = await pool.query(`SELECT id FROM programs WHERE slug=$1 AND status <> 'DRAFT'`, [req.params.slug]);
    if (!program.rows.length) return res.status(404).json({ error: 'Program not found' });
    const [agenda, speakers] = await Promise.all([
      pool.query(`SELECT * FROM program_agenda WHERE program_id=$1 AND published=true ORDER BY sort_order,time_label`, [program.rows[0].id]),
      pool.query(`SELECT s.* FROM speakers s JOIN program_speakers ps ON ps.speaker_id=s.id WHERE ps.program_id=$1 AND s.published=true ORDER BY s.sort_order,s.name`, [program.rows[0].id])
    ]);
    res.json({ agenda: agenda.rows, speakers: speakers.rows });
  } catch (error) { next(error); }
});

app.get('/api/careers', async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT id,opportunity_type,title,department,location,work_arrangement,summary,description,
             requirements,application_url,deadline,status,published,sort_order,created_at,updated_at
      FROM career_opportunities
      WHERE published=true AND status='OPEN' AND (deadline IS NULL OR deadline >= CURRENT_DATE)
      ORDER BY sort_order ASC,created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

const volunteerApplicationSchema = z.object({
  program_id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(160),
  email: z.email().transform(value => value.trim().toLowerCase()),
  phone: z.string().trim().min(9).max(40),
  preferred_role: z.string().trim().max(120).optional().default(''),
  availability: z.string().trim().max(1000).optional().default(''),
  experience: z.string().trim().max(3000).optional().default(''),
  motivation: z.string().trim().max(3000).optional().default(''),
  payment_method: z.enum(['MOMO_API','MOMO_FALLBACK']).optional(),
  momo_transaction_id: z.string().trim().min(1).max(200).optional(),
  custom_answers: z.record(z.string(), z.unknown()).optional()
});

app.post('/api/volunteer-applications', async (req, res, next) => {
  try {
    const data = volunteerApplicationSchema.parse(req.body);
    const program = await pool.query<{
      id: string;
      title: string;
      type: 'SUMMIT' | 'MASTERCLASS' | 'OTHER';
      volunteer_fee_enabled: boolean;
      volunteer_fee_ghs: string;
      volunteer_enabled: boolean;
    }>(
      `SELECT id,title,type,volunteer_fee_enabled,volunteer_fee_ghs,volunteer_enabled FROM programs WHERE id=$1 AND status <> 'DRAFT'`,
      [data.program_id]
    );
    if (!program.rows.length) return res.status(404).json({ error: 'Program not found' });
    if (program.rows[0].type === 'MASTERCLASS' || !program.rows[0].volunteer_enabled) {
      return res.status(400).json({ error: 'Volunteer applications are not available for this program' });
    }
    const submittedAnswers = {
      ...(data.custom_answers || {}),
      system_preferred_role: data.custom_answers?.system_preferred_role ?? data.preferred_role,
      system_availability: data.custom_answers?.system_availability ?? data.availability,
      system_experience: data.custom_answers?.system_experience ?? data.experience,
      system_motivation: data.custom_answers?.system_motivation ?? data.motivation
    };
    const customAnswers = await validateCustomAnswers('volunteer', submittedAnswers);
    const preferredRole = String(customAnswers.system_preferred_role ?? '');
    const availability = String(customAnswers.system_availability ?? '');
    const experience = String(customAnswers.system_experience ?? '');
    const motivation = String(customAnswers.system_motivation ?? '');

    const fee = program.rows[0].volunteer_fee_enabled ? Number(program.rows[0].volunteer_fee_ghs) : 0;
    if (program.rows[0].volunteer_fee_enabled && fee <= 0) {
      return res.status(400).json({ error: 'The volunteer fee is not configured correctly for this program' });
    }

    let paymentMethod: 'FREE' | 'MOMO_API' | 'MOMO_FALLBACK' = 'FREE';
    let paymentStatus: 'FREE' | 'PENDING_API' | 'PENDING_VERIFY' = 'FREE';
    let transactionId: string | null = null;
    const payerPhone = normalizePhone(data.phone);
    if (fee > 0) {
      if (!data.payment_method) return res.status(400).json({ error: 'Choose a volunteer application payment method' });
      const { rows: settingsRows } = await pool.query<{ momo_api_enabled: boolean; fallback_enabled: boolean }>(
        'SELECT momo_api_enabled,fallback_enabled FROM platform_settings WHERE id=1'
      );
      paymentMethod = data.payment_method;
      if (paymentMethod === 'MOMO_API') {
        if (!settingsRows[0]?.momo_api_enabled) return res.status(400).json({ error: 'Instant MoMo is currently unavailable' });
        paymentStatus = 'PENDING_API';
      } else {
        if (!settingsRows[0]?.fallback_enabled) return res.status(400).json({ error: 'Manual transfer is currently unavailable' });
        if (!data.momo_transaction_id) return res.status(400).json({ error: 'MoMo Transaction ID is required for manual payment' });
        paymentStatus = 'PENDING_VERIFY';
        transactionId = data.momo_transaction_id;
      }
    }

    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO volunteer_applications
       (program_id,full_name,email,phone,preferred_role,availability,experience,motivation,payment_method,payment_status,momo_reference_id,payer_momo_number,amount_due_ghs,custom_answers)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
       ON CONFLICT (program_id,email) DO NOTHING
       RETURNING id`,
      [data.program_id,data.full_name,data.email,payerPhone,preferredRole,availability,experience,motivation,paymentMethod,paymentStatus,transactionId,fee > 0 ? payerPhone : null,fee,JSON.stringify(customAnswers)]
    );
    let applicationId = inserted.rows[0]?.id;
    let isNewApplication = Boolean(applicationId);
    if (!applicationId) {
      const { rows: existingRows } = await pool.query<{
        id: string;
        status: string;
        payment_status: string;
        payment_method: string;
        phone: string;
        amount_due_ghs: string;
      }>(
        `SELECT id,status,payment_status,payment_method,phone,amount_due_ghs
         FROM volunteer_applications WHERE program_id=$1 AND email=$2`,
        [data.program_id,data.email]
      );
      const existing = existingRows[0];
      if (!existing || existing.status === 'DECLINED' || existing.phone !== payerPhone) {
        return res.status(409).json({ error: 'You have already applied to volunteer for this program.' });
      }
      if (['PENDING_API','PENDING_VERIFY'].includes(existing.payment_status)) {
        return res.status(200).json({
          id: existing.id,
          payment_method: existing.payment_method,
          payment_status: existing.payment_status,
          amount_due_ghs: existing.amount_due_ghs,
          amount_paid_ghs: 0
        });
      }
      if (existing.payment_status !== 'FAILED') {
        return res.status(409).json({ error: 'You have already applied to volunteer for this program.' });
      }
      const { rows: retriedRows } = await pool.query<{ id: string }>(
        `UPDATE volunteer_applications SET
           full_name=$1,phone=$2,preferred_role=$3,availability=$4,experience=$5,motivation=$6,
           payment_method=$7,payment_status=$8,momo_reference_id=$9,payer_momo_number=$10,
           amount_due_ghs=$11,amount_paid_ghs=0,custom_answers=$12::jsonb
         WHERE id=$13 AND status<>'DECLINED' AND payment_status='FAILED'
         RETURNING id`,
        [data.full_name,payerPhone,preferredRole,availability,experience,motivation,paymentMethod,paymentStatus,transactionId,fee > 0 ? payerPhone : null,fee,JSON.stringify(customAnswers),existing.id]
      );
      if (!retriedRows.length) return res.status(409).json({ error: 'This application payment has changed. Please refresh and try again.' });
      applicationId = retriedRows[0].id;
    }

    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details)
       VALUES ($1,'volunteer_application',$2,$3)`,
      [isNewApplication ? 'volunteer.application_submitted' : 'volunteer.payment_retried',applicationId,JSON.stringify({ program_id: data.program_id, email: data.email, payment_status: paymentStatus })]
    );

    if (paymentStatus === 'PENDING_API') {
      let referenceId: string;
      try {
        referenceId = await requestToPay({
          phone: payerPhone,
          amount: fee,
          externalId: crypto.randomUUID(),
          payerMessage: 'LEC Group volunteer application',
          payeeNote: program.rows[0].title
        });
      } catch (error) {
        await pool.query(`UPDATE volunteer_applications SET payment_status='FAILED' WHERE id=$1 AND payment_status='PENDING_API'`, [applicationId]);
        throw error;
      }
      await pool.query('UPDATE volunteer_applications SET momo_reference_id=$1 WHERE id=$2 AND payment_status=$3', [referenceId,applicationId,paymentStatus]);
    }

    const paymentNotice = paymentStatus === 'FREE'
      ? 'No application fee is due.'
      : paymentStatus === 'PENDING_API'
        ? `A MoMo payment prompt for GHS ${fee.toFixed(2)} has been sent to your phone.`
        : `Your GHS ${fee.toFixed(2)} transfer is awaiting verification.`;
    await sendTrackedEmail(
      data.email,
      `Volunteer application received · ${program.rows[0].title}`,
      `Hello ${data.full_name},\n\nWe have received your application to volunteer for ${program.rows[0].title}. ${paymentNotice} ${fee > 0 ? 'The application fee is non-refundable. ' : ''}Our team will review your application after any required payment is confirmed.\n\nThank you for supporting LEC Group.`
    );
    res.status(isNewApplication ? 201 : 200).json({
      id: applicationId,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      amount_due_ghs: fee,
      amount_paid_ghs: 0
    });
  } catch (error) { next(error); }
});

app.get('/api/volunteer-applications/:id/payment-status', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await pool.query<{
      id: string;
      program_id: string;
      program_title: string;
      full_name: string;
      email: string;
      phone: string;
      payment_status: string;
      momo_reference_id: string | null;
      amount_due_ghs: string;
    }>(
      `SELECT v.id,v.program_id,p.title AS program_title,v.full_name,v.email,v.phone,
              v.payment_status,v.momo_reference_id,v.amount_due_ghs
       FROM volunteer_applications v JOIN programs p ON p.id=v.program_id WHERE v.id=$1`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Volunteer application not found' });
    const application = rows[0];
    if (application.payment_status !== 'PENDING_API') {
      return res.json({ status: application.payment_status, amount_due_ghs: application.amount_due_ghs });
    }
    if (!application.momo_reference_id) return res.status(409).json({ error: 'MoMo reference is unavailable' });

    const momo = await getRequestToPayStatus(application.momo_reference_id);
    if (momo.status === 'SUCCESSFUL') {
      const { rows: paidRows } = await pool.query<{ id: string }>(
        `UPDATE volunteer_applications
         SET payment_status='PAID',amount_paid_ghs=amount_due_ghs
         WHERE id=$1 AND payment_status='PENDING_API'
         RETURNING id`,
        [application.id]
      );
      if (paidRows.length) await sendVolunteerPaymentConfirmation(application);
      return res.json({ status: 'PAID', amount_due_ghs: application.amount_due_ghs });
    }
    if (momo.status === 'FAILED') {
      await pool.query(`UPDATE volunteer_applications SET payment_status='FAILED' WHERE id=$1 AND payment_status='PENDING_API'`, [application.id]);
      return res.json({ status: 'FAILED', amount_due_ghs: application.amount_due_ghs });
    }
    res.json({ status: 'PENDING_API', amount_due_ghs: application.amount_due_ghs });
  } catch (error) { next(error); }
});

const registrationSchema = z.object({
  program_id: z.string().uuid(),
  full_name: z.string().trim().min(2),
  email: z.email(),
  phone: z.string().trim().min(9),
  institution: z.string().optional(),
  level_or_role: z.string().optional(),
  payment_method: z.enum(['FREE', 'MOMO_API', 'MOMO_FALLBACK']).optional(),
  momo_transaction_id: z.string().trim().min(1).max(200).optional(),
  promo_code: z.string().optional(),
  tier_id: z.string().uuid().optional(),
  custom_answers: z.record(z.string(), z.unknown()).optional()
});

app.post('/api/registrations', async (req, res, next) => {
  try {
    const data = registrationSchema.parse(req.body);
    const programResult = await pool.query<ProgramRecord>('SELECT * FROM programs WHERE id=$1', [data.program_id]);
    if (!programResult.rows.length) return res.status(404).json({ error: 'Program not found' });
    const program = programResult.rows[0];
    if (!program.registration_enabled) {
      return res.status(403).json({ error: 'Registration is not available for this program' });
    }
    const pricingTiers = program.pricing_tiers || [];
    const selectedTier = data.tier_id
      ? pricingTiers.find(tier => tier.id === data.tier_id)
      : undefined;
    if (pricingTiers.length && !data.tier_id) {
      return res.status(400).json({ error: 'Choose a registration tier' });
    }
    if (data.tier_id && !selectedTier) {
      return res.status(400).json({ error: 'The selected tier is not available for this program' });
    }
    const formKey = program.type === 'MASTERCLASS' ? 'masterclass' : 'registration';
    const customAnswers = await validateCustomAnswers(formKey, data.custom_answers);
    const count = await pool.query(`SELECT COUNT(*)::int FROM registrations WHERE program_id=$1 AND payment_status IN ('FREE','PAID','PENDING_API','PENDING_VERIFY')`, [program.id]);
    if (Number(count.rows[0].count) >= program.capacity) return res.status(409).json({ error: 'This program is full' });
    const tierPrice = selectedTier ? Number(selectedTier.price_ghs) : Number(program.price_ghs);
    let discountAmount = 0;
    let promoCode = data.promo_code?.trim().toUpperCase() || null;
    if (promoCode) {
      const promo = await pool.query<{ discount_type: 'PERCENTAGE' | 'AMOUNT'; discount_percent: string; discount_amount: string }>(`SELECT discount_type,discount_percent,discount_amount FROM promo_codes WHERE UPPER(code)=UPPER($1) AND active=true AND (valid_until IS NULL OR valid_until >= NOW())`, [promoCode]);
      if (!promo.rows.length) return res.status(400).json({ error: 'Promo code is invalid or expired' });
        discountAmount = promo.rows[0].discount_type === 'AMOUNT'
          ? Math.min(tierPrice, Math.max(0, Number(promo.rows[0].discount_amount)))
          : Math.min(tierPrice, Math.max(0, tierPrice * Number(promo.rows[0].discount_percent) / 100));
    }
    const chargeAmount = Math.max(0, tierPrice - discountAmount);
    const requiresPayment = chargeAmount > 0 && (selectedTier !== undefined || program.is_paid);

    const phone = normalizePhone(data.phone);
    let paymentMethod = 'FREE';
    let paymentStatus = 'FREE';
    let momoReferenceId = null;
    let payerNumber = null;
    let amountPaid = 0;

    if (requiresPayment) {
      paymentMethod = data.payment_method || 'MOMO_FALLBACK';
      const { rows: settingsRows } = await pool.query<{ momo_api_enabled: boolean; fallback_enabled: boolean }>(
        'SELECT momo_api_enabled,fallback_enabled FROM platform_settings WHERE id=1'
      );
      if (paymentMethod === 'MOMO_API') {
        if (!settingsRows[0]?.momo_api_enabled) return res.status(400).json({ error: 'Instant MoMo is currently unavailable' });
        paymentStatus = 'PENDING_API';
      } else if (paymentMethod === 'MOMO_FALLBACK') {
        if (!settingsRows[0]?.fallback_enabled) return res.status(400).json({ error: 'Manual transfer is currently unavailable' });
        if (!data.momo_transaction_id) return res.status(400).json({ error: 'MoMo Transaction ID is required for fallback payment' });
        paymentStatus = 'PENDING_VERIFY';
        momoReferenceId = data.momo_transaction_id;
      } else {
        return res.status(400).json({ error: 'Invalid payment method' });
      }
    }

    let ticketCodeValue = '';
    let registration: RegistrationRecord | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      ticketCodeValue = createTicketCode(program.title);
      try {
        const inserted = await pool.query<RegistrationRecord>(`
          INSERT INTO registrations (program_id,ticket_code,full_name,email,phone,communications_opt_in,institution,level_or_role,payment_method,payment_status,momo_reference_id,payer_momo_number,amount_paid_ghs,promo_code,discount_amount_ghs,tier_id,tier_name,tier_price_ghs,tier_benefits,custom_answers)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20::jsonb) RETURNING *`,
        [program.id,ticketCodeValue,data.full_name,data.email,phone,true,data.institution || (typeof customAnswers.institution === 'string' ? customAnswers.institution : null),data.level_or_role || (typeof customAnswers.level_or_role === 'string' ? customAnswers.level_or_role : null),paymentMethod,paymentStatus,momoReferenceId,payerNumber,amountPaid,promoCode,discountAmount,selectedTier?.id ?? null,selectedTier?.name ?? null,selectedTier ? tierPrice : null,selectedTier ? JSON.stringify(selectedTier.benefits) : null,JSON.stringify(customAnswers)]);
        registration = inserted.rows[0];
        break;
      } catch (error: unknown) {
        if (!isTicketCodeCollision(error)) throw error;
      }
    }
    if (!registration) throw new Error('Unable to allocate a unique ticket code after several attempts');

    const pageSettings = await loadPageSettings();
    const messageValues = { name: data.full_name, ticket_code: ticketCodeValue, program: program.title, date: program.date_display, venue: program.venue, city: program.city };
    if (paymentStatus === 'FREE') {
      await sendTrackedSms(phone, applyMessageTemplate(messageTemplate(pageSettings, 'registration_sms_template', 'Your {program} registration is confirmed. Ticket: {ticket_code}.'), messageValues), 'registration_confirmation', program.id, registration.id);
      await sendTrackedEmail(
        data.email,
        applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_subject', 'Your {program} registration is confirmed'), messageValues),
        applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_body', 'Your ticket is {ticket_code} for {program}.'), messageValues),
        applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_heading', 'Registration confirmed for {program}'), messageValues),
        applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_preheader', 'Your {program} ticket details are ready.'), messageValues),
        ticketCodeValue
      );
    } else if (paymentStatus === 'PENDING_VERIFY') {
      await sendTrackedSms(phone, `Your transfer for ${program.title} is received. Ticket: ${ticketCodeValue}. Verification is pending.`, 'payment_pending_verification', program.id, registration.id);
    } else if (paymentStatus === 'PENDING_API') {
      const referenceId = await requestToPay({ phone, amount: chargeAmount, externalId: registration.id });
      await pool.query('UPDATE registrations SET momo_reference_id=$1,payer_momo_number=$2 WHERE id=$3', [referenceId,phone,registration.id]);
      registration.momo_reference_id = referenceId;
    }
    res.status(201).json(registration);
  } catch (error) { next(error); }
});

app.post('/api/waiting-list', async (req, res, next) => {
  try {
    const data = z.object({
      program_id: z.string().uuid(),
      full_name: z.string().trim().min(2),
      email: z.email(),
      phone: z.string().trim().min(9)
    }).parse(req.body);
    const { rows } = await pool.query<{ id: string; program_id: string }>(
      `INSERT INTO waiting_list (program_id,full_name,email,phone)
       SELECT p.id,$2,$3,$4 FROM programs p WHERE p.id=$1 AND p.status='OPEN' AND p.registration_enabled=true
       RETURNING id,program_id`,
      [data.program_id,data.full_name,data.email,normalizePhone(data.phone)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Program is not available for the waitlist' });
    const program = await pool.query<{ title: string }>('SELECT title FROM programs WHERE id=$1', [rows[0].program_id]);
    if (!program.rows.length) return res.status(404).json({ error: 'Program is not available for the waitlist' });
    const pageSettings = await loadPageSettings();
    const variables = { name: data.full_name, program: program.rows[0].title };
    await sendTrackedEmail(
      data.email,
      applyMessageTemplate(messageTemplate(pageSettings, 'waitlist_email_subject', 'Waitlist confirmation for {program}'), variables),
      applyMessageTemplate(messageTemplate(pageSettings, 'waitlist_email_body', 'You have been added to the waitlist for {program}. We will contact you if a place becomes available.'), variables),
      applyMessageTemplate(messageTemplate(pageSettings, 'waitlist_email_heading', 'You are on the waitlist'), variables),
      applyMessageTemplate(messageTemplate(pageSettings, 'waitlist_email_preheader', 'We will contact you if a place becomes available.'), variables)
    );
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

app.post('/api/promo-codes/validate', async (req, res, next) => {
  try {
    const code = z.object({ code: z.string().trim().min(1) }).parse(req.body).code;
    const { rows } = await pool.query(`SELECT id,code,discount_type,discount_percent,discount_amount,valid_until,active FROM promo_codes WHERE UPPER(code)=UPPER($1) AND active=true AND (valid_until IS NULL OR valid_until >= NOW())`, [code]);
    if (!rows.length) return res.status(404).json({ error: 'Promo code is invalid or expired' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.post('/api/registrations/:id/cancel', async (req, res, next) => {
  try {
    const { rows } = await pool.query<RegistrationRecord>(`UPDATE registrations SET canceled_at=NOW(),payment_status='FAILED' WHERE id=$1 AND canceled_at IS NULL RETURNING *`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Registration not found or already canceled' });
    await pool.query(`INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('registration.canceled','registration',$1,$2)`, [req.params.id,JSON.stringify({ ticket_code: rows[0].ticket_code })]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.post('/api/registrations/:id/refund', async (req, res, next) => {
  try {
    const data = z.object({ reason: z.string().optional() }).parse(req.body);
    const registration = await pool.query(`SELECT id FROM registrations WHERE id=$1`, [req.params.id]);
    if (!registration.rows.length) return res.status(404).json({ error: 'Registration not found' });
    await pool.query(`INSERT INTO refund_requests (registration_id,reason) VALUES ($1,$2)`, [req.params.id,data.reason || null]);
    await pool.query(`UPDATE registrations SET refund_status='REQUESTED' WHERE id=$1`, [req.params.id]);
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/registrations/:id/payment-status', async (req, res, next) => {
  try {
    const result = await pool.query<RegistrationProgramRecord>('SELECT r.*,p.title,COALESCE(r.tier_price_ghs,p.price_ghs) AS price_ghs FROM registrations r JOIN programs p ON p.id=r.program_id WHERE r.id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Registration not found' });
    const registration = result.rows[0];
    if (registration.payment_status !== 'PENDING_API') return res.json({ status: registration.payment_status });
    if (!registration.momo_reference_id) return res.status(409).json({ error: 'MoMo reference is unavailable' });
    const momo = await getRequestToPayStatus(registration.momo_reference_id);
    if (momo.status === 'SUCCESSFUL') {
      const paidAmount = Math.max(0, Number(registration.price_ghs) - Number(registration.discount_amount_ghs || 0));
      const { rowCount } = await pool.query(`UPDATE registrations SET payment_status='PAID',amount_paid_ghs=$1 WHERE id=$2 AND payment_status='PENDING_API'`, [paidAmount,registration.id]);
      if (rowCount) {
        const pageSettings = await loadPageSettings();
        const values = { name: registration.full_name, ticket_code: registration.ticket_code, program: registration.title, date: registration.date_display, venue: registration.venue };
        await sendTrackedSms(registration.phone, applyMessageTemplate(messageTemplate(pageSettings, 'registration_sms_template', 'Payment confirmed for {program}. Your seat is secured. Ticket: {ticket_code}.'), values), 'payment_confirmed', registration.program_id, registration.id);
        await sendTrackedEmail(
          registration.email,
          applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_subject', 'Your {program} registration is confirmed'), values),
          applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_body', 'Your ticket is {ticket_code} for {program}.'), values),
          applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_heading', 'Registration confirmed for {program}'), values),
          applyMessageTemplate(messageTemplate(pageSettings, 'registration_email_preheader', 'Your {program} ticket details are ready.'), values),
          registration.ticket_code
        );
      }
      return res.json({ status: 'PAID' });
    }
    if (momo.status === 'FAILED') {
      await pool.query(`UPDATE registrations SET payment_status='FAILED' WHERE id=$1`, [registration.id]);
      return res.json({ status: 'FAILED' });
    }
    res.json({ status: 'PENDING_API' });
  } catch (error) { next(error); }
});

app.post('/api/momo/webhook', async (req, res) => {
  const reference = req.body?.referenceId || req.body?.externalId;
  if (!reference) return res.status(400).json({ error: 'Missing reference' });
  res.status(200).json({ received: true });
});

app.get('/api/tickets/:ticketCode', async (req, res, next) => {
  try {
    const { rows } = await pool.query<RegistrationRecord & { title: string; venue: string | null; city: string | null; date_display: string | null; start_date: Date | null }>(`SELECT r.*,p.title,p.venue,p.city,p.date_display,p.start_date FROM registrations r JOIN programs p ON p.id=r.program_id WHERE r.ticket_code=$1`, [req.params.ticketCode]);
    if (!rows.length) return res.status(404).json({ error: 'Invalid ticket code' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.post('/api/partners', async (req, res, next) => {
  try {
    const schema = z.object({
      organization_name: z.string().min(2), contact_person: z.string().min(2),
      email: z.email(), phone: z.string().min(9),
      interest_type: z.string().max(120).optional().default(''),
      message: z.string().max(5000).optional().default(''),
      custom_answers: z.record(z.string(), z.unknown()).optional()
    });
    const data = schema.parse(req.body);
    const submittedAnswers = {
      ...(data.custom_answers || {}),
      system_interest_type: data.custom_answers?.system_interest_type ?? data.interest_type,
      system_message: data.custom_answers?.system_message ?? data.message
    };
    const customAnswers = await validateCustomAnswers('partner', submittedAnswers);
    const interestType = String(customAnswers.system_interest_type ?? '').trim() || null;
    const message = String(customAnswers.system_message ?? '').trim() || null;
    await pool.query(`INSERT INTO partner_inquiries (organization_name,contact_person,email,phone,interest_type,message,custom_answers) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [data.organization_name,data.contact_person,data.email,data.phone,interestType,message,JSON.stringify(customAnswers)]);
    await pool.query(`INSERT INTO audit_logs (action,entity_type,details) VALUES ('partner.inquiry_submitted','partner_inquiry',$1)`, [JSON.stringify({ email: data.email, interest_type: interestType })]);
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

const adminLoginAttempts = new Map<string, { count: number; retryAfter: number }>();

const createLoginHandler = (
  allowedRoles: readonly string[],
  cookieName: 'adminToken' | 'usherToken',
  audience: 'admin' | 'usher'
): RequestHandler => async (req, res, next) => {
  try {
    const { email, password } = z.object({
      email: z.string().trim().email('A valid email is required').transform(value => value.toLowerCase()),
      password: z.string().min(1, 'Password is required')
    }).parse(req.body);
    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    const attempt = adminLoginAttempts.get(clientKey);
    if (attempt && attempt.retryAfter > Date.now()) {
      res.setHeader('Retry-After', String(Math.ceil((attempt.retryAfter - Date.now()) / 1000)));
      return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
    }
    const [{ rows: roleRows }, { rows: settingsRows }] = await Promise.all([
      pool.query<{ role: string; password_hash: string | null }>('SELECT role,password_hash FROM admin_roles WHERE LOWER(email)=LOWER($1) AND active=true', [email]),
      pool.query<AdminPasswordRecord>('SELECT admin_password_hash FROM platform_settings WHERE id=1')
    ]);
    let sharedHash = settingsRows[0]?.admin_password_hash;
    if (!sharedHash) {
      sharedHash = await bcrypt.hash(process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@2027', 12);
      await pool.query('UPDATE platform_settings SET admin_password_hash=$1 WHERE id=1', [sharedHash]);
    }
    const account = roleRows[0];
    const hash = account && account.role !== 'SUPER_ADMIN'
      ? account.password_hash
      : account?.password_hash || sharedHash;
    if (!account || !hash || !(await bcrypt.compare(password, hash))) {
      const count = (attempt?.count || 0) + 1;
      adminLoginAttempts.set(clientKey, {
        count,
        retryAfter: count >= 5 ? Date.now() + 15 * 60 * 1000 : 0
      });
      const failedAction = audience === 'usher' ? 'usher.login_failed' : 'admin.login_failed';
      await pool.query(`INSERT INTO audit_logs (action,entity_type,details) VALUES ($1,'auth',$2)`, [failedAction,JSON.stringify({ email, ip: clientKey })]);
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    adminLoginAttempts.delete(clientKey);
    if (!allowedRoles.includes(account.role)) {
      return res.status(403).json({
        error: audience === 'admin'
          ? 'Usher accounts must sign in at /usher'
          : 'This account does not have usher access'
      });
    }
    const jwtSecret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production' && (!jwtSecret || jwtSecret === 'development-secret')) {
      return res.status(500).json({ error: 'Authentication is not configured' });
    }
    const token = jwt.sign(
      { role: account.role, email },
      jwtSecret || 'development-secret',
      { expiresIn: '12h', issuer: 'success-africa', audience }
    );
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const
    };
    const otherCookie = cookieName === 'adminToken' ? 'usherToken' : 'adminToken';
    res.clearCookie(otherCookie, cookieOptions);
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: 43200000 });
    const loginAction = audience === 'usher' ? 'usher.login' : 'admin.login';
    await pool.query(`INSERT INTO audit_logs (action,entity_type,details) VALUES ($1,'auth',$2)`, [loginAction,JSON.stringify({ email, ip: clientKey })]);
    res.json({ ok: true });
  } catch (error) { next(error); }
};

app.post('/api/admin/login', createLoginHandler(['SUPER_ADMIN','PROGRAM_ADMIN','FINANCE'], 'adminToken', 'admin'));
app.post('/api/usher/login', createLoginHandler(['USHER'], 'usherToken', 'usher'));

app.get('/api/admin/session', requireAdmin, async (req, res) => {
  const payload = req.admin as jwt.JwtPayload;
  res.json({ authenticated: true, role: payload.role || null });
});

app.get('/api/usher/session', requireUsher, async (req, res) => {
  const payload = req.admin as jwt.JwtPayload;
  res.json({ authenticated: true, role: payload.role });
});

app.post('/api/admin/logout', async (_req, res) => {
  const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const };
  res.clearCookie('adminToken', cookieOptions);
  res.clearCookie('usherToken', cookieOptions);
  res.json({ ok: true });
});

app.post('/api/usher/logout', async (_req, res) => {
  const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const };
  res.clearCookie('adminToken', cookieOptions);
  res.clearCookie('usherToken', cookieOptions);
  res.json({ ok: true });
});

app.post('/api/admin/set-password', async (req, res, next) => {
  try {
    const data = z.object({
      token: z.string().trim().min(32),
      password: z.string().min(8, 'Password must be at least 8 characters')
    }).parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(data.token).digest('hex');
    const { rows } = await pool.query<{ email: string }>(
      `SELECT email FROM admin_roles
       WHERE active=true AND invitation_token_hash=$1
         AND invitation_expires_at > NOW()`,
      [tokenHash]
    );
    if (!rows.length) return res.status(400).json({ error: 'This password invitation is invalid or has expired.' });
    const hash = await bcrypt.hash(data.password, 12);
    await pool.query(
      `UPDATE admin_roles
       SET password_hash=$1,invitation_token_hash=NULL,invitation_expires_at=NULL
       WHERE LOWER(email)=LOWER($2)`,
      [hash,rows[0].email]
    );
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,details)
       VALUES ('admin.password_created','auth',$1)`,
      [JSON.stringify({ email: rows[0].email })]
    );
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.put('/api/admin/password', requireAdmin, async (req, res, next) => {
  try {
    const data = z.object({
      current_password: z.string().min(1),
      new_password: z.string().min(8, 'New password must be at least 8 characters')
    }).parse(req.body);
    const adminPayload = req.admin as import('jsonwebtoken').JwtPayload;
    const email = typeof adminPayload.email === 'string' ? adminPayload.email : '';
    const [{ rows: roleRows }, { rows: settingsRows }] = await Promise.all([
      pool.query<{ role: string; password_hash: string | null }>('SELECT role,password_hash FROM admin_roles WHERE LOWER(email)=LOWER($1) AND active=true', [email]),
      pool.query<AdminPasswordRecord>('SELECT admin_password_hash FROM platform_settings WHERE id=1')
    ]);
    const role = roleRows[0];
    const hash = role && role.role !== 'SUPER_ADMIN' ? role.password_hash : role?.password_hash || settingsRows[0]?.admin_password_hash;
    if (!hash || !(await bcrypt.compare(data.current_password, hash))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const nextHash = await bcrypt.hash(data.new_password, 12);
    if (role?.role !== 'SUPER_ADMIN' || role.password_hash) {
      await pool.query('UPDATE admin_roles SET password_hash=$1 WHERE LOWER(email)=LOWER($2)', [nextHash,email]);
    } else {
      await pool.query('UPDATE platform_settings SET admin_password_hash=$1 WHERE id=1', [nextHash]);
    }
    await pool.query(`INSERT INTO audit_logs (action,entity_type) VALUES ('admin.password_changed','auth')`);
    res.clearCookie('adminToken', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/admin/dashboard', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN','FINANCE'), async (_, res, next) => {
  try {
    const [total, revenue, pending, checked, programs, daily] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int count FROM registrations`),
      pool.query(`SELECT
        COALESCE((SELECT SUM(amount_paid_ghs) FROM registrations WHERE payment_status='PAID'),0)
        + COALESCE((SELECT SUM(amount_paid_ghs) FROM volunteer_applications WHERE payment_status='PAID'),0) AS revenue`),
      pool.query(`SELECT
        (SELECT COUNT(*)::int FROM registrations WHERE payment_status='PENDING_VERIFY')
        + (SELECT COUNT(*)::int FROM volunteer_applications WHERE payment_status='PENDING_VERIFY') AS count`),
      pool.query(`SELECT COUNT(*)::int count FROM registrations WHERE checked_in=true`),
      pool.query(`SELECT p.title,p.type,p.capacity,COUNT(r.id) FILTER (WHERE r.payment_status IN ('FREE','PAID','PENDING_API','PENDING_VERIFY'))::int total,COUNT(r.id) FILTER (WHERE r.checked_in)::int checked_in,
        COALESCE(SUM(r.amount_paid_ghs) FILTER (WHERE r.payment_status='PAID'),0)
        + COALESCE((SELECT SUM(v.amount_paid_ghs) FROM volunteer_applications v WHERE v.program_id=p.id AND v.payment_status='PAID'),0) AS paid_revenue
        FROM programs p LEFT JOIN registrations r ON r.program_id=p.id GROUP BY p.id,p.title,p.type,p.capacity ORDER BY p.created_at DESC`),
      pool.query(`SELECT TO_CHAR(day,'YYYY-MM-DD') AS date,COUNT(r.id)::int AS count
        FROM generate_series(CURRENT_DATE - 13,CURRENT_DATE,INTERVAL '1 day') AS day
        LEFT JOIN registrations r ON r.created_at >= day AND r.created_at < day + INTERVAL '1 day'
        GROUP BY day ORDER BY day`)
    ]);
    res.json({
      total: total.rows[0].count,
      revenue: Number(revenue.rows[0].revenue),
      pending: pending.rows[0].count,
      checked_in: checked.rows[0].count,
      programs: programs.rows.map(row => ({ ...row, paid_revenue: Number(row.paid_revenue) })),
      daily: daily.rows
    });

  } catch (error) { next(error); }
});

app.get('/api/admin/inbox', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const role = String((req.admin as jwt.JwtPayload).role || '');
    const [payments, volunteers, refunds, partners, waiting] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int count FROM registrations WHERE payment_status='PENDING_VERIFY'`),
      pool.query(`SELECT COUNT(*)::int count FROM volunteer_applications WHERE status IN ('NEW','REVIEWING')`),
      pool.query(`SELECT COUNT(*)::int count FROM refund_requests WHERE status='NEW'`),
      pool.query(`SELECT COUNT(*)::int count FROM partner_inquiries WHERE status='NEW'`),
      pool.query(`SELECT COUNT(*)::int count FROM waiting_list`)
    ]);
    const items = await pool.query(`
      SELECT 'payment' AS type,id,full_name AS title,'Payment verification required' AS detail,created_at
      FROM registrations WHERE payment_status='PENDING_VERIFY'
      UNION ALL
      SELECT 'volunteer',id,full_name,
        CASE WHEN payment_status='PENDING_VERIFY' THEN 'Volunteer payment pending verification'
             WHEN payment_status='PENDING_API' THEN 'Volunteer payment processing'
             ELSE 'Volunteer application awaiting review' END AS detail,
        created_at
      FROM volunteer_applications WHERE status IN ('NEW','REVIEWING')
      UNION ALL
      SELECT 'refund',id,reason,'Refund request awaiting review',created_at
      FROM refund_requests WHERE status='NEW'
      UNION ALL
      SELECT 'partner',id,organization_name,'Partner inquiry awaiting review',created_at
      FROM partner_inquiries WHERE status='NEW'
      ORDER BY created_at DESC LIMIT 100`);
    const allowedTypes = role === 'USHER'
      ? []
      : role === 'FINANCE'
        ? ['payment','refund']
        : role === 'PROGRAM_ADMIN'
          ? ['payment','volunteer','partner']
          : ['payment','volunteer','refund','partner'];
    const filteredItems = items.rows.filter(item => allowedTypes.includes(item.type));
    const counts = {
        payments: payments.rows[0].count,
        volunteers: volunteers.rows[0].count,
        refunds: refunds.rows[0].count,
        partners: partners.rows[0].count,
        waiting: waiting.rows[0].count
      };
    if (role === 'USHER') {
      counts.payments = 0;
      counts.volunteers = 0;
      counts.refunds = 0;
      counts.partners = 0;
      counts.waiting = 0;
    } else if (role === 'FINANCE') {
      counts.volunteers = 0;
      counts.partners = 0;
      counts.waiting = 0;
    } else if (role === 'PROGRAM_ADMIN') {
      counts.refunds = 0;
    }
    res.json({
      counts,
      items: filteredItems
    });
  } catch (error) { next(error); }
});

app.get('/api/admin/reports', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const [registrations, revenue, volunteers, partners, refunds, programs] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int count FROM registrations`),
      pool.query(`SELECT
        COALESCE((SELECT SUM(amount_paid_ghs) FROM registrations WHERE payment_status='PAID'),0)
        + COALESCE((SELECT SUM(amount_paid_ghs) FROM volunteer_applications WHERE payment_status='PAID'),0) AS amount`),
      pool.query(`SELECT COUNT(*)::int count FROM volunteer_applications`),
      pool.query(`SELECT COUNT(*)::int count FROM partner_inquiries`),
      pool.query(`SELECT COUNT(*)::int count FROM refund_requests`),
      pool.query(`
        SELECT p.title,COUNT(r.id)::int registrations,
          COALESCE(SUM(r.amount_paid_ghs) FILTER (WHERE r.payment_status='PAID'),0)
          + COALESCE((SELECT SUM(v.amount_paid_ghs) FROM volunteer_applications v WHERE v.program_id=p.id AND v.payment_status='PAID'),0) AS revenue
        FROM programs p LEFT JOIN registrations r ON r.program_id=p.id
        GROUP BY p.id,p.title ORDER BY p.created_at DESC`)
    ]);
    res.json({
      registrations: registrations.rows[0].count,
      revenue: Number(revenue.rows[0].amount),
      volunteers: volunteers.rows[0].count,
      partners: partners.rows[0].count,
      refunds: refunds.rows[0].count,
      programs: programs.rows.map(row => ({ ...row, revenue: Number(row.revenue) }))
    });
  } catch (error) { next(error); }
});

app.get('/api/admin/readiness', requireAdmin, requireRoles('SUPER_ADMIN'), async (_, res, next) => {
  try {
    const [ { rows: settingsRows }] = await Promise.all([
      pool.query<{ momo_api_enabled: boolean; fallback_enabled: boolean }>(
        'SELECT momo_api_enabled,fallback_enabled FROM platform_settings WHERE id=1'
      )
    ]);
    const production = process.env.NODE_ENV === 'production';
    const momoEnabled = settingsRows[0]?.momo_api_enabled !== false;
    const fallbackEnabled = settingsRows[0]?.fallback_enabled !== false;
    const emailStatus = getEmailDeliveryStatus();
    const momoConfigured = Boolean(process.env.MOMO_SUBSCRIPTION_KEY && process.env.MOMO_API_USER && process.env.MOMO_API_KEY && (!production || process.env.MOMO_CALLBACK_URL?.startsWith('https://')));
    const checks = [
      { key: 'database', label: 'Database', ready: true, detail: 'Connected' },
      { key: 'session', label: 'Admin session security', ready: Boolean(process.env.JWT_SECRET && (!production || process.env.JWT_SECRET !== 'development-secret')), detail: process.env.JWT_SECRET ? 'Secret configured' : 'JWT_SECRET is missing' },
      { key: 'momo', label: 'Payment options', ready: (!momoEnabled || momoConfigured) && (fallbackEnabled || momoEnabled && momoConfigured), detail: `${momoEnabled && momoConfigured ? 'Instant MoMo ready' : momoEnabled ? 'Instant MoMo credentials are incomplete' : 'Instant MoMo disabled'} · ${fallbackEnabled ? 'manual transfer enabled' : 'manual transfer disabled'}` },
      { key: 'email', label: 'Email delivery', ...emailStatus },
      { key: 'sms', label: 'SMS delivery', ready: Boolean(process.env.MNOTIFY_API_KEY), detail: process.env.MNOTIFY_API_KEY ? 'mNotify configured' : 'MNOTIFY_API_KEY is missing' },
      { key: 'cron', label: 'Scheduled event messages', ready: Boolean(process.env.CRON_SECRET), detail: process.env.CRON_SECRET ? 'Cron authorization configured' : 'CRON_SECRET is missing' }
    ];
    res.json({ production, ready: checks.every(check => check.ready), checks });
  } catch (error) { next(error); }
});

app.get('/api/admin/waiting-list', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT w.id,w.program_id,w.full_name,w.email,w.phone,w.created_at,p.title
      FROM waiting_list w JOIN programs p ON p.id=w.program_id
      ORDER BY w.created_at ASC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.delete('/api/admin/waiting-list/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { rowCount } = await pool.query('DELETE FROM waiting_list WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Waitlist entry not found' });
    await pool.query(`INSERT INTO audit_logs (action,entity_type,entity_id) VALUES ('waitlist.entry_removed','waiting_list',$1)`, [id]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/admin/volunteer-applications', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT v.*,p.title AS program_title
      FROM volunteer_applications v
      JOIN programs p ON p.id=v.program_id
      ORDER BY v.created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.patch('/api/admin/volunteer-applications/:id/verify-payment', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await pool.query<{
      id: string;
      program_id: string;
      program_title: string;
      full_name: string;
      email: string;
      phone: string;
      amount_due_ghs: string;
    }>(
      `UPDATE volunteer_applications v
       SET payment_status='PAID',amount_paid_ghs=v.amount_due_ghs
       FROM programs p
       WHERE v.program_id=p.id AND v.id=$1 AND v.payment_status='PENDING_VERIFY'
       RETURNING v.id,v.program_id,p.title AS program_title,v.full_name,v.email,v.phone,v.amount_due_ghs`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Pending volunteer payment not found' });
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details)
       VALUES ('volunteer.payment_verified','volunteer_application',$1,$2)`,
      [id,JSON.stringify({ amount_paid_ghs: rows[0].amount_due_ghs })]
    );
    await sendVolunteerPaymentConfirmation(rows[0]);
    res.json({ ok: true, payment_status: 'PAID', amount_paid_ghs: rows[0].amount_due_ghs });
  } catch (error) { next(error); }
});

app.patch('/api/admin/volunteer-applications/:id/reject-payment', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await pool.query<{
      id: string;
      program_id: string;
      program_title: string;
      full_name: string;
      email: string;
      phone: string;
    }>(
      `UPDATE volunteer_applications v
       SET payment_status='FAILED'
       FROM programs p
       WHERE v.program_id=p.id AND v.id=$1 AND v.payment_status='PENDING_VERIFY'
       RETURNING v.id,v.program_id,p.title AS program_title,v.full_name,v.email,v.phone`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Pending volunteer payment not found' });
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id)
       VALUES ('volunteer.payment_rejected','volunteer_application',$1)`,
      [id]
    );
    await sendTrackedEmail(
      rows[0].email,
      `Volunteer payment could not be verified · ${rows[0].program_title}`,
      `Hello ${rows[0].full_name},\n\nWe could not verify the MoMo transfer for your volunteer application to ${rows[0].program_title}. Please resubmit your application with the correct transaction ID or contact the program team for help. No payment has been recorded as received.`
    );
    await sendTrackedSms(
      rows[0].phone,
      `We could not verify your volunteer fee transfer for ${rows[0].program_title}. Please reapply with the correct transaction ID.`,
      'volunteer_payment_rejected',
      rows[0].program_id
    );
    res.json({ ok: true, payment_status: 'FAILED' });
  } catch (error) { next(error); }
});

app.patch('/api/admin/volunteer-applications/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const data = z.object({
      status: z.enum(['NEW','REVIEWING','APPROVED','DECLINED']),
      admin_notes: z.string().trim().max(5000).optional().default('')
    }).parse(req.body);
    const { rows: previousRows } = await pool.query<{
      status: string;
      email: string;
      phone: string;
      full_name: string;
      program_title: string;
      payment_status: string;
      amount_paid_ghs: string;
    }>(
      `SELECT v.status,v.payment_status,v.amount_paid_ghs,v.email,v.phone,v.full_name,p.title AS program_title
       FROM volunteer_applications v JOIN programs p ON p.id=v.program_id
       WHERE v.id=$1`,
      [id]
    );
    if (!previousRows.length) return res.status(404).json({ error: 'Volunteer application not found' });
    if (['PENDING_API','PENDING_VERIFY'].includes(previousRows[0].payment_status) && data.status !== 'NEW') {
      return res.status(409).json({ error: 'Wait for volunteer payment to finish before changing the application status' });
    }
    if (['REVIEWING','APPROVED'].includes(data.status) && !['FREE','PAID'].includes(previousRows[0].payment_status)) {
      return res.status(409).json({ error: 'Volunteer payment must be confirmed before reviewing or approving this application' });
    }

    const { rows } = await pool.query(
      `UPDATE volunteer_applications SET status=$1,admin_notes=$2 WHERE id=$3 RETURNING *`,
      [data.status,data.admin_notes,id]
    );
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details)
       VALUES ('volunteer.application_updated','volunteer_application',$1,$2)`,
      [id,JSON.stringify({ status: data.status })]
    );

    let invitationStatus: 'SENT' | 'SKIPPED' | 'FAILED' | null = null;
    if (previousRows[0].status !== data.status && data.status === 'APPROVED') {
      await pool.query(
        `INSERT INTO admin_roles (email,role,active)
         VALUES ($1,'USHER',true)
         ON CONFLICT (email) DO UPDATE SET role='USHER',active=true`,
        [previousRows[0].email]
      );
      invitationStatus = await inviteAdmin(previousRows[0].email, 'USHER', previousRows[0].full_name);
      await sendTrackedSms(
        previousRows[0].phone,
        `Your volunteer application for ${previousRows[0].program_title} has been approved. Check your email for your usher account setup link.`,
        'volunteer_approved'
      );
    } else if (previousRows[0].status !== data.status && data.status === 'DECLINED') {
      await sendTrackedEmail(
        previousRows[0].email,
        `Volunteer application update · ${previousRows[0].program_title}`,
        `Hello ${previousRows[0].full_name},\n\nThank you for applying to volunteer for ${previousRows[0].program_title}. We are unable to offer you a volunteer position for this program at this time. ${Number(previousRows[0].amount_paid_ghs) > 0 ? 'As stated during application, the volunteer application fee is non-refundable. ' : ''}\n\nWe appreciate your interest in LEC Group.`
      );
      await sendTrackedSms(
        previousRows[0].phone,
        `Thank you for applying to volunteer for ${previousRows[0].program_title}. We are unable to offer you a position at this time.`,
        'volunteer_declined'
      );
    }

    res.json({ ...rows[0], invitation_status: invitationStatus });
  } catch (error) { next(error); }
});

app.post('/api/admin/volunteer-applications/bulk', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      ids: z.array(z.string().uuid()).min(1).max(100),
      status: z.enum(['APPROVED','DECLINED'])
    }).parse(req.body);
    const { rows } = await pool.query<{
      id: string; status: string; payment_status: string; amount_paid_ghs: string; email: string; phone: string; full_name: string; program_title: string;
    }>(`
      SELECT v.id,v.status,v.payment_status,v.amount_paid_ghs,v.email,v.phone,v.full_name,p.title AS program_title
      FROM volunteer_applications v JOIN programs p ON p.id=v.program_id
      WHERE v.id=ANY($1::uuid[])`, [data.ids]);
    if (data.status === 'DECLINED' && rows.some(application => ['PENDING_API','PENDING_VERIFY'].includes(application.payment_status))) {
      return res.status(409).json({ error: 'Wait for selected volunteer payments to finish before declining applications' });
    }
    if (data.status === 'APPROVED' && rows.some(application => !['FREE','PAID'].includes(application.payment_status))) {
      return res.status(409).json({ error: 'Volunteer payments must be confirmed before approving selected applications' });
    }
    for (const application of rows) {
      if (application.status === data.status) continue;
      await pool.query(`UPDATE volunteer_applications SET status=$1 WHERE id=$2`, [data.status,application.id]);
      await pool.query(
        `INSERT INTO audit_logs (action,entity_type,entity_id,details)
         VALUES ('volunteer.application_updated','volunteer_application',$1,$2)`,
        [application.id,JSON.stringify({ status: data.status, bulk: true })]
      );
      if (data.status === 'APPROVED') {
        await pool.query(
          `INSERT INTO admin_roles (email,role,active) VALUES ($1,'USHER',true)
           ON CONFLICT (email) DO UPDATE SET role='USHER',active=true`,
          [application.email]
        );
        await inviteAdmin(application.email, 'USHER', application.full_name);
        await sendTrackedSms(application.phone, `Your volunteer application for ${application.program_title} has been approved. Check your email for your usher account setup link.`, 'volunteer_approved');
      } else {
        await sendTrackedEmail(application.email, `Volunteer application update · ${application.program_title}`, `Hello ${application.full_name},\n\nThank you for applying to volunteer for ${application.program_title}. We are unable to offer you a volunteer position at this time. ${Number(application.amount_paid_ghs) > 0 ? 'As stated during application, the volunteer application fee is non-refundable. ' : ''}`);
        await sendTrackedSms(application.phone, `Thank you for applying to volunteer for ${application.program_title}. We are unable to offer you a position at this time.`, 'volunteer_declined');
      }
    }
    res.json({ updated: rows.length });
  } catch (error) { next(error); }
});

app.get('/api/admin/waiting-list/export', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT w.full_name,w.email,w.phone,p.title AS program,w.created_at
      FROM waiting_list w JOIN programs p ON p.id=w.program_id
      ORDER BY w.created_at ASC`);
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"','""')}"`;
    res.type('text/csv');
    res.attachment('success-africa-waitlist.csv');
    res.write('Name,Email,Phone,Program,Joined\n');
    for (const row of rows) res.write([row.full_name,row.email,row.phone,row.program,row.created_at].map(escape).join(',') + '\n');
    res.end();
  } catch (error) { next(error); }
});

app.get('/api/admin/volunteer-applications/export', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT v.full_name,v.email,v.phone,v.preferred_role,v.availability,v.experience,v.motivation,v.status,
             v.payment_method,v.payment_status,v.amount_due_ghs,v.amount_paid_ghs,v.momo_reference_id,v.created_at,p.title AS program
      FROM volunteer_applications v JOIN programs p ON p.id=v.program_id
      ORDER BY v.created_at DESC`);
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"','""')}"`;
    res.type('text/csv');
    res.attachment('success-africa-volunteers.csv');
    res.write('Name,Email,Phone,Program,Role,Availability,Experience,Motivation,Status,Payment Method,Payment Status,Fee Due,Amount Paid,MoMo Transaction ID,Applied\n');
    for (const row of rows) {
      res.write([row.full_name,row.email,row.phone,row.program,row.preferred_role,row.availability,row.experience,row.motivation,row.status,row.payment_method,row.payment_status,row.amount_due_ghs,row.amount_paid_ghs,row.momo_reference_id,row.created_at].map(escape).join(',') + '\n');
    }
    res.end();
  } catch (error) { next(error); }
});

const careerOpportunitySchema = z.object({
  opportunity_type: z.enum(['JOB','INTERNSHIP']),
  title: z.string().trim().min(2).max(200),
  department: z.string().trim().max(160),
  location: z.string().trim().max(200),
  work_arrangement: z.enum(['','On-site','Hybrid','Remote']),
  summary: z.string().trim().max(600),
  description: z.string().trim().min(1).max(10000),
  requirements: z.string().trim().max(10000),
  application_url: z.string().trim().max(2048).refine(value =>
    value === ''
    || httpUrlSchema.safeParse(value).success
    || /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value),
    'Application link must be an HTTP(S) URL or a mailto address'
  ),
  deadline: z.iso.date().nullable(),
  status: z.enum(['OPEN','CLOSED']),
  published: z.boolean(),
  sort_order: z.number().int().min(0).max(100000)
}).strict();

app.get('/api/admin/careers', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT id,opportunity_type,title,department,location,work_arrangement,summary,description,
             requirements,application_url,deadline,status,published,sort_order,created_at,updated_at
      FROM career_opportunities
      ORDER BY sort_order ASC,created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/careers', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = careerOpportunitySchema.parse(req.body);
    const { rows } = await pool.query(`
      INSERT INTO career_opportunities
        (opportunity_type,title,department,location,work_arrangement,summary,description,requirements,
         application_url,deadline,status,published,sort_order)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [data.opportunity_type,data.title,data.department || null,data.location || null,data.work_arrangement || null,
        data.summary || null,data.description,data.requirements || null,data.application_url || null,data.deadline,
        data.status,data.published,data.sort_order]);
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('career.created','career_opportunity',$1,$2)`,
      [rows[0].id,JSON.stringify({ title: data.title, opportunity_type: data.opportunity_type })]
    );
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.put('/api/admin/careers/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const data = careerOpportunitySchema.parse(req.body);
    const { rows } = await pool.query(`
      UPDATE career_opportunities
      SET opportunity_type=$2,title=$3,department=$4,location=$5,work_arrangement=$6,summary=$7,
          description=$8,requirements=$9,application_url=$10,deadline=$11,status=$12,published=$13,
          sort_order=$14,updated_at=NOW()
      WHERE id=$1
      RETURNING *`,
      [id,data.opportunity_type,data.title,data.department || null,data.location || null,data.work_arrangement || null,
        data.summary || null,data.description,data.requirements || null,data.application_url || null,data.deadline,
        data.status,data.published,data.sort_order]);
    if (!rows.length) return res.status(404).json({ error: 'Career opportunity not found' });
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('career.updated','career_opportunity',$1,$2)`,
      [id,JSON.stringify({ title: data.title, opportunity_type: data.opportunity_type })]
    );
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.delete('/api/admin/careers/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await pool.query(
      'DELETE FROM career_opportunities WHERE id=$1 RETURNING title',
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Career opportunity not found' });
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('career.deleted','career_opportunity',$1,$2)`,
      [id,JSON.stringify({ title: rows[0].title })]
    );
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post('/api/admin/programs', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const s = z.object({
      title:z.string().trim().min(2).max(200), type:z.enum(['SUMMIT','MASTERCLASS','OTHER']),
      category:z.string().optional(), description:z.string().optional(), venue:z.string().optional(),
      city:z.string().optional(), date_display:z.string().optional(), capacity:z.coerce.number().min(1),
      start_date:z.string().datetime({ offset: true }).nullable().optional(),
      end_date:z.string().datetime({ offset: true }).nullable().optional(),
      is_paid:z.boolean().optional(), price_ghs:z.coerce.number().optional(), banner_url:z.string().optional(),
      pricing_tiers:pricingTiersSchema.optional(),
      volunteer_fee_enabled:z.boolean().optional(), volunteer_fee_ghs:z.coerce.number().min(0).optional(),
      registration_enabled:z.boolean().optional(), volunteer_enabled:z.boolean().optional(),
      highlights:z.array(z.string()).optional(), status:z.enum(['OPEN','CLOSED','DRAFT']).optional()
    });
    const d = s.parse(req.body);
    const volunteerFeeEnabled = d.type !== 'MASTERCLASS' && (d.volunteer_fee_enabled || false);
    const volunteerFee = d.type !== 'MASTERCLASS' ? d.volunteer_fee_ghs || 0 : 0;
    const volunteerEnabled = d.type !== 'MASTERCLASS' && (d.volunteer_enabled ?? true);
    if (volunteerFeeEnabled && !(Number(volunteerFee) > 0)) {
      return res.status(400).json({ error: 'Set a volunteer application fee above zero before enabling it' });
    }
    if (d.end_date && d.start_date && new Date(d.end_date) < new Date(d.start_date)) {
      return res.status(400).json({ error: 'Program end date must be after its start date' });
    }
    const isPaid = d.is_paid === true || (d.pricing_tiers || []).some(tier => tier.price_ghs > 0);
    const slug = await uniqueProgramSlug(d.title);
    const { rows } = await pool.query(`INSERT INTO programs (title,slug,type,category,description,venue,city,date_display,start_date,end_date,capacity,is_paid,price_ghs,pricing_tiers,volunteer_fee_enabled,volunteer_fee_ghs,registration_enabled,volunteer_enabled,banner_url,highlights,status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17,$18,$19,$20,$21) RETURNING *`,
      [d.title,slug,d.type,d.category||null,d.description||null,d.venue||null,d.city||null,d.date_display||null,d.start_date||null,d.end_date||null,d.capacity,isPaid,d.price_ghs||0,JSON.stringify(d.pricing_tiers || []),volunteerFeeEnabled,volunteerFee,d.registration_enabled ?? true,volunteerEnabled,d.banner_url||null,JSON.stringify(d.highlights||[]),d.status||'OPEN']);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/programs', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query<ProgramRecord>('SELECT * FROM programs ORDER BY created_at DESC');
    res.json(rows);
  } catch (error) { next(error); }
});

app.put('/api/admin/programs/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const d = req.body;
    const { rows: programRows } = await pool.query<{ type: 'SUMMIT' | 'MASTERCLASS' | 'OTHER' }>(
      'SELECT type FROM programs WHERE id=$1',
      [id]
    );
    if (!programRows.length) return res.status(404).json({ error: 'Program not found' });
    const type = d?.type === undefined
      ? programRows[0].type
      : z.enum(['SUMMIT','MASTERCLASS','OTHER']).parse(d.type);
    const isMasterclass = type === 'MASTERCLASS';
    const title = d?.title === undefined ? null : z.string().trim().min(2).max(200).parse(d.title);
    const volunteerFeeEnabled = isMasterclass ? false : d?.volunteer_fee_enabled === undefined ? null : z.boolean().parse(d.volunteer_fee_enabled);
    const volunteerFee = isMasterclass ? 0 : d?.volunteer_fee_ghs === undefined ? null : z.coerce.number().min(0).parse(d.volunteer_fee_ghs);
    const registrationEnabled = d?.registration_enabled === undefined ? null : z.boolean().parse(d.registration_enabled);
    const volunteerEnabled = isMasterclass ? false : d?.volunteer_enabled === undefined ? null : z.boolean().parse(d.volunteer_enabled);
    const pricingTiers = d?.pricing_tiers === undefined ? null : pricingTiersSchema.parse(d.pricing_tiers);
    const requestedIsPaid = d?.is_paid === undefined ? null : z.boolean().parse(d.is_paid);
    const isPaid = pricingTiers?.some(tier => tier.price_ghs > 0) ? true : requestedIsPaid;
    if (volunteerFeeEnabled === true && volunteerFee !== null && volunteerFee <= 0) {
      return res.status(400).json({ error: 'Set a volunteer application fee above zero before enabling it' });
    }
    if (volunteerFeeEnabled === true && volunteerFee === null) {
      const { rows: feeRows } = await pool.query<{ volunteer_fee_ghs: string }>(
        'SELECT volunteer_fee_ghs FROM programs WHERE id=$1',
        [id]
      );
      if (!feeRows.length) return res.status(404).json({ error: 'Program not found' });
      if (Number(feeRows[0].volunteer_fee_ghs) <= 0) {
        return res.status(400).json({ error: 'Set a volunteer application fee above zero before enabling it' });
      }
    }
    const slug = title ? await uniqueProgramSlug(title, id) : null;
    const { rows } = await pool.query<ProgramRecord>(`UPDATE programs SET title=COALESCE($1,title),slug=COALESCE($2,slug),category=COALESCE($3,category),description=COALESCE($4,description),venue=COALESCE($5,venue),city=COALESCE($6,city),date_display=COALESCE($7,date_display),capacity=COALESCE($8,capacity),is_paid=COALESCE($9,is_paid),price_ghs=COALESCE($10,price_ghs),banner_url=COALESCE($11,banner_url),status=COALESCE($12,status),highlights=COALESCE($13,highlights),start_date=COALESCE($14,start_date),end_date=COALESCE($15,end_date),volunteer_fee_enabled=COALESCE($16,volunteer_fee_enabled),volunteer_fee_ghs=COALESCE($17,volunteer_fee_ghs),type=COALESCE($19,type),registration_enabled=COALESCE($20,registration_enabled),volunteer_enabled=COALESCE($21,volunteer_enabled),pricing_tiers=COALESCE($22::jsonb,pricing_tiers) WHERE id=$18 RETURNING *`,
      [title,slug,d.category,d.description,d.venue,d.city,d.date_display,d.capacity,isPaid,d.price_ghs,d.banner_url,d.status,d.highlights ? JSON.stringify(d.highlights) : null,d.start_date,d.end_date,volunteerFeeEnabled,volunteerFee,id,type,registrationEnabled,volunteerEnabled,pricingTiers === null ? null : JSON.stringify(pricingTiers)]);
    if (!rows.length) return res.status(404).json({ error: 'Program not found' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.post('/api/admin/programs/:id/duplicate', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const original = await pool.query<ProgramRecord>('SELECT * FROM programs WHERE id=$1', [id]);
    if (!original.rows.length) return res.status(404).json({ error: 'Program not found' });
    const title = `${original.rows[0].title} (Copy)`;
    const slug = await uniqueProgramSlug(title);
    const { rows } = await pool.query<ProgramRecord>(`
      INSERT INTO programs
        (title,slug,type,category,description,venue,city,date_display,start_date,end_date,capacity,is_paid,price_ghs,pricing_tiers,volunteer_fee_enabled,volunteer_fee_ghs,registration_enabled,volunteer_enabled,banner_url,highlights,status)
      SELECT $2::varchar,$3::varchar,type,category,description,venue,city,date_display,start_date,end_date,capacity,is_paid,price_ghs,pricing_tiers,
        CASE WHEN type='MASTERCLASS' THEN false ELSE volunteer_fee_enabled END,
        CASE WHEN type='MASTERCLASS' THEN 0 ELSE volunteer_fee_ghs END,
        registration_enabled,
        CASE WHEN type='MASTERCLASS' THEN false ELSE volunteer_enabled END,
        banner_url,highlights,'DRAFT'
      FROM programs WHERE id=$1
      RETURNING *`, [id,title,slug]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.delete('/api/admin/programs/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const registrations = await pool.query('SELECT 1 FROM registrations WHERE program_id=$1 LIMIT 1', [id]);
    if (registrations.rows.length) {
      return res.status(409).json({ error: 'This program has registrations. Archive it instead of deleting it.' });
    }
    const { rowCount } = await pool.query('DELETE FROM programs WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Program not found' });
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,entity_id)
       VALUES ('program.deleted','program',$1)`,
      [id]
    );
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.patch('/api/admin/registrations/:id/approve-payment', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const { rows } = await pool.query<RegistrationRecord & { title: string; date_display: string | null; venue: string | null }>(`UPDATE registrations SET payment_status='PAID',amount_paid_ghs=GREATEST(0,COALESCE(tier_price_ghs,(SELECT price_ghs FROM programs WHERE id=registrations.program_id))-COALESCE(discount_amount_ghs,0)) WHERE id=$1 AND payment_status='PENDING_VERIFY' RETURNING registrations.*,(SELECT title FROM programs WHERE id=registrations.program_id) AS title,(SELECT date_display FROM programs WHERE id=registrations.program_id) AS date_display,(SELECT venue FROM programs WHERE id=registrations.program_id) AS venue`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Pending verification not found' });
    const settings = await loadPageSettings();
    const values = { name: rows[0].full_name, ticket_code: rows[0].ticket_code, program: rows[0].title, date: rows[0].date_display, venue: rows[0].venue };
    await sendTrackedSms(rows[0].phone, applyMessageTemplate(messageTemplate(settings, 'registration_sms_template', 'Payment verified for {program}. Your seat is confirmed. Ticket: {ticket_code}.'), values), 'payment_verified', rows[0].program_id, rows[0].id);
    await sendTrackedEmail(
      rows[0].email,
      applyMessageTemplate(messageTemplate(settings, 'registration_email_subject', 'Your {program} registration is confirmed'), values),
      applyMessageTemplate(messageTemplate(settings, 'registration_email_body', 'Your ticket is {ticket_code} for {program}.'), values),
      applyMessageTemplate(messageTemplate(settings, 'registration_email_heading', 'Registration confirmed for {program}'), values),
      applyMessageTemplate(messageTemplate(settings, 'registration_email_preheader', 'Your {program} ticket details are ready.'), values),
      rows[0].ticket_code
    );
    res.json(rows[0]);
  } catch (error) { next(error); }
});

const checkInHandler: RequestHandler = async (req, res, next) => {
  try {
    const { ticket_code, phone } = req.body;
    if (!ticket_code && !phone) return res.status(400).json({ error: 'Ticket code or phone is required' });
    const result = await pool.query<RegistrationRecord & { title: string }>(`SELECT r.*,p.title FROM registrations r JOIN programs p ON p.id=r.program_id WHERE r.ticket_code=$1 OR r.phone=$2 LIMIT 1`, [ticket_code || '', normalizePhone(phone || '')]);
    if (!result.rows.length) return res.status(404).json({ error: 'Invalid ticket or delegate' });
    const registration = result.rows[0];
    if (!['FREE','PAID'].includes(registration.payment_status)) return res.status(409).json({ error: 'Payment not confirmed', status: registration.payment_status, registration });
    if (registration.checked_in) return res.status(409).json({ error: 'Ticket already used', status: 'USED', registration });
    const updated = await pool.query<RegistrationRecord>(`UPDATE registrations SET checked_in=true,checked_in_at=NOW() WHERE id=$1 AND checked_in=false RETURNING *`, [registration.id]);
    if (!updated.rows.length) {
      return res.status(409).json({
        error: 'Ticket already used',
        status: 'USED',
        registration: { ...registration, checked_in: true }
      });
    }
    res.json({ ...updated.rows[0], title: registration.title, status: 'VALID' });
  } catch (error) { next(error); }
};

app.post('/api/admin/checkin', requireAdmin, requireRoles('SUPER_ADMIN'), checkInHandler);
app.post('/api/usher/checkin', requireUsher, checkInHandler);

app.post('/api/admin/sms/broadcast', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      program_id: z.string().uuid().nullable().optional(),
      message: z.string().trim().min(1).max(500)
    }).parse(req.body);
    const programId = data.program_id || null;
    if (programId) {
      const { rows: programRows } = await pool.query('SELECT 1 FROM programs WHERE id=$1', [programId]);
      if (!programRows.length) return res.status(404).json({ error: 'Program not found' });
    }
    const recipients = await loadBroadcastRecipients(programId, 'sms');
    const statuses: DeliveryStatus[] = [];
    for (const recipient of recipients) {
      const text = applyMessageTemplate(data.message, broadcastVariables(recipient));
      statuses.push(await sendTrackedSms(normalizePhone(recipient.phone), text, 'admin_broadcast', recipient.program_id, recipient.id));
    }
    const summary = summarizeDeliveries(statuses);
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,details) VALUES ('sms.broadcast','sms',$1)`,
      [JSON.stringify({ program_id: programId, ...summary })]
    );
    res.json(summary);
  } catch (error) { next(error); }
});

app.post('/api/admin/email/broadcast', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      program_id: z.string().uuid().nullable().optional(),
      subject: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(5000)
    }).parse(req.body);
    const programId = data.program_id || null;
    if (programId) {
      const { rows: programRows } = await pool.query('SELECT 1 FROM programs WHERE id=$1', [programId]);
      if (!programRows.length) return res.status(404).json({ error: 'Program not found' });
    }
    const recipients = await loadBroadcastRecipients(programId, 'email');
    const statuses: DeliveryStatus[] = [];
    for (const recipient of recipients) {
      const variables = broadcastVariables(recipient);
      statuses.push(await sendTrackedEmail(
        recipient.email,
        applyMessageTemplate(data.subject, variables),
        applyMessageTemplate(data.body, variables)
      ));
    }
    const summary = summarizeDeliveries(statuses);
    await pool.query(
      `INSERT INTO audit_logs (action,entity_type,details) VALUES ('email.broadcast','email',$1)`,
      [JSON.stringify({ program_id: programId, ...summary })]
    );
    res.json(summary);
  } catch (error) { next(error); }
});

app.get('/api/admin/notifications/logs', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN','FINANCE'), async (_, res, next) => {
  try {
    const [emails, sms] = await Promise.all([
      pool.query(`SELECT id,recipient,subject,status,error,created_at FROM email_logs ORDER BY created_at DESC LIMIT 100`),
      pool.query(`SELECT id,recipient,purpose,status,error,created_at FROM sms_logs ORDER BY created_at DESC LIMIT 100`)
    ]);
    res.json({ emails: emails.rows, sms: sms.rows });
  } catch (error) { next(error); }
});

app.post('/api/admin/notifications/retry', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const data = z.object({
      channel: z.enum(['email','sms']),
      id: z.string().uuid()
    }).parse(req.body);
    if (data.channel === 'email') {
      const { rows } = await pool.query<{ recipient: string; subject: string; body: string | null }>(
        'SELECT recipient,subject,body FROM email_logs WHERE id=$1',
        [data.id]
      );
      if (!rows.length) return res.status(404).json({ error: 'Email log not found' });
      try {
        await sendEmail(rows[0].recipient, rows[0].subject, '', rows[0].body || '');
        await pool.query(`UPDATE email_logs SET status='SENT',error=NULL WHERE id=$1`, [data.id]);
        res.json({ ok: true, status: 'SENT' });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Email delivery failed';
        await pool.query(`UPDATE email_logs SET status='FAILED',error=$1 WHERE id=$2`, [message,data.id]);
        return res.status(502).json({ error: message });
      }
    } else {
      const { rows } = await pool.query<{ recipient: string; message: string }>(
        'SELECT recipient,message FROM sms_logs WHERE id=$1',
        [data.id]
      );
      if (!rows.length) return res.status(404).json({ error: 'SMS log not found' });
      try {
        const result = await sendSMS(rows[0].recipient, rows[0].message);
        const status = typeof result === 'object' ? 'SKIPPED' : 'SENT';
        await pool.query(`UPDATE sms_logs SET status=$1,error=NULL WHERE id=$2`, [status,data.id]);
        res.json({ ok: true, status });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'SMS delivery failed';
        await pool.query(`UPDATE sms_logs SET status='FAILED',error=$1 WHERE id=$2`, [message,data.id]);
        return res.status(502).json({ error: message });
      }
    }
  } catch (error) { next(error); }
});

app.get('/api/cron/event-reminders', async (req, res, next) => {
  try {
    const expected = process.env.CRON_SECRET;
    const supplied = req.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
    const expectedBuffer = Buffer.from(expected || '');
    const suppliedBuffer = Buffer.from(supplied);
    if (!expected) return res.status(503).json({ error: 'Scheduled messages are not configured' });
    if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const settings = await loadPageSettings();
    const upcoming = await pool.query<{ id: string; program_id: string; full_name: string; phone: string; ticket_code: string; title: string; date_display: string | null; venue: string | null }>(`
      SELECT r.id,r.program_id,r.full_name,r.phone,r.ticket_code,p.title,p.date_display,p.venue
      FROM registrations r JOIN programs p ON p.id=r.program_id
      WHERE r.communications_opt_in=true AND r.payment_status IN ('FREE','PAID')
        AND p.start_date::date=CURRENT_DATE + INTERVAL '1 day'`);
    const past = await pool.query<{ id: string; program_id: string; full_name: string; phone: string; ticket_code: string; title: string; date_display: string | null; venue: string | null }>(`
      SELECT r.id,r.program_id,r.full_name,r.phone,r.ticket_code,p.title,p.date_display,p.venue
      FROM registrations r JOIN programs p ON p.id=r.program_id
      WHERE r.communications_opt_in=true AND r.payment_status IN ('FREE','PAID')
        AND COALESCE(p.end_date,p.start_date)::date=CURRENT_DATE - INTERVAL '1 day'`);
    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const deliver = async (
      recipients: typeof upcoming.rows,
      type: 'event_reminder' | 'post_event_followup',
      templateKey: string,
      fallback: string
    ) => {
      for (const person of recipients) {
        const { rows: claims } = await pool.query<{ id: string }>(`
          INSERT INTO event_notification_deliveries (registration_id,notification_type,status)
          VALUES ($1,$2,'PROCESSING')
          ON CONFLICT (registration_id,notification_type) DO UPDATE
            SET status='PROCESSING',error=NULL,updated_at=NOW()
            WHERE event_notification_deliveries.status IN ('FAILED','SKIPPED')
              AND event_notification_deliveries.updated_at < NOW() - INTERVAL '15 minutes'
          RETURNING id`, [person.id,type]);
        if (!claims.length) continue;
        const message = applyMessageTemplate(messageTemplate(settings, templateKey, fallback), {
          name: person.full_name,
          ticket_code: person.ticket_code,
          program: person.title,
          date: person.date_display,
          venue: person.venue
        });
        const status = await sendTrackedSms(person.phone, message, type, person.program_id, person.id);
        const deliveryStatus = status === 'SENT' ? 'SENT' : status;
        await pool.query(
          'UPDATE event_notification_deliveries SET status=$1,error=$2,updated_at=NOW() WHERE id=$3',
          [deliveryStatus,status === 'FAILED' ? 'SMS provider delivery failed' : null,claims[0].id]
        );
        if (status === 'SENT') sent += 1;
        else if (status === 'SKIPPED') skipped += 1;
        else failed += 1;
      }
    };
    await deliver(upcoming.rows, 'event_reminder', 'event_reminder_sms_template', 'Hi {name}, your {program} is tomorrow at {venue}. Ticket: {ticket_code}.');
    await deliver(past.rows, 'post_event_followup', 'post_event_sms_template', 'Thank you for joining {program}, {name}! We hope to see you again. Reply to share your feedback.');
    res.json({ sent, skipped, failed });
  } catch (error) { next(error); }
});

app.get('/api/admin/registrations/export', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const conditions = [];
    const params = [];
    if (req.query.program_id) { params.push(req.query.program_id); conditions.push(`r.program_id=$${params.length}`); }
    if (req.query.payment_status) { params.push(req.query.payment_status); conditions.push(`r.payment_status=$${params.length}`); }
    if (req.query.program_type) { params.push(req.query.program_type); conditions.push(`p.type=$${params.length}`); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const formFields = await pool.query<{ fields: Array<{ id: string; label: string; system?: boolean; visible?: boolean }> }>(
      `SELECT fields FROM form_definitions WHERE form_key IN ('registration','masterclass')`
    );
    const customQuestions = new Map<string, string>();
    for (const row of formFields.rows) {
      for (const field of row.fields) {
        if (!field.system && field.visible !== false) customQuestions.set(field.id, field.label);
      }
    }
    const customQuestionHeaders = Array.from(customQuestions.values());
    const customQuestionIds = Array.from(customQuestions.keys());
    const { rows } = await pool.query(`SELECT r.ticket_code,r.full_name,r.email,r.phone,COALESCE(r.institution,r.custom_answers->>'institution') AS institution,r.custom_answers,r.payment_status,r.amount_paid_ghs,r.momo_reference_id,r.tier_name,r.tier_price_ghs,r.promo_code,r.discount_amount_ghs,r.checked_in,r.created_at,p.title FROM registrations r JOIN programs p ON p.id=r.program_id ${where} ORDER BY r.created_at DESC`, params);
    res.setHeader('Content-Type','text/csv');
    res.setHeader('Content-Disposition','attachment; filename="delegates.csv"');
    const escape = (v: unknown): string => `"${String(v ?? '').replaceAll('"','""')}"`;
    const headers = ['Ticket','Name','Email','Phone','Institution','Payment','Tier','Tier Price','Promo Code','Discount Amount','MoMo Reference','Amount','Checked In','Created','Program',...customQuestionHeaders];
    res.write(headers.map(escape).join(',') + '\n');
    for (const r of rows) {
      const answers = r.custom_answers && typeof r.custom_answers === 'object' ? r.custom_answers as Record<string, unknown> : {};
      const customAnswerValues = customQuestionIds.map(id => {
        const value = answers[id];
        if (Array.isArray(value)) return value.join('; ');
        return value;
      });
      res.write([r.ticket_code,r.full_name,r.email,r.phone,r.institution,r.payment_status,r.tier_name,r.tier_price_ghs,r.promo_code,r.discount_amount_ghs,r.momo_reference_id,r.amount_paid_ghs,r.checked_in,r.created_at,r.title,...customAnswerValues].map(escape).join(',') + '\n');
    }
    res.end();
  } catch (error) { next(error); }
});

app.put('/api/admin/settings/payment', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const d = req.body;
    const { rows } = await pool.query(`UPDATE platform_settings SET momo_api_enabled=COALESCE($1,momo_api_enabled),fallback_enabled=COALESCE($2,fallback_enabled),fallback_number=COALESCE($3,fallback_number),fallback_account_name=COALESCE($4,fallback_account_name),fallback_instructions=COALESCE($5,fallback_instructions) WHERE id=1 RETURNING momo_api_enabled,fallback_enabled,fallback_network,fallback_number,fallback_account_name,fallback_instructions`, [d.momo_api_enabled,d.fallback_enabled,d.fallback_number,d.fallback_account_name,d.fallback_instructions]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.put('/api/admin/settings/pages', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const parsedPageSettings = z.record(z.string(), z.unknown()).safeParse(req.body);
    if (!parsedPageSettings.success) return res.status(400).json({ error: 'Page settings must be an object' });
    const parsedSocialLinks = socialLinksSchema.safeParse(parsedPageSettings.data);
    if (!parsedSocialLinks.success) return res.status(400).json({ error: 'Social links must be valid HTTP or HTTPS URLs' });
    const parsedTemplates = notificationTemplatesSchema.safeParse(parsedPageSettings.data);
    if (!parsedTemplates.success) return res.status(400).json({ error: 'Notification templates contain invalid fields' });
    const pageSettings = parsedPageSettings.data;
    const { rows } = await pool.query<PageSettingsRecord>(
      `UPDATE platform_settings SET page_settings=$1::jsonb WHERE id=1 RETURNING page_settings`,
      [JSON.stringify(pageSettings)]
    );
    res.json(rows[0].page_settings);
  } catch (error) { next(error); }
});

app.get('/api/admin/partners', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM partner_inquiries ORDER BY created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.patch('/api/admin/partners/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const status = z.enum(['NEW','CONTACTED','CLOSED']).parse(req.body.status);
    const { rows } = await pool.query(`UPDATE partner_inquiries SET status=$1 WHERE id=$2 RETURNING *`, [status,req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Inquiry not found' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/refunds', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT rr.*,r.full_name,r.email,r.ticket_code,r.amount_paid_ghs FROM refund_requests rr JOIN registrations r ON r.id=rr.registration_id ORDER BY rr.created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.patch('/api/admin/refunds/:id', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const status = z.enum(['NEW','APPROVED','REJECTED','COMPLETED']).parse(req.body.status);
    const { rows } = await pool.query(`UPDATE refund_requests SET status=$1,resolved_at=CASE WHEN $1 IN ('APPROVED','REJECTED','COMPLETED') THEN NOW() ELSE resolved_at END WHERE id=$2 RETURNING *`, [status,req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Refund request not found' });
    await pool.query(`UPDATE registrations SET refund_status=$1 WHERE id=(SELECT registration_id FROM refund_requests WHERE id=$2)`, [status,req.params.id]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/roles', requireAdmin, requireRoles('SUPER_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM admin_roles ORDER BY created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/roles', requireAdmin, requireRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      email: z.string().trim().email().transform(value => value.toLowerCase()),
      role: z.enum(['SUPER_ADMIN','PROGRAM_ADMIN','USHER','FINANCE'])
    }).parse(req.body);
    const { rows } = await pool.query(`INSERT INTO admin_roles (email,role) VALUES ($1,$2) ON CONFLICT (email) DO UPDATE SET role=EXCLUDED.role,active=true RETURNING *`, [data.email,data.role]);
    const emailStatus = await inviteAdmin(data.email, data.role);
    res.status(201).json({ ...rows[0], email_status: emailStatus });
  } catch (error) { next(error); }
});

app.get('/api/admin/audit', requireAdmin, requireRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const query = z.object({
      action: z.string().trim().max(100).optional(),
      entity_type: z.string().trim().max(100).optional(),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
      limit: z.coerce.number().int().min(1).max(500).optional().default(100),
      offset: z.coerce.number().int().min(0).optional().default(0)
    }).parse(req.query);
    const clauses: string[] = [];
    const values: unknown[] = [];
    if (query.action) {
      values.push(query.action);
      clauses.push(`action ILIKE '%' || $${values.length} || '%'`);
    }
    if (query.entity_type) {
      values.push(query.entity_type);
      clauses.push(`entity_type=$${values.length}`);
    }
    if (query.from) {
      values.push(query.from);
      clauses.push(`created_at >= $${values.length}`);
    }
    if (query.to) {
      values.push(query.to);
      clauses.push(`created_at <= $${values.length}`);
    }
    values.push(query.limit, query.offset);
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    res.json(rows);
  } catch (error) { next(error); }
});

app.put('/api/admin/metadata', requireAdmin, requireRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      title: z.string().optional(), description: z.string().optional(), og_image: z.string().optional(),
      privacy_policy: z.string().optional(), terms: z.string().optional(), cookie_consent: z.boolean().optional()
    }).parse(req.body);
    const { rows } = await pool.query(`UPDATE site_metadata SET title=COALESCE($1,title),description=COALESCE($2,description),og_image=COALESCE($3,og_image),privacy_policy=COALESCE($4,privacy_policy),terms=COALESCE($5,terms),cookie_consent=COALESCE($6,cookie_consent) WHERE id=1 RETURNING *`, [data.title,data.description,data.og_image,data.privacy_policy,data.terms,data.cookie_consent]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/promo-codes', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM promo_codes ORDER BY created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/promo-codes', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE'), async (req, res, next) => {
  try {
    const data = z.object({
      code: z.string().trim().min(2),
      discount_type: z.enum(['PERCENTAGE','AMOUNT']),
      discount_value: z.coerce.number().positive(),
      valid_until: z.string().nullable().optional(),
      active: z.boolean().optional()
    }).parse(req.body);
    if (data.discount_type === 'PERCENTAGE' && data.discount_value > 100) {
      return res.status(400).json({ error: 'Percentage discount cannot exceed 100' });
    }
    const discountPercent = data.discount_type === 'PERCENTAGE' ? data.discount_value : 0;
    const discountAmount = data.discount_type === 'AMOUNT' ? data.discount_value : 0;
    const { rows } = await pool.query(`INSERT INTO promo_codes (code,discount_type,discount_percent,discount_amount,valid_until,active) VALUES (UPPER($1),$2,$3,$4,$5,$6) RETURNING *`, [data.code,data.discount_type,discountPercent,discountAmount,data.valid_until || null,data.active !== false]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/program-speakers', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (_, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT ps.program_id,ps.speaker_id,ps.topic,p.title AS program_title,s.name AS speaker_name
      FROM program_speakers ps
      JOIN programs p ON p.id=ps.program_id
      JOIN speakers s ON s.id=ps.speaker_id
      ORDER BY p.title,s.name`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/program-speakers', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      program_id: z.string().uuid(),
      speaker_id: z.string().uuid(),
      topic: z.string().trim().max(200).optional()
    }).parse(req.body);
    const { rows } = await pool.query(`
      INSERT INTO program_speakers (program_id,speaker_id,topic) VALUES ($1,$2,$3)
      ON CONFLICT (program_id,speaker_id) DO UPDATE SET topic=EXCLUDED.topic
      RETURNING *`, [data.program_id,data.speaker_id,data.topic || null]);
    await pool.query(`INSERT INTO audit_logs (action,entity_type,details) VALUES ('speaker.assigned','program_speaker',$1)`, [JSON.stringify(data)]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.delete('/api/admin/program-speakers/:programId/:speakerId', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const programId = z.string().uuid().parse(req.params.programId);
    const speakerId = z.string().uuid().parse(req.params.speakerId);
    await pool.query('DELETE FROM program_speakers WHERE program_id=$1 AND speaker_id=$2', [programId,speakerId]);
    await pool.query(`INSERT INTO audit_logs (action,entity_type,details) VALUES ('speaker.unassigned','program_speaker',$1)`, [JSON.stringify({ program_id: programId, speaker_id: speakerId })]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/admin/content/:type', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const contentType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
    const allowed = new Set(['speakers','testimonials','itinerary_items','impact_stats','media_items','program_agenda','faqs','sponsors']);
    if (!allowed.has(contentType)) return res.status(404).json({ error: 'Content type not found' });
    const orderBy = contentType === 'speakers'
      ? 'sort_order,name'
      : contentType === 'program_agenda'
        ? 'sort_order,time_label'
        : 'sort_order,id';
    const { rows } = await pool.query(`SELECT * FROM ${contentType} ORDER BY ${orderBy}`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/content/:type', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const type = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
    const d = req.body;
    let query = '';
    let values: unknown[] = [];
    if (type === 'speakers') {
      query = `INSERT INTO speakers (name,role,organization,bio,photo_url,published,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`;
      values = [d.name,d.role,d.organization,d.bio,d.photo_url,d.published !== false,d.sort_order || 0];
    } else if (type === 'testimonials') {
      query = `INSERT INTO testimonials (quote,person_name,person_role,photo_url,published,sort_order) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`;
      values = [d.quote,d.person_name,d.person_role,d.photo_url,d.published!==false,d.sort_order||0];
    } else if (type === 'itinerary_items') {
      query = `INSERT INTO itinerary_items (date_label,title,venue,time_label,sort_order,published) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`;
      values = [d.date_label,d.title,d.venue,d.time_label,d.sort_order||0,d.published!==false];
    } else if (type === 'impact_stats') {
      query = `INSERT INTO impact_stats (value,label,sort_order,published) VALUES ($1,$2,$3,$4) RETURNING *`;
      values = [d.value,d.label,d.sort_order||0,d.published!==false];
    } else if (type === 'media_items') {
      query = `INSERT INTO media_items (title,image_url,caption,category,sort_order,published) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`;
      values = [d.title,d.image_url,d.caption,d.category,d.sort_order||0,d.published!==false];
    } else if (type === 'faqs') {
      const data = z.object({
        question: z.string().trim().min(1).max(500),
        answer: z.string().trim().min(1).max(5000),
        sort_order: z.coerce.number().int().min(0).default(0),
        published: z.boolean().default(true)
      }).parse(d);
      query = `INSERT INTO faqs (question,answer,sort_order,published) VALUES ($1,$2,$3,$4) RETURNING *`;
      values = [data.question,data.answer,data.sort_order,data.published];
    } else if (type === 'sponsors') {
      const data = z.object({
        name: z.string().trim().min(1).max(160),
        logo_url: imageUrlSchema,
        website_url: z.string().trim().refine(value => !value || httpUrlSchema.safeParse(value).success).optional(),
        tier: z.string().trim().max(120).optional(),
        sort_order: z.coerce.number().int().min(0).default(0),
        published: z.boolean().default(true)
      }).parse(d);
      query = `INSERT INTO sponsors (name,logo_url,website_url,tier,sort_order,published) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`;
      values = [data.name,data.logo_url,data.website_url || null,data.tier || null,data.sort_order,data.published];
    } else if (type === 'program_agenda') {
      const data = z.object({
        program_id: z.string().uuid(),
        time_label: z.string().trim().max(100).optional(),
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(5000).optional(),
        speaker_name: z.string().trim().max(160).optional(),
        sort_order: z.coerce.number().int().min(0).default(0),
        published: z.boolean().default(true)
      }).parse(d);
      query = `INSERT INTO program_agenda (program_id,time_label,title,description,speaker_name,sort_order,published) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`;
      values = [data.program_id,data.time_label || null,data.title,data.description || null,data.speaker_name || null,data.sort_order,data.published];
    } else {
      return res.status(404).json({ error: 'Content type not found' });
    }
    const { rows } = await pool.query(query, values);
    await pool.query(`INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('content.created',$1,$2,$3)`, [type,rows[0].id,JSON.stringify(d)]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

app.put('/api/admin/content/:type/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const type = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
    const id = z.string().uuid().parse(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
    if (!Object.hasOwn(contentUpdateSchemas, type)) return res.status(404).json({ error: 'Content type not found' });
    const schema = contentUpdateSchemas[type as keyof typeof contentUpdateSchemas];
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Content fields are invalid', details: parsed.error.issues });
    const fields = Object.entries(parsed.data).filter(([, value]) => value !== undefined);
    if (!fields.length) return res.status(400).json({ error: 'At least one field is required' });
    const assignments = fields.map(([column], index) => `${column}=$${index + 1}`).join(',');
    const values = fields.map(([, value]) => value);
    const { rows } = await pool.query(
      `UPDATE ${type} SET ${assignments} WHERE id=$${values.length + 1} RETURNING *`,
      [...values,id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Content entry not found' });
    await pool.query(`INSERT INTO audit_logs (action,entity_type,entity_id,details) VALUES ('content.updated',$1,$2,$3)`, [type,id,JSON.stringify(Object.fromEntries(fields))]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.delete('/api/admin/content/:type/:id', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const contentType = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
    const contentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const allowed = new Set(['speakers','testimonials','itinerary_items','impact_stats','media_items','program_agenda','faqs','sponsors']);
    if (!allowed.has(contentType)) return res.status(404).json({ error: 'Content type not found' });
    await pool.query(`DELETE FROM ${contentType} WHERE id=$1`, [contentId]);
    await pool.query(`INSERT INTO audit_logs (action,entity_type,entity_id) VALUES ('content.deleted',$1,$2)`, [contentType,contentId]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post('/api/admin/uploads/presign', requireAdmin, requireRoles('SUPER_ADMIN','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const data = z.object({
      fileName: z.string().trim().min(1).max(255),
      contentType: z.string().regex(/^image\/(jpeg|png|webp|gif|svg\+xml)$/)
    }).parse(req.body);
    const key = `images/${crypto.randomUUID()}-${data.fileName.replace(/[^a-zA-Z0-9.-]/g,'-')}`;
    res.json(await getUploadUrl(key, data.contentType));
  } catch (error) { next(error); }
});

app.get('/api/admin/registrations', requireAdmin, requireRoles('SUPER_ADMIN','FINANCE','PROGRAM_ADMIN'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT r.*,p.title,p.slug,p.type AS program_type FROM registrations r JOIN programs p ON p.id=r.program_id ORDER BY r.created_at DESC`);
    res.json(rows);
  } catch (error) { next(error); }
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.status(404).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=League+Spartan:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
    <title>Page Not Found | LEC Group</title>
    <style>
      * { box-sizing: border-box; }
      body { display: grid; min-height: 100vh; margin: 0; padding: 24px; place-items: center; background: #f7f5ef; color: #163126; font-family: "League Spartan", Arial, sans-serif; }
      main { width: min(100%, 680px); padding: clamp(32px, 7vw, 64px); border: 1px solid #e3e7e2; border-radius: 28px; background: #fff; box-shadow: 0 24px 80px rgba(11,42,32,.09); text-align: center; }
      img { width: 132px; height: auto; }
      .eyebrow { margin: 36px 0 10px; color: #94700d; font-size: 12px; font-weight: 800; letter-spacing: .2em; text-transform: uppercase; }
      h1 { margin: 0; color: #12372a; font-family: "League Spartan", Arial, sans-serif; font-size: clamp(42px, 9vw, 68px); font-weight: 400; line-height: 1; }
      p { max-width: 430px; margin: 18px auto 28px; color: #64736a; line-height: 1.7; }
      nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
      nav a { display: inline-flex; min-height: 46px; align-items: center; justify-content: center; padding: 0 20px; border: 1px solid #12372a; border-radius: 999px; color: #12372a; font-size: 14px; font-weight: 700; text-decoration: none; }
      nav a:first-child { background: #12372a; color: #fff; }
      a:focus-visible { outline: 3px solid #f2c94c; outline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <a href="/" aria-label="LEC Group home"><img src="/images/LEC-logo.svg" alt="LEC Group"></a>
      <div class="eyebrow">Error 404</div>
      <h1>We can't find that page</h1>
      <p>The link may be out of date, or the page may have moved. Explore our programs or return to the homepage.</p>
      <nav aria-label="Helpful links"><a href="/">Go to homepage</a><a href="/programs/">Explore programs</a></nav>
    </main>
  </body>
</html>`);
});

const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  console.error(err);
  if (err instanceof FormAnswerError) return res.status(400).json({ error: err.message });
  if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0]?.message || 'Invalid request' });
  res.status(500).json({ error: err instanceof Error ? err.message : 'Server error' });
};
app.use(errorHandler);

const port = process.env.PORT || 5000;
if (!process.env.VERCEL) {
  app.listen(port, () => console.log(`LEC API listening on http://localhost:${port}`));
}

export default app;
