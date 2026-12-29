import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4.6.6';
import { serviceClient } from '../_shared/messagingSettings.ts';

const phone = z.string().regex(/^\+91\d{10}$/);
const schema = z.object({
  name: z.string().trim().min(1).max(100), board: z.enum(['CBSE','ICSE','IGCSE','IB']),
  grade: z.string().regex(/^\d{1,2}$/), phone,
  subject: z.string().trim().min(1).max(100), monthlyFee: z.number().nonnegative().max(100000),
  parents: z.array(z.object({name:z.string().trim().min(1).max(100),phone,relationship:z.string().max(30).optional()})).min(1).max(2),
});
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'');
const digits = (s: string) => s.replace(/\D/g,'').slice(-10);
const check = (error: unknown) => { if(error) throw error; };

Deno.serve(async req => {
  if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
  const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(req.method!=='POST') return reply({error:'Method not allowed'},405);
  try {
    const gate=serviceClient();
    const jwt=req.headers.get('Authorization')?.replace(/^Bearer /i,'');
    if(!jwt) return reply({error:'Unauthorized'},401);
    const {data:{user},error:authError}=await gate.auth.getUser(jwt);
    if(authError||!user) return reply({error:'Unauthorized'},401);
    const {data:allowed,error:roleError}=await gate.rpc('has_role',{_user_id:user.id,_role:'admin'});
    if(roleError||!allowed) return reply({error:'Administrator access required'},403);
    const admin=serviceClient(user.id);
    const row=schema.parse(await req.json());
    const studentEmail=`${normalize(row.name)}_${normalize(row.board)}@locuslearningcentre.com`;
    const {data:students,error:listError}=await admin.from('students').select('id,full_name,email,phone,user_id');check(listError);
    const exact=students?.find(s=>s.email.toLowerCase()===studentEmail);
    const candidates=students?.filter(s=>s.email.toLowerCase()!==studentEmail && (digits(s.phone||'')===digits(row.phone) || normalize(s.full_name).split('_')[0]===normalize(row.name).split('_')[0]));
    if(candidates?.length) return reply({status:'conflict',message:'An existing student may match this entry. No changes made.',candidates:candidates.map(s=>({id:s.id,name:s.full_name,email:s.email}))},409);
    if(exact) return reply({status:'existing',studentId:exact.id,message:'Existing imported account preserved; password not reset.'});
    // Check every generated identifier before making any account or record changes.
    const identifiers=[studentEmail,...row.parents.map(p=>`${normalize(row.name)}_${normalize(p.name)}@locuslearningcentre.com`)];
    if(new Set(identifiers).size!==identifiers.length) return reply({error:'Generated account identifiers collide'},409);
    const existingAuth=[];
    for(let page=1;;page++) {
      const {data,error}=await admin.auth.admin.listUsers({page,perPage:1000});check(error);
      existingAuth.push(...data.users);
      if(data.users.length<1000) break;
    }
    if(existingAuth.some(u=>identifiers.includes((u.email||'').toLowerCase()))) return reply({error:'A generated email already belongs to an account; manual review required'},409);
    const createdUsers:string[]=[];
    let studentId:string|undefined;
    const credentials:{role:string;name:string;email:string;phone:string;password:string}[]=[];
    try {
      async function createAccount(name:string,email:string,contact:string,role:'student'|'parent') {
        const bytes=crypto.getRandomValues(new Uint8Array(24));
        const password=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')+'Aa9!';
        const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:name,role,approval_status:'approved'},app_metadata:{generated_login:true}});
        check(error);if(!data.user) throw new Error('Account creation failed');
        createdUsers.push(data.user.id);
        const {error:profileError}=await admin.from('profiles').upsert({id:data.user.id,full_name:name});check(profileError);
        const {data:roles,error:rolesError}=await admin.from('user_roles').select('id').eq('user_id',data.user.id).eq('role',role);check(rolesError);
        if(!roles?.length) {const {error}=await admin.from('user_roles').insert({user_id:data.user.id,role});check(error);}
        credentials.push({role,name,email,phone:contact,password});return data.user.id;
      }
      const studentUser=await createAccount(row.name,studentEmail,row.phone,'student');
      const {data:student,error}=await admin.from('students').insert({full_name:row.name,email:studentEmail,login_email:studentEmail,notification_email:null,phone:row.phone,grade:row.grade,board:row.board,monthly_fee:row.monthlyFee,enrollment_status:'active',user_id:studentUser}).select('id').single();check(error);
      studentId=student.id;
      const {error:subjectError}=await admin.from('student_subjects').insert({student_id:studentId,subject_name:row.subject});check(subjectError);
      for(let i=0;i<row.parents.length;i++) {
        const p=row.parents[i];const parentEmail=identifiers[i+1];
        const parentUser=await createAccount(p.name,parentEmail,p.phone,'parent');
        const {error}=await admin.from('parents').insert({student_id:studentId,user_id:parentUser,full_name:p.name,email:parentEmail,login_email:parentEmail,notification_email:null,phone:p.phone,relationship:p.relationship||null});check(error);
      }
      const {error:auditError}=await admin.from('audit_logs').insert({action:'import_student_family',performed_by:user.id,entity_type:'student',entity_id:studentId,details:`Created student and ${row.parents.length} linked parent accounts; credentials delivered privately to administrator`});check(auditError);
      return reply({status:'created',studentId,credentials});
    } catch(error) {
      // Roll back records before deleting newly created identities; never modify pre-existing accounts.
      if(studentId) {
        await admin.from('parents').delete().eq('student_id',studentId);
        await admin.from('student_subjects').delete().eq('student_id',studentId);
        await admin.from('students').delete().eq('id',studentId);
      }
      for(const id of createdUsers) await admin.auth.admin.deleteUser(id);
      throw error;
    }
  } catch(error) {
    return reply({error:error instanceof z.ZodError?'Invalid family data':error instanceof Error?error.message:'Import failed'},400);
  }
});