import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@4.6.6';
import { encryptCredential, decryptCredential } from '../_shared/messagingSettings.ts';
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('read')}),
 z.object({action:z.literal('test')}),
 z.object({action:z.literal('activate'),enabled:z.boolean()}),
  z.object({action:z.literal('save'),enabled:z.literal(false).optional(),accountSid:z.string().trim().regex(/^AC[0-9a-fA-F]{32}$/),serviceSid:z.string().trim().regex(/^VA[0-9a-fA-F]{32}$/),authToken:z.string().trim().min(20).max(200).optional()})
]);
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(req.method!=='POST') return reply({error:'Method not allowed'},405);
 try {
  const jwt=req.headers.get('Authorization')?.replace(/^Bearer /i,'');if(!jwt) return reply({error:'Unauthorized'},401);
  const admin=createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',{auth:{persistSession:false}});
  const {data:{user}}=await admin.auth.getUser(jwt);if(!user) return reply({error:'Unauthorized'},401);
  const {data:allowed}=await admin.rpc('has_role',{_user_id:user.id,_role:'admin'});if(!allowed) return reply({error:'Administrator access required'},403);
  const body=schema.parse(await req.json());
  const {data:settings,error:readError}=await admin.from('phone_login_settings').select('*').eq('id',true).maybeSingle();if(readError) throw readError;
  if(body.action==='read') return reply({enabled:Boolean(settings?.enabled),accountSid:settings?.account_sid??'',serviceSid:settings?.verify_service_sid??'',tokenConfigured:!!settings?.encrypted_auth_token});
  if(body.action==='activate') {
   if(body.enabled) {
    if(!settings?.encrypted_auth_token||!settings.account_sid||!settings.verify_service_sid) return reply({error:'Save your Twilio credentials first'},400);
    const token=await decryptCredential(settings.encrypted_auth_token);
    const response=await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(settings.verify_service_sid)}`,{headers:{Authorization:`Basic ${btoa(`${settings.account_sid}:${token}`)}`},signal:AbortSignal.timeout(15000)});
    if(!response.ok) return reply({error:'Twilio connection must be valid before activation'},400);
   }
   const {error}=await admin.from('phone_login_settings').update({enabled:body.enabled}).eq('id',true);if(error) throw error;
   await admin.from('audit_logs').insert({action:'activate_phone_login',performed_by:user.id,entity_type:'settings',details:body.enabled?'Phone OTP activated':'Phone OTP deactivated'});
   return reply({success:true});
  }
   if(body.action==='test') {
    if(!settings?.encrypted_auth_token || !settings.account_sid || !settings.verify_service_sid) return reply({error:'Save your Twilio credentials first'},400);
    const {data:claimed,error:claimError}=await admin.rpc('claim_messaging_settings_test',{p_kind:'sms'});
    if(claimError) throw claimError;
    if(!claimed) return reply({error:'Wait one minute before checking again'},429);
    const token=await decryptCredential(settings.encrypted_auth_token);
    const response=await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(settings.verify_service_sid)}`,{headers:{Authorization:`Basic ${btoa(`${settings.account_sid}:${token}`)}`},signal:AbortSignal.timeout(15000)});
    if(!response.ok) return reply({error:'Twilio rejected the connection. Check your Account SID, Auth Token and Verify Service SID.'},400);
    await admin.from('audit_logs').insert({action:'test_phone_login_settings',performed_by:user.id,entity_type:'settings',details:'Twilio Verify connection checked; no SMS sent'});
    return reply({success:true});
   }
   if(!body.authToken && !settings?.encrypted_auth_token) return reply({error:'Add the authentication token before saving'},400);
   if(settings?.account_sid && settings.account_sid!==body.accountSid && !body.authToken) return reply({error:'Enter the authentication token for the new Twilio account'},400);
   const encrypted=body.authToken?await encryptCredential(body.authToken):settings?.encrypted_auth_token;
  const {error}=await admin.from('phone_login_settings').upsert({id:true,enabled:false,account_sid:body.accountSid??settings?.account_sid,verify_service_sid:body.serviceSid??settings?.verify_service_sid,encrypted_auth_token:encrypted,updated_at:new Date().toISOString()});if(error) throw error;
  await admin.from('audit_logs').insert({action:'update_phone_login_settings',performed_by:user.id,entity_type:'settings',details:'SMS configuration saved securely; phone sign-in activation deferred'});
  return reply({success:true});
 }catch(e){return reply({error:e instanceof z.ZodError?'Invalid SMS settings':'Unable to update SMS settings'},400);}
});
