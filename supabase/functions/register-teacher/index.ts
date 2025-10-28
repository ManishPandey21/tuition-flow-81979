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

    const { email, fullName, teacherId } = await req.json();

    // Create teacher auth account
    const { data: teacherUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email,
      password: 'password@123',
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: 'teacher'
      }
    });

    if (authError) throw authError;

    // Create profile for teacher
    await supabaseAdmin.from('profiles').insert({
      id: teacherUser.user.id,
      full_name: fullName
    });

    // Insert teacher role
    await supabaseAdmin.from('user_roles').insert({
      user_id: teacherUser.user.id,
      role: 'teacher'
    });

    // Update teacher record with user_id
    await supabaseAdmin
      .from('teachers')
      .update({ user_id: teacherUser.user.id })
      .eq('id', teacherId);

    return new Response(
      JSON.stringify({ 
        success: true, 
        userId: teacherUser.user.id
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
