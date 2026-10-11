import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
const schema=z.object({action:z.enum(['read','save']),enabled:z.literal(false).optional(),accountSid:z.string().regex(/^AC[0-9a-fA-F]{32}$/).optional(),serviceSid:z.string().regex(/^VA[0-9a-fA-F]{32}$/).optional(),authToken:z.string().trim().min(20).max(200).optional()});
async function encryptToken(token:string) {
 const secret=Deno.env.get('PHONE_SETTINGS_ENCRYPTION_KEY');if(!secret) throw new Error('Secure settings unavailable');
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret));
 const key=await crypto.subtle.importKey('raw',hash,'AES-GCM',false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token)));
 return btoa(String.fromCharCode(...iv,...bytes));
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
 try {
  const jwt=req.headers.get('Authorization')?.replace(/^Bearer /i,'');if(!jwt) return reply({error:'Unauthorized'},401);
  const admin=createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',{auth:{persistSession:false}});
  const {data:{user}}=await admin.auth.getUser(jwt);if(!user) return reply({error:'Unauthorized'},401);
  const {data:allowed}=await admin.rpc('has_role',{_user_id:user.id,_role:'admin'});if(!allowed) return reply({error:'Administrator access required'},403);
  const body=schema.parse(await req.json());
  const {data:settings,error:readError}=await admin.from('phone_login_settings').select('*').eq('id',true).maybeSingle();if(readError) throw readError;
  if(body.action==='read') return reply({enabled:false,accountSid:settings?.account_sid??'',serviceSid:settings?.verify_service_sid??'',tokenConfigured:!!settings?.encrypted_auth_token});
  const encrypted=body.authToken?await encryptToken(body.authToken):settings?.encrypted_auth_token;
  const {error}=await admin.from('phone_login_settings').upsert({id:true,enabled:false,account_sid:body.accountSid??settings?.account_sid,verify_service_sid:body.serviceSid??settings?.verify_service_sid,encrypted_auth_token:encrypted,updated_at:new Date().toISOString()});if(error) throw error;
  await admin.from('audit_logs').insert({action:'update_phone_login_settings',performed_by:user.id,entity_type:'settings',details:'SMS configuration saved securely; phone sign-in activation deferred'});
  return reply({success:true});
 }catch(e){return reply({error:e instanceof z.ZodError?'Invalid SMS settings':'Unable to update SMS settings'},400);}
});
