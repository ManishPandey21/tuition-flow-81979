export const razorpayAuthorization = () => `Basic ${btoa(`${Deno.env.get('RAZORPAY_KEY_ID')}:${Deno.env.get('RAZORPAY_KEY_SECRET')}`)}`;

/** Reads one thing from Razorpay, or throws. */
export async function razorpayGet(path: string): Promise<any> {
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, { headers: { Authorization: razorpayAuthorization() } });
  if (!response.ok) {
    await response.text();
    throw new Error(`Razorpay answered ${response.status}`);
  }
  return response.json();
}

/** Razorpay signs with HMAC-SHA256, written as lowercase hex. */
export async function signHmac(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Compares in constant time, so response times reveal nothing about the expected signature. */
export function signaturesMatch(expected: string, given: string): boolean {
  if (expected.length !== given.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return difference === 0;
}
