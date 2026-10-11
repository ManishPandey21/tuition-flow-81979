import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { serviceClient, decryptCredential } from '../_shared/messagingSettings.ts';

const secret=z.string().min(40).max(100);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('status')}),
 z.object({action:z.literal('request'),phone:z.string().regex(/^\+91\d{10}$/),clientSecret:secret}),
 z.object({action:z.literal('verify'),challengeId:z.string().uuid(),clientSecret:secret,code:z.string().regex(/^\d{4,10}$/)}),
 z.object({action:z.literal('complete'),challengeId:z.string().uuid(),clientSecret:secret,userId:z.string().uuid(),role:z.enum(['student','parent'])}),
]);
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(req.method!=='POST') return reply({error:'Method not allowed'},405);
 try {
  const body=schema.parse(await req.json());const admin=serviceClient();
  const {data:settings,error:settingsError}=await admin.from('phone_login_settings').select('*').eq('id',true).maybeSingle();
  if(settingsError) throw settingsError;
  const enabled=Boolean(settings?.enabled&&settings.account_sid&&settings.verify_service_sid&&settings.encrypted_auth_token);
  if(body.action==='status') return reply({enabled});
  if(!enabled||!settings) return reply({error:'Phone sign-in is not active. Please use email sign-in or contact the centre.'},503);
  const ip=(req.headers.get('x-forwarded-for')||req.headers.get('cf-connecting-ip')||'unknown').split(',')[0].trim();
  const ipHash=await hash(ip);const binding=await hash(body.clientSecret);
  const accounts=async(phone:string)=>{const {data,error}=await admin.rpc('phone_login_accounts',{p_phone:phone});if(error) throw error;return data||[];};
  const twilio=async(path:string,form:URLSearchParams)=>{
   const token=await decryptCredential(settings.encrypted_auth_token);
   const response=await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(settings.verify_service_sid)}/${path}`,{method:'POST',headers:{Authorization:`Basic ${btoa(`${settings.account_sid}:${token}`)}`,'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(20000)});
   if(!response.ok) {const detail=await response.text();console.error('Twilio failure',response.status,detail);throw new Error(`SMS provider request failed [${response.status}]`);}
   return response.json();
  };
  if(body.action==='request') {
   if(!(await accounts(body.phone)).length) return reply({error:'Phone sign-in is unavailable for this number. Contact the centre.'},400);
   // Twilio Verify also enforces its native per-number limits; no bespoke rate-limit service is introduced.
   const result=await twilio('Verifications',new URLSearchParams({To:body.phone,Channel:'sms'}));
   if(result.status!=='pending') return reply({error:'Unable to send a verification code'},400);
   const {data,error}=await admin.from('phone_login_challenges').insert({phone:body.phone,purpose:'login',ip_hash:ipHash,client_secret_hash:binding,expires_at:new Date(Date.now()+5*60000).toISOString()}).select('id').single();if(error) throw error;
   return reply({challengeId:data.id});
  }
  const {data:challenge,error}=await admin.from('phone_login_challenges').select('*').eq('id',body.challengeId).maybeSingle();if(error) throw error;
  if(!challenge||challenge.client_secret_hash!==binding||challenge.consumed||new Date(challenge.expires_at).getTime()<=Date.now()||challenge.attempts>=5) return reply({error:'Verification expired. Request a new code.'},400);
  if(body.action==='verify') {
   if(challenge.verified) return reply({accounts:await accounts(challenge.phone)});
   const {data:claimed,error:claimError}=await admin.rpc('claim_phone_challenge',{p_id:challenge.id,p_consume:false});if(claimError) throw claimError;
   if(!claimed?.length) return reply({error:'Verification expired. Request a new code.'},400);
   const result=await twilio('VerificationCheck',new URLSearchParams({To:challenge.phone,Code:body.code}));
   if(result.status!=='approved') return reply({error:'Incorrect or expired verification code'},400);
   const {error:verifyError}=await admin.from('phone_login_challenges').update({verified:true}).eq('id',challenge.id).eq('consumed',false);if(verifyError) throw verifyError;
   return reply({accounts:await accounts(challenge.phone)});
  }
  if(!challenge.verified) return reply({error:'Verify your phone first'},403);
  const linked=await accounts(challenge.phone);
  if(!linked.some((a:{user_id:string;role:string})=>a.user_id===body.userId&&a.role===body.role)) return reply({error:'Account is not linked to the verified phone'},403);
  const {data:claimed,error:claimError}=await admin.rpc('claim_phone_challenge',{p_id:challenge.id,p_consume:true});if(claimError) throw claimError;
  if(!claimed?.length) return reply({error:'Verification already used or expired'},400);
  const {data:{user},error:userError}=await admin.auth.admin.getUserById(body.userId);if(userError||!user?.email) return reply({error:'Account unavailable'},400);
  const {data:link,error:linkError}=await admin.auth.admin.generateLink({type:'magiclink',email:user.email});if(linkError) throw linkError;
  const auth=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_ANON_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:login,error:loginError}=await auth.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'magiclink'});if(loginError||!login.session) return reply({error:'Unable to complete sign-in'},400);
  await admin.from('audit_logs').insert({action:'phone_login_success',performed_by:body.userId,entity_type:'authentication',details:`Verified phone sign-in as ${body.role}`});
  return reply({access_token:login.session.access_token,refresh_token:login.session.refresh_token,role:body.role});
 } catch(error) {return reply({error:error instanceof z.ZodError?'Invalid verification request':error instanceof Error?error.message:'Unable to verify phone'},400);}
});