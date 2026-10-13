import { createClient } from 'npm:@supabase/supabase-js@2';

// Scheduled/internal callers use the service credential; people need a saved admin role.
export const isPrivilegedCaller = async (req: Request): Promise<boolean> => {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token || !serviceKey) return false;
  if (token === serviceKey) return true;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) return false;
  const { data, error: roleError } = await admin.rpc('has_role', { _user_id: user.id, _role: 'admin' });
  return !roleError && data === true;
};