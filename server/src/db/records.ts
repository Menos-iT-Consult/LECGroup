import type { QueryResultRow } from 'pg';

export interface ProgramRecord extends QueryResultRow {
  id: string;
  title: string;
  slug: string;
  type: 'SUMMIT' | 'MASTERCLASS' | 'OTHER';
  category: string | null;
  description: string | null;
  venue: string | null;
  city: string | null;
  date_display: string | null;
  start_date: Date | null;
  end_date: Date | null;
  capacity: number;
  is_paid: boolean;
  price_ghs: string;
  pricing_tiers: Array<{ id: string; name: string; price_ghs: string; benefits: string[] }>;
  volunteer_fee_enabled: boolean;
  volunteer_fee_ghs: string;
  registration_enabled: boolean;
  volunteer_enabled: boolean;
  banner_url: string | null;
  status: 'OPEN' | 'CLOSED' | 'DRAFT';
}

export interface RegistrationRecord extends QueryResultRow {
  id: string;
  program_id: string;
  ticket_code: string;
  full_name: string;
  email: string;
  phone: string;
  institution: string | null;
  level_or_role: string | null;
  payment_method: 'FREE' | 'MOMO_API' | 'MOMO_FALLBACK';
  payment_status: 'FREE' | 'PENDING_API' | 'PENDING_VERIFY' | 'PAID' | 'FAILED';
  momo_reference_id: string | null;
  payer_momo_number: string | null;
  amount_paid_ghs: string;
  discount_amount_ghs: string;
  tier_id: string | null;
  tier_name: string | null;
  tier_price_ghs: string | null;
  tier_benefits: string[] | null;
  checked_in: boolean;
  checked_in_at: Date | null;
  created_at: Date;
}

export interface RegistrationProgramRecord extends RegistrationRecord {
  title: string;
  price_ghs: string;
}

export interface PaymentSettingsRecord extends QueryResultRow {
  momo_api_enabled: boolean;
  fallback_enabled: boolean;
  fallback_network: string;
  fallback_number: string;
  fallback_account_name: string;
  fallback_instructions: string | null;
}

export interface AdminPasswordRecord extends QueryResultRow {
  admin_password_hash: string | null;
}

export interface PageSettingsRecord extends QueryResultRow {
  page_settings: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      admin?: string | import('jsonwebtoken').JwtPayload;
    }
  }
}
