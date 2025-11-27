import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    const type = url.searchParams.get("type"); // "student" or "parent"
    const id = url.searchParams.get("id"); // registration id

    if (!token || !type || !id) {
      throw new Error("Missing required parameters");
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Find the registration with the token
    const { data: registration, error: findError } = await supabase
      .from("student_registrations")
      .select("*")
      .eq("id", id)
      .single();

    if (findError || !registration) {
      return new Response(
        `<!DOCTYPE html>
        <html>
          <head><title>Verification Failed</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1 style="color: #dc3545;">Verification Failed</h1>
            <p>Invalid or expired verification link.</p>
          </body>
        </html>`,
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "text/html" },
        }
      );
    }

    // Verify token matches
    const tokenField = type === "student" ? "student_verification_token" : "parent_verification_token";
    const verifiedField = type === "student" ? "student_email_verified" : "parent_email_verified";
    
    if (registration[tokenField] !== token) {
      return new Response(
        `<!DOCTYPE html>
        <html>
          <head><title>Verification Failed</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1 style="color: #dc3545;">Verification Failed</h1>
            <p>Invalid verification token.</p>
          </body>
        </html>`,
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "text/html" },
        }
      );
    }

    // Check if already verified
    if (registration[verifiedField]) {
      return new Response(
        `<!DOCTYPE html>
        <html>
          <head><title>Already Verified</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1 style="color: #28a745;">Already Verified</h1>
            <p>This email has already been verified.</p>
            <p>Your registration is ${registration.student_email_verified && registration.parent_email_verified ? 'ready for admin review' : 'awaiting ' + (type === 'student' ? 'parent' : 'student') + ' email verification'}.</p>
          </body>
        </html>`,
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "text/html" },
        }
      );
    }

    // Update verification status
    const { error: updateError } = await supabase
      .from("student_registrations")
      .update({ [verifiedField]: true })
      .eq("id", id);

    if (updateError) {
      throw updateError;
    }

    // Refresh to check both verifications
    const { data: updatedReg } = await supabase
      .from("student_registrations")
      .select("student_email_verified, parent_email_verified")
      .eq("id", id)
      .single();

    const bothVerified = updatedReg?.student_email_verified && updatedReg?.parent_email_verified;

    return new Response(
      `<!DOCTYPE html>
      <html>
        <head>
          <title>Email Verified</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 50px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; margin: 0; display: flex; align-items: center; justify-content: center; }
            .container { background: white; padding: 40px; border-radius: 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); max-width: 500px; }
            h1 { color: #28a745; margin-bottom: 20px; }
            .icon { font-size: 64px; margin-bottom: 20px; }
            p { color: #666; line-height: 1.6; }
            .status { background: #f8f9fa; padding: 15px; border-radius: 5px; margin-top: 20px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="icon">✅</div>
            <h1>Email Verified Successfully!</h1>
            <p>Your ${type === "student" ? "student" : "parent"} email has been verified.</p>
            <div class="status">
              ${bothVerified 
                ? '<p style="color: #28a745; font-weight: bold;">✓ Both emails verified!</p><p>Your registration is now ready for admin review. You will receive an email once approved.</p>' 
                : `<p style="color: #ffc107; font-weight: bold;">⏳ Waiting for ${type === "student" ? "parent" : "student"} email verification</p><p>Please ensure the other email is also verified before admin review.</p>`
              }
            </div>
          </div>
        </body>
      </html>`,
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "text/html" },
      }
    );

  } catch (error) {
    console.error("Error in verify-email:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(
      `<!DOCTYPE html>
      <html>
        <head><title>Verification Error</title></head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h1 style="color: #dc3545;">Verification Error</h1>
          <p>An error occurred during verification. Please try again or contact support.</p>
          <p style="color: #666; font-size: 12px;">${errorMessage}</p>
        </body>
      </html>`,
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "text/html" },
      }
    );
  }
});