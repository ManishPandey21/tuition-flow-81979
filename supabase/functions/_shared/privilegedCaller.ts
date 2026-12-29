import { createClient } from 'npm:@supabase/supabase-js@2';

/** Called by the database's own timer, through call_job. */
export const isJob = async (req: Request): Promise<boolean> => {
  const key = req.headers.get('x-job-key');
  if (!key) return false;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc('is_job_key', { p_key: key });
  return !error && data === true;
};

// Internal callers use the service credential, the database's timer its own job key, and people need a saved admin role.
// With an area, a switched-on staff account that has it may call too.
export const isPrivilegedCaller = async (req: Request, area?: 'registrations'): Promise<boolean> => {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey) return false;
  if (await isJob(req)) return true;
  if (!token) return false;
  if (token === serviceKey) return true;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) return false;
  const { data, error: roleError } = await (area
    ? admin.rpc('staff_member_can', { p_user: user.id, p_area: area })
    : admin.rpc('has_role', { _user_id: user.id, _role: 'admin' }));
  return !roleError && data === true;
};
