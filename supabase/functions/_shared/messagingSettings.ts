import { createClient } from 'npm:@supabase/supabase-js@2';

/** Pass the signed-in person when working for them, so the activity log names them. */
export function serviceClient(actingUser?: string) {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false }, global: { headers: actingUser ? { 'x-acting-user': actingUser } : {} },
  });
}

async function encryptionKey() {
  const secret = Deno.env.get('PHONE_SETTINGS_ENCRYPTION_KEY');
  if (!secret) throw new Error('Secure settings unavailable');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptCredential(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), new TextEncoder().encode(value)));
  return btoa(String.fromCharCode(...iv, ...encrypted));
}

export async function decryptCredential(value: string) {
  const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await encryptionKey(), bytes.slice(12));
  return new TextDecoder().decode(decrypted);
}

export async function getEmailConfiguration() {
  const { data, error } = await serviceClient().from('email_delivery_settings').select('sender_email,sender_name,encrypted_api_key').eq('id', true).maybeSingle();
  if (error) throw new Error('Email settings unavailable');
  return {
    apiKey: data?.encrypted_api_key ? await decryptCredential(data.encrypted_api_key) : Deno.env.get('MAILEROO_API_KEY'),
    senderEmail: data?.sender_email || Deno.env.get('MAILEROO_SENDER_EMAIL') || 'admin@locuslearningcentre.com',
    senderName: data?.sender_name || 'Locus Learning Centre',
  };
}