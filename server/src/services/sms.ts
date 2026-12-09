export async function sendSMS(phone: string, message: string): Promise<string | { skipped: true }> {
  if (!process.env.MNOTIFY_API_KEY) {
    return { skipped: true };
  }
  const normalized = phone.replace(/\D/g, '').replace(/^0/, '233');
  const url = `https://api.mnotify.com/api/sms/quick?key=${encodeURIComponent(process.env.MNOTIFY_API_KEY)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: [normalized],
      sender: process.env.MNOTIFY_SENDER_ID || 'SuccessAfr',
      message,
      is_schedule: false
    })
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`mNotify failed: ${body}`);
  return body;
}
