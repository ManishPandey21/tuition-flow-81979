import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useQueryClient } from '@tanstack/react-query';
import { clearUserData } from '@/lib/auth/clearUserSession';

type Account={user_id:string;role:'student'|'parent';label:string;record_id:string};
export default function PhoneSignIn({onSignedIn}:{onSignedIn:(role:string)=>void}) {
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const [phone,setPhone]=useState('');const [code,setCode]=useState('');
 const [challenge,setChallenge]=useState('');const [accounts,setAccounts]=useState<Account[]>([]);
 const [clientSecret]=useState(()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''));
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const queryClient=useQueryClient();
 useEffect(()=>{supabase.functions.invoke('phone-login',{body:{action:'status'}}).then(({data})=>setEnabled(Boolean(data?.enabled)));},[]);
 async function invoke(body:Record<string,unknown>) {
  const {data,error}=await supabase.functions.invoke('phone-login',{body});
  if(error) {const context='context' in error?error.context:undefined;const details=context instanceof Response?await context.json().catch(()=>null):null;throw new Error(details?.error||error.message);}
  if(data?.error) throw new Error(data.error);return data;
 }
 async function submit(event:React.FormEvent) {
  event.preventDefault();setBusy(true);setError('');
  try {
   if(!challenge) {
    const digits=phone.replace(/\D/g,'');const normalized=digits.length===10?`+91${digits}`:`+${digits}`;
    if(!/^\+91\d{10}$/.test(normalized)) throw new Error('Enter a valid Indian contact number');
    const data=await invoke({action:'request',phone:normalized,clientSecret});setChallenge(data.challengeId);
   } else {const data=await invoke({action:'verify',challengeId:challenge,code,clientSecret});setAccounts(data.accounts);}
  } catch(e) {setError(e instanceof Error?e.message:'Unable to verify phone');}finally{setBusy(false);}
 }
 async function complete(account:Account) {
  setBusy(true);setError('');
  try {
   const data=await invoke({action:'complete',challengeId:challenge,clientSecret,userId:account.user_id,role:account.role});
   await supabase.auth.signOut();queryClient.clear();clearUserData();
   const {error}=await supabase.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});if(error) throw error;
   onSignedIn(data.role);
  } catch(e){setError(e instanceof Error?e.message:'Unable to sign in');}finally{setBusy(false);}
 }
 if(enabled===null) return <p className="text-sm text-muted-foreground py-4">Checking phone sign-in…</p>;
 if(!enabled) return <Alert className="mt-4"><AlertDescription>Phone sign-in is awaiting SMS setup by the centre. Email sign-in is available.</AlertDescription></Alert>;
 return <div className="space-y-4 mt-4">
  {error&&<Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
  {accounts.length? <div className="space-y-2"><Label>Select account</Label>{accounts.map(account=><Button key={account.record_id+account.role} variant="outline" className="w-full h-auto min-h-10 whitespace-normal justify-start text-left" disabled={busy} onClick={()=>complete(account)}>{account.label} · {account.role}</Button>)}</div>:
   <form onSubmit={submit} className="space-y-4">
    <div className="space-y-2"><Label htmlFor="phone-signin">Registered phone number</Label><Input id="phone-signin" type="tel" autoComplete="tel" value={phone} disabled={Boolean(challenge)} onChange={e=>setPhone(e.target.value)} required /></div>
    {challenge&&<div className="space-y-2"><Label htmlFor="phone-code">Verification code</Label><Input id="phone-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required /></div>}
    <Button className="w-full" disabled={busy} type="submit">{busy?'Please wait…':challenge?'Verify code':'Send verification code'}</Button>
   </form>}
  {challenge&&<Button variant="ghost" disabled={busy} onClick={()=>{setChallenge('');setCode('');setAccounts([]);setError('');}}>Use another number</Button>}
 </div>;
}