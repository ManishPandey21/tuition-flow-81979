import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { studentEmail, studentFullName, parentEmail, parentFullName, studentId, parentStudentId } = await req.json();

    // Create student auth account
    const { data: studentUser, error: studentAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: studentEmail,
      password: 'password@123',
      email_confirm: true,
      user_metadata: {
        full_name: studentFullName,
        role: 'student'
      }
    });

    if (studentAuthError) throw studentAuthError;

    // Create profile for student
    await supabaseAdmin.from('profiles').insert({
      id: studentUser.user.id,
      full_name: studentFullName
    });

    // Insert student role
    await supabaseAdmin.from('user_roles').insert({
      user_id: studentUser.user.id,
      role: 'student'
    });

    // Update student record with user_id
    await supabaseAdmin
      .from('students')
      .update({ user_id: studentUser.user.id })
      .eq('id', studentId);

    // Create parent auth account
    const { data: parentUser, error: parentAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: parentEmail,
      password: 'password@123',
      email_confirm: true,
      user_metadata: {
        full_name: parentFullName,
        role: 'parent'
      }
    });

    if (parentAuthError) throw parentAuthError;

    // Create profile for parent
    await supabaseAdmin.from('profiles').insert({
      id: parentUser.user.id,
      full_name: parentFullName
    });

    // Insert parent role
    await supabaseAdmin.from('user_roles').insert({
      user_id: parentUser.user.id,
      role: 'parent'
    });

    // Update parent record with user_id (if parent record has user_id column)
    // Note: Based on schema, parents table doesn't have user_id, but we'll keep this for future
    
    return new Response(
      JSON.stringify({ 
        success: true, 
        studentUserId: studentUser.user.id,
        parentUserId: parentUser.user.id
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400 
      }
    );
  }
});
