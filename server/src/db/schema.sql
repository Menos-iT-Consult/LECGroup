CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
  CREATE TYPE program_type AS ENUM ('SUMMIT', 'MASTERCLASS', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
ALTER TYPE program_type ADD VALUE IF NOT EXISTS 'OTHER';
DO $$ BEGIN
  CREATE TYPE program_status AS ENUM ('OPEN', 'CLOSED', 'DRAFT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('FREE', 'MOMO_API', 'MOMO_FALLBACK');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('FREE', 'PENDING_API', 'PENDING_VERIFY', 'PAID', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE inquiry_status AS ENUM ('NEW', 'CONTACTED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR NOT NULL,
  slug VARCHAR UNIQUE NOT NULL,
  type program_type NOT NULL,
  category VARCHAR,
  description TEXT,
  venue VARCHAR,
  city VARCHAR,
  date_display VARCHAR,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  capacity INTEGER NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT false,
  price_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  pricing_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  volunteer_fee_enabled BOOLEAN NOT NULL DEFAULT false,
  volunteer_fee_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  registration_enabled BOOLEAN NOT NULL DEFAULT true,
  volunteer_enabled BOOLEAN NOT NULL DEFAULT true,
  banner_url TEXT,
  highlights JSONB DEFAULT '[]',
  status program_status NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE programs
  ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS volunteer_fee_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS volunteer_fee_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS registration_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS volunteer_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pricing_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE programs
SET volunteer_fee_enabled = false, volunteer_fee_ghs = 0, volunteer_enabled = false
WHERE type = 'MASTERCLASS';

UPDATE programs
SET status = 'DRAFT'
WHERE slug IN (
  'ug-summit-2027',
  'knust-summit-2027',
  'ada-coe-summit-2027',
  'financial-intelligence-masterclass'
);

CREATE TABLE IF NOT EXISTS speakers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,
  role VARCHAR,
  organization VARCHAR,
  bio TEXT,
  photo_url TEXT
);

ALTER TABLE speakers
  ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

UPDATE speakers
SET published = false
WHERE name IN ('Dr. Kwame Mensah', 'Ama Serwaa Boateng', 'Michael Owusu');

CREATE TABLE IF NOT EXISTS program_speakers (
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  speaker_id UUID NOT NULL REFERENCES speakers(id) ON DELETE CASCADE,
  topic VARCHAR,
  PRIMARY KEY (program_id, speaker_id)
);

CREATE TABLE IF NOT EXISTS career_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_type VARCHAR NOT NULL CHECK (opportunity_type IN ('JOB','INTERNSHIP')),
  title VARCHAR NOT NULL,
  department VARCHAR,
  location VARCHAR,
  work_arrangement VARCHAR,
  summary TEXT,
  description TEXT NOT NULL,
  requirements TEXT,
  application_url TEXT,
  deadline DATE,
  status VARCHAR NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  published BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  ticket_code VARCHAR UNIQUE NOT NULL,
  full_name VARCHAR NOT NULL,
  email VARCHAR NOT NULL,
  phone VARCHAR NOT NULL,
  institution VARCHAR,
  level_or_role VARCHAR,
  payment_method payment_method NOT NULL,
  payment_status payment_status NOT NULL,
  momo_reference_id VARCHAR,
  payer_momo_number VARCHAR,
  communications_opt_in BOOLEAN NOT NULL DEFAULT false,
  amount_paid_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  checked_in BOOLEAN NOT NULL DEFAULT false,
  checked_in_at TIMESTAMPTZ,
  custom_answers JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS promo_code VARCHAR,
  ADD COLUMN IF NOT EXISTS discount_amount_ghs NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tier_id VARCHAR,
  ADD COLUMN IF NOT EXISTS tier_name VARCHAR,
  ADD COLUMN IF NOT EXISTS tier_price_ghs NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS tier_benefits JSONB,
  ADD COLUMN IF NOT EXISTS refund_status VARCHAR NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS waiting_list BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS communications_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_answers JSONB NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS partner_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name VARCHAR NOT NULL,
  contact_person VARCHAR NOT NULL,
  email VARCHAR NOT NULL,
  phone VARCHAR NOT NULL,
  interest_type VARCHAR,
  message TEXT,
  custom_answers JSONB NOT NULL DEFAULT '{}',
  status inquiry_status NOT NULL DEFAULT 'NEW',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE partner_inquiries
  ADD COLUMN IF NOT EXISTS custom_answers JSONB NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS volunteer_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  full_name VARCHAR NOT NULL,
  email VARCHAR NOT NULL,
  phone VARCHAR NOT NULL,
  preferred_role VARCHAR NOT NULL,
  availability TEXT NOT NULL,
  experience TEXT NOT NULL DEFAULT '',
  motivation TEXT NOT NULL,
  payment_method payment_method NOT NULL DEFAULT 'FREE',
  payment_status payment_status NOT NULL DEFAULT 'FREE',
  momo_reference_id VARCHAR,
  payer_momo_number VARCHAR,
  amount_due_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  amount_paid_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  status VARCHAR NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','REVIEWING','APPROVED','DECLINED')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, email)
);

ALTER TABLE volunteer_applications
  ADD COLUMN IF NOT EXISTS payment_method payment_method NOT NULL DEFAULT 'FREE',
  ADD COLUMN IF NOT EXISTS payment_status payment_status NOT NULL DEFAULT 'FREE',
  ADD COLUMN IF NOT EXISTS momo_reference_id VARCHAR,
  ADD COLUMN IF NOT EXISTS payer_momo_number VARCHAR,
  ADD COLUMN IF NOT EXISTS amount_due_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS amount_paid_ghs NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS custom_answers JSONB NOT NULL DEFAULT '{}';

ALTER TABLE volunteer_applications DROP CONSTRAINT IF EXISTS volunteer_applications_status_check;
UPDATE volunteer_applications SET status='APPROVED' WHERE status='ACCEPTED';
ALTER TABLE volunteer_applications ADD CONSTRAINT volunteer_applications_status_check
  CHECK (status IN ('NEW','REVIEWING','APPROVED','DECLINED'));

CREATE TABLE IF NOT EXISTS form_definitions (
  form_key VARCHAR PRIMARY KEY CHECK (form_key IN ('registration','masterclass','partner','volunteer')),
  fields JSONB NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE form_definitions DROP CONSTRAINT IF EXISTS form_definitions_form_key_check;
ALTER TABLE form_definitions ADD CONSTRAINT form_definitions_form_key_check
  CHECK (form_key IN ('registration','masterclass','partner','volunteer'));

INSERT INTO form_definitions (form_key,fields) VALUES
('registration','[
  {"id":"institution","label":"Institution or role","type":"dropdown","required":true,"options":["University of Ghana","KNUST","Pentecost University","Ada College of Education","Akatsi College of Education","Young Professional","Corporate / Organisation"],"system":true,"visible":true},
  {"id":"level_or_role","label":"Level or role","type":"short_text","required":false,"options":[],"system":true,"visible":true}
]'),
('partner','[]'),
('masterclass','[]'),
('volunteer','[]')
ON CONFLICT (form_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS speakers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,
  role VARCHAR,
  organization VARCHAR,
  bio TEXT,
  photo_url TEXT
);

CREATE TABLE IF NOT EXISTS testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote TEXT NOT NULL,
  person_name VARCHAR NOT NULL,
  person_role VARCHAR,
  photo_url TEXT,
  published BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS sponsors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,
  logo_url TEXT NOT NULL,
  website_url TEXT,
  tier VARCHAR,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS itinerary_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date_label VARCHAR NOT NULL,
  title VARCHAR NOT NULL,
  venue VARCHAR,
  time_label VARCHAR,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS impact_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  value VARCHAR NOT NULL,
  label VARCHAR NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR,
  image_url TEXT NOT NULL,
  caption TEXT,
  category VARCHAR,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR UNIQUE NOT NULL,
  discount_type VARCHAR NOT NULL DEFAULT 'PERCENTAGE' CHECK (discount_type IN ('PERCENTAGE','AMOUNT')),
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  valid_until TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE promo_codes
  ADD COLUMN IF NOT EXISTS discount_type VARCHAR NOT NULL DEFAULT 'PERCENTAGE';

ALTER TABLE promo_codes DROP CONSTRAINT IF EXISTS promo_codes_discount_type_check;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_discount_type_check
  CHECK (discount_type IN ('PERCENTAGE','AMOUNT'));

CREATE TABLE IF NOT EXISTS waiting_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  full_name VARCHAR NOT NULL,
  email VARCHAR NOT NULL,
  phone VARCHAR NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS program_agenda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  time_label VARCHAR,
  title VARCHAR NOT NULL,
  description TEXT,
  speaker_name VARCHAR,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE program_agenda
  ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS admin_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR UNIQUE NOT NULL,
  role VARCHAR NOT NULL CHECK (role IN ('SUPER_ADMIN','PROGRAM_ADMIN','USHER','FINANCE')),
  password_hash TEXT,
  invitation_token_hash TEXT,
  invitation_expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE admin_roles
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS invitation_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS invitation_expires_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor VARCHAR,
  action VARCHAR NOT NULL,
  entity_type VARCHAR,
  entity_id VARCHAR,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  reason TEXT,
  status VARCHAR NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','APPROVED','REJECTED','COMPLETED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient VARCHAR NOT NULL,
  subject VARCHAR NOT NULL,
  body TEXT,
  status VARCHAR NOT NULL DEFAULT 'QUEUED',
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE email_logs
  ADD COLUMN IF NOT EXISTS error TEXT;

CREATE TABLE IF NOT EXISTS sms_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID REFERENCES registrations(id) ON DELETE SET NULL,
  program_id UUID REFERENCES programs(id) ON DELETE SET NULL,
  purpose VARCHAR NOT NULL,
  recipient VARCHAR NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR NOT NULL CHECK (status IN ('SENT','SKIPPED','FAILED')),
  provider_response TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  notification_type VARCHAR NOT NULL CHECK (notification_type IN ('event_reminder','post_event_followup')),
  status VARCHAR NOT NULL CHECK (status IN ('PROCESSING','SENT','SKIPPED','FAILED')),
  error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registration_id, notification_type)
);

CREATE TABLE IF NOT EXISTS site_metadata (
  id INTEGER PRIMARY KEY DEFAULT 1,
  title VARCHAR NOT NULL DEFAULT 'LEC Group',
  description TEXT NOT NULL DEFAULT 'Inspiring greatness across Africa.',
  og_image TEXT,
  privacy_policy TEXT,
  terms TEXT,
  cookie_consent BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO site_metadata (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
UPDATE site_metadata SET title='LEC Group' WHERE id=1 AND title='Success Africa Summit';

CREATE TABLE IF NOT EXISTS platform_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  momo_api_enabled BOOLEAN NOT NULL DEFAULT true,
  fallback_enabled BOOLEAN NOT NULL DEFAULT true,
  fallback_network VARCHAR NOT NULL DEFAULT 'MTN Mobile Money',
  fallback_number VARCHAR NOT NULL DEFAULT '024 504 0255',
  fallback_account_name VARCHAR NOT NULL DEFAULT 'Success Africa / LEC Group',
  fallback_instructions TEXT,
  admin_password_hash TEXT,
  page_settings JSONB NOT NULL DEFAULT '{
    "home_kicker":"20+ years of empowerment across Africa",
    "home_title":"Inspiring Greatness",
    "home_description":"Practical lessons, career insight and transformative mentorship from people with success stories.",
    "programs_kicker":"Across Ghana",
    "programs_title":"Programs",
    "programs_description":"Explore upcoming programs and experiences designed to inspire purpose, leadership and action.",
    "masterclasses_kicker":"Practical training",
    "masterclasses_title":"LEC Masterclasses",
    "masterclasses_description":"Build practical leadership, career and financial skills through expert-led hands-on learning.",
    "partner_kicker":"Sponsorship and partnerships",
    "partner_title":"Partner With Us",
    "partner_description":"Support a movement that inspires African youth, strengthens campuses and creates lasting impact.",
    "partner_heading":"Create impact with your organization.",
    "partner_intro":"Sponsor a summit, co-host a masterclass, or bring Success Africa to your university campus.",
    "partner_offerings":["Corporate Summit Sponsorship","Masterclass Co-Hosting","University / Campus Host"]
  }'::jsonb
);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS page_settings JSONB NOT NULL DEFAULT '{
    "home_kicker":"20+ years of empowerment across Africa",
    "home_title":"Inspiring Greatness",
    "home_description":"Practical lessons, career insight and transformative mentorship from people with success stories.",
    "programs_kicker":"Across Ghana",
    "programs_title":"Programs",
    "programs_description":"Explore upcoming programs and experiences designed to inspire purpose, leadership and action.",
    "masterclasses_kicker":"Practical training",
    "masterclasses_title":"LEC Masterclasses",
    "masterclasses_description":"Build practical leadership, career and financial skills through expert-led hands-on learning.",
    "partner_kicker":"Sponsorship and partnerships",
    "partner_title":"Partner With Us",
    "partner_description":"Support a movement that inspires African youth, strengthens campuses and creates lasting impact.",
    "partner_heading":"Create impact with your organization.",
    "partner_intro":"Sponsor a summit, co-host a masterclass, or bring Success Africa to your university campus.",
    "partner_offerings":["Corporate Summit Sponsorship","Masterclass Co-Hosting","University / Campus Host"]
  }'::jsonb;

INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{registration_sms_template}',
  to_jsonb('Your {program} registration is confirmed. Ticket: {ticket_code}.'::text),
  true
)
WHERE page_settings->>'registration_sms_template' = 'Your Success Africa pass is confirmed. Ticket: {ticket_code}. {program}.';

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{registration_email_subject}',
  to_jsonb('Your {program} registration is confirmed'::text),
  true
)
WHERE page_settings->>'registration_email_subject' = 'Your Success Africa registration is confirmed';

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{registration_email_heading}',
  to_jsonb('Registration confirmed for {program}'::text),
  true
)
WHERE page_settings->>'registration_email_heading' = 'Registration confirmed';

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{registration_email_preheader}',
  to_jsonb('Your {program} ticket details are ready.'::text),
  true
)
WHERE page_settings->>'registration_email_preheader' = 'Your Success Africa ticket details are ready.';

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{waitlist_email_subject}',
  to_jsonb('Waitlist confirmation for {program}'::text),
  true
)
WHERE page_settings->>'waitlist_email_subject' = 'Success Africa waitlist confirmation';

UPDATE platform_settings
SET page_settings = jsonb_set(page_settings, '{programs_title}', '"Programs"'::jsonb)
WHERE page_settings->>'programs_title' = 'Campus Summits';

UPDATE platform_settings
SET page_settings = jsonb_set(
  page_settings,
  '{programs_description}',
  '"Explore upcoming programs and experiences designed to inspire purpose, leadership and action."'::jsonb
)
WHERE page_settings->>'programs_description' = 'Join transformative campus experiences designed to inspire purpose, leadership and action.';

UPDATE form_definitions AS definition
SET fields = (
  SELECT COALESCE(jsonb_agg(
    CASE
      WHEN item.field->>'id' IN ('institution','level_or_role')
        THEN item.field || '{"system":true}'::jsonb
      ELSE item.field
    END
    ORDER BY item.ordinality
  ), '[]'::jsonb)
  FROM jsonb_array_elements(definition.fields) WITH ORDINALITY AS item(field, ordinality)
)
WHERE definition.form_key = 'registration';

WITH partner_options AS (
  SELECT COALESCE(
    jsonb_agg(to_jsonb(BTRIM(partner_option.value))),
    '["Corporate Summit Sponsorship","Masterclass Co-Hosting","University / Campus Host"]'::jsonb
  ) AS options
  FROM platform_settings
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE
      WHEN jsonb_typeof(page_settings->'partner_offerings') = 'array'
        THEN page_settings->'partner_offerings'
      ELSE '[]'::jsonb
    END
  ) AS partner_option(value)
  WHERE BTRIM(partner_option.value) <> ''
),
defaults AS (
  SELECT 'registration' AS form_key, jsonb_build_array(
    jsonb_build_object(
      'id','institution','label','Institution or role','type','dropdown','required',true,
      'options',jsonb_build_array('University of Ghana','KNUST','Pentecost University','Ada College of Education','Akatsi College of Education','Young Professional','Corporate / Organisation'),
      'system',true,'visible',true
    ),
    jsonb_build_object(
      'id','level_or_role','label','Level or role','type','short_text','required',false,
      'options','[]'::jsonb,'system',true,'visible',true
    )
  ) AS fields
  UNION ALL
  SELECT 'volunteer', jsonb_build_array(
    jsonb_build_object(
      'id','system_preferred_role','label','Preferred volunteer role','type','single_choice','required',true,
      'options',jsonb_build_array('Guest welcome and check-in','Ushering and attendee support','Program and speaker support','Media and content','Event logistics'),
      'allow_other',true,'system',true,'visible',true
    ),
    jsonb_build_object(
      'id','system_availability','label','Availability','type','paragraph','required',true,
      'options','[]'::jsonb,'system',true,'visible',true
    ),
    jsonb_build_object(
      'id','system_experience','label','Relevant experience','type','paragraph','required',false,
      'options','[]'::jsonb,'system',true,'visible',true
    ),
    jsonb_build_object(
      'id','system_motivation','label','Why would you like to volunteer?','type','paragraph','required',true,
      'options','[]'::jsonb,'system',true,'visible',true
    )
  )
  UNION ALL
  SELECT 'partner', jsonb_build_array(
    jsonb_build_object(
      'id','system_interest_type','label','Partnership interest','type','dropdown','required',true,
      'options',partner_options.options,'system',true,'visible',true
    ),
    jsonb_build_object(
      'id','system_message','label','Tell us how you would like to partner','type','paragraph','required',false,
      'options','[]'::jsonb,'system',true,'visible',true
    )
  )
  FROM partner_options
)
UPDATE form_definitions AS definition
SET fields = COALESCE((
  SELECT jsonb_agg(default_item.field ORDER BY default_item.ordinality)
  FROM jsonb_array_elements(defaults.fields) WITH ORDINALITY AS default_item(field, ordinality)
  WHERE NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(definition.fields) AS existing_item(field)
    WHERE existing_item.field->>'id' = default_item.field->>'id'
  )
), '[]'::jsonb) || definition.fields
FROM defaults
WHERE definition.form_key = defaults.form_key;
