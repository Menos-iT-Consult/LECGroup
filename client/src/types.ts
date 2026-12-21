export type ProgramType = 'SUMMIT' | 'MASTERCLASS' | 'OTHER';
export type ProgramStatus = 'OPEN' | 'CLOSED' | 'DRAFT';
export type PaymentMethod = 'FREE' | 'MOMO_API' | 'MOMO_FALLBACK';
export type PaymentStatus = 'FREE' | 'PENDING_API' | 'PENDING_VERIFY' | 'PAID' | 'FAILED';

export interface ProgramPricingTier {
  id: string;
  name: string;
  price_ghs: number | string;
  benefits: string[];
}

export interface Program {
  id: string;
  title: string;
  slug: string;
  type: ProgramType;
  category: string | null;
  description: string | null;
  venue: string | null;
  city: string | null;
  date_display: string | null;
  capacity: number;
  is_paid: boolean;
  price_ghs: number | string;
  pricing_tiers?: ProgramPricingTier[];
  volunteer_fee_enabled?: boolean;
  volunteer_fee_ghs?: number | string;
  registration_enabled?: boolean;
  volunteer_enabled?: boolean;
  banner_url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status: ProgramStatus;
  remaining_seats?: number;
}

export interface CareerOpportunity {
  id: string;
  opportunity_type: 'JOB' | 'INTERNSHIP';
  title: string;
  department: string | null;
  location: string | null;
  work_arrangement: string | null;
  summary: string | null;
  description: string;
  requirements: string | null;
  application_url: string | null;
  deadline: string | null;
  status: 'OPEN' | 'CLOSED';
  published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PaymentSettings {
  momo_api_enabled?: boolean;
  fallback_enabled?: boolean;
  fallback_network?: string;
  fallback_number?: string;
  fallback_account_name?: string;
  fallback_instructions?: string | null;
}

export interface PageSettings {
  home_kicker?: string;
  home_title?: string;
  home_description?: string;
  programs_kicker?: string;
  programs_title?: string;
  programs_description?: string;
  masterclasses_kicker?: string;
  masterclasses_title?: string;
  masterclasses_description?: string;
  partner_kicker?: string;
  partner_title?: string;
  partner_description?: string;
  partner_heading?: string;
  partner_intro?: string;
  home_cta_heading?: string;
  home_cta_description?: string;
  home_cta_button_text?: string;
  home_cta_button_url?: string;
  programs_cta_heading?: string;
  programs_cta_description?: string;
  programs_cta_button_text?: string;
  programs_cta_button_url?: string;
  program_detail_cta_heading?: string;
  program_detail_cta_description?: string;
  program_detail_cta_button_text?: string;
  program_detail_cta_button_url?: string;
  social_facebook?: string;
  social_instagram?: string;
  social_linkedin?: string;
  social_youtube?: string;
  social_twitter?: string;
  registration_email_subject?: string;
  registration_email_heading?: string;
  registration_email_preheader?: string;
  registration_email_body?: string;
  registration_sms_template?: string;
  waitlist_email_subject?: string;
  waitlist_email_heading?: string;
  waitlist_email_preheader?: string;
  waitlist_email_body?: string;
  event_reminder_sms_template?: string;
  post_event_sms_template?: string;
}

export interface ContentSpeaker {
  id: string;
  name: string;
  role: string | null;
  organization: string | null;
  bio?: string | null;
  photo_url: string | null;
  topic?: string | null;
}

export interface ProgramAgendaItem {
  id: string;
  time_label: string;
  title: string;
  description: string | null;
  speaker_name: string | null;
}

export interface PublicPageContent {
  speakers?: ContentSpeaker[];
  testimonials?: Array<{ id: string; quote: string; person_name: string; person_role: string | null; photo_url: string | null }>;
  itinerary?: Array<{ id: string; date_label: string; title: string; venue: string | null; time_label: string | null }>;
  impactStats?: Array<{ id: string; value: string; label: string }>;
  media?: Array<{ id: string; title: string | null; image_url: string; caption: string | null; category: string | null }>;
  faqs?: Array<{ id: string; question: string; answer: string }>;
  sponsors?: Array<{ id: string; name: string; logo_url: string; website_url: string | null; tier: string | null }>;
}

export type FormQuestionType =
  | 'short_text'
  | 'paragraph'
  | 'email'
  | 'number'
  | 'date'
  | 'single_choice'
  | 'multiple_choice'
  | 'dropdown'
  | 'checkbox';

export interface FormQuestion {
  id: string;
  label: string;
  type: FormQuestionType;
  required: boolean;
  options: string[];
  allow_other?: boolean;
  system?: boolean;
  visible?: boolean;
}

export interface CustomForms {
  registration: FormQuestion[];
  masterclass: FormQuestion[];
  partner: FormQuestion[];
  volunteer: FormQuestion[];
}

export interface Registration {
  id: string;
  program_id: string;
  ticket_code: string;
  full_name: string;
  email: string;
  phone: string;
  institution: string | null;
  level_or_role: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  momo_reference_id: string | null;
  amount_paid_ghs: number | string;
  tier_id?: string | null;
  tier_name?: string | null;
  tier_price_ghs?: number | string | null;
  tier_benefits?: string[] | null;
  checked_in: boolean;
  communications_opt_in?: boolean;
  checked_in_at?: string | null;
  created_at?: string;
  custom_answers?: Record<string, unknown> | null;
  title?: string;
  slug?: string;
  program_type?: ProgramType;
  status?: 'VALID' | 'USED' | 'PENDING_VERIFY' | 'PENDING_API';
}

export interface DashboardStats {
  total: number;
  revenue: number;
  pending: number;
  checked_in: number;
  programs?: Array<{
    title: string;
    type: ProgramType;
    total: number;
    checked_in: number;
    capacity: number;
    paid_revenue: number;
  }>;
  daily?: Array<{ date: string; count: number }>;
}

export interface WaitingListEntry {
  id: string;
  program_id: string;
  title: string;
  full_name: string;
  email: string;
  phone: string;
  created_at: string;
}

export type VolunteerApplicationStatus = 'NEW' | 'REVIEWING' | 'APPROVED' | 'DECLINED';

export interface VolunteerApplication {
  id: string;
  program_id: string;
  program_title: string;
  full_name: string;
  email: string;
  phone: string;
  preferred_role: string;
  availability: string;
  experience: string;
  motivation: string;
  custom_answers?: Record<string, unknown> | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  momo_reference_id?: string | null;
  amount_due_ghs?: number | string;
  amount_paid_ghs?: number | string;
  status: VolunteerApplicationStatus;
  admin_notes: string | null;
  created_at: string;
}

export interface ApiErrorBody {
  error?: string;
  registration?: Registration;
}

export interface PartnerInquiryInput {
  organization_name: string;
  contact_person: string;
  email: string;
  phone: string;
  interest_type: string;
  message?: string;
  custom_answers?: Record<string, unknown>;
}
