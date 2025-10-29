import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const registerStudentSchema = z.object({
  studentEmail: z.string().email().max(255),
  studentFullName: z.string().min(1).max(100),
  studentId: z.string().uuid(),
  parentEmail: z.string().email().max(255),
  parentFullName: z.string().min(1).max(100),
  parentPhone: z.string().regex(/^\+?[1-9]\d{9,14}$/).optional()
});

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Create authenticated client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    // Check authentication
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      console.error('Authentication failed:', authError);
      throw new Error('Unauthorized: You must be logged in');
    }

    // Check admin role
    const { data: isAdmin, error: roleError } = await supabaseClient.rpc('has_role', {
      _user_id: user.id,
      _role: 'admin'
    });

    if (roleError || !isAdmin) {
      console.error('Authorization failed - not admin:', user.id);
      throw new Error('Unauthorized: Admin access required');
    }

    // Parse and validate input
    const rawBody = await req.json();
    const validatedData = registerStudentSchema.parse(rawBody);
    const { studentEmail, studentFullName, studentId, parentEmail, parentFullName, parentPhone } = validatedData;

    console.log('Admin', user.id, 'registering student:', studentId);

    // Use admin client for user creation
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Generate secure random password
    const password = crypto.randomUUID();

    // Create student auth account
    const { data: studentUser, error: studentAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: studentEmail,
      password: password,
      email_confirm: true,
      user_metadata: {
        full_name: studentFullName,
        role: 'student'
      }
    });

    if (studentAuthError) throw studentAuthError;

    // Create parent auth account
    const { data: parentUser, error: parentAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: parentEmail,
      password: password,
      email_confirm: true,
      user_metadata: {
        full_name: parentFullName,
        role: 'parent'
      }
    });

    if (parentAuthError) throw parentAuthError;

    // Create profile for student
    await supabaseAdmin.from('profiles').insert({
      id: studentUser.user.id,
      full_name: studentFullName
    });

    // Create profile for parent
    await supabaseAdmin.from('profiles').insert({
      id: parentUser.user.id,
      full_name: parentFullName
    });

    // Insert student role
    await supabaseAdmin.from('user_roles').insert({
      user_id: studentUser.user.id,
      role: 'student'
    });

    // Insert parent role
    await supabaseAdmin.from('user_roles').insert({
      user_id: parentUser.user.id,
      role: 'parent'
    });

    // Update student record with user_id
    await supabaseAdmin
      .from('students')
      .update({ user_id: studentUser.user.id })
      .eq('id', studentId);

    // Update or create parent record
    await supabaseAdmin
      .from('parents')
      .upsert({
        student_id: studentId,
        user_id: parentUser.user.id,
        full_name: parentFullName,
        email: parentEmail,
        phone: parentPhone
      });

    console.log('Successfully registered student and parent');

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
    console.error('Error in register-student:', error);
    const errorMessage = error instanceof z.ZodError 
      ? `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      : error instanceof Error ? error.message : 'An unknown error occurred';
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: error instanceof Error && error.message.includes('Unauthorized') ? 403 : 400 
      }
    );
  }
});
