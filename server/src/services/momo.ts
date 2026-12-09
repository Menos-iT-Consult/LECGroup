import crypto from 'node:crypto';

interface MomoTokenResponse {
  access_token: string;
}

interface MomoPaymentStatus {
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | string;
}

interface RequestToPayInput {
  phone: string;
  amount: number | string;
  externalId: string;
  payerMessage?: string;
  payeeNote?: string;
}

const baseUrl = (): string => process.env.MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function getToken(subscriptionKey: string): Promise<MomoTokenResponse> {
  const auth = Buffer.from(`${requiredEnv('MOMO_API_USER')}:${requiredEnv('MOMO_API_KEY')}`).toString('base64');
  const response = await fetch(`${baseUrl()}/collection/token/`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Ocp-Apim-Subscription-Key': subscriptionKey }
  });
  if (!response.ok) throw new Error(`MoMo token failed: ${await response.text()}`);
  return await response.json() as MomoTokenResponse;
}

export async function requestToPay({ phone, amount, externalId, payerMessage = 'Success Africa registration', payeeNote = 'Event registration' }: RequestToPayInput): Promise<string> {
  const subscriptionKey = requiredEnv('MOMO_SUBSCRIPTION_KEY');
  const referenceId = crypto.randomUUID();
  const { access_token: token } = await getToken(subscriptionKey);
  const normalized = phone.replace(/\D/g, '').replace(/^233/, '');
  const payerPhone = normalized.startsWith('0') ? `233${normalized.slice(1)}` : `233${normalized}`;
  const response = await fetch(`${baseUrl()}/collection/v1_0/requesttopay`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Reference-Id': referenceId,
      'X-Target-Environment': process.env.MOMO_TARGET_ENV || 'sandbox',
      'Ocp-Apim-Subscription-Key': subscriptionKey,
      'Content-Type': 'application/json',
      'X-Callback-Url': process.env.MOMO_CALLBACK_URL || ''
    },
    body: JSON.stringify({
      amount: Number(amount).toFixed(2),
      currency: 'GHS',
      externalId,
      payer: { partyIdType: 'MSISDN', partyId: payerPhone },
      payerMessage,
      payeeNote
    })
  });
  if (!response.ok) throw new Error(`MoMo RequestToPay failed: ${await response.text()}`);
  return referenceId;
}

export async function getRequestToPayStatus(referenceId: string): Promise<MomoPaymentStatus> {
  const subscriptionKey = requiredEnv('MOMO_SUBSCRIPTION_KEY');
  const { access_token: token } = await getToken(subscriptionKey);
  const response = await fetch(`${baseUrl()}/collection/v1_0/requesttopay/${referenceId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Target-Environment': process.env.MOMO_TARGET_ENV || 'sandbox',
      'Ocp-Apim-Subscription-Key': subscriptionKey
    }
  });
  if (!response.ok) throw new Error(`MoMo status failed: ${await response.text()}`);
  return await response.json() as MomoPaymentStatus;
}
