import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authentication check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabaseClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userId = claimsData.claims.sub;

    // Role check: only teachers and admins
    const { data: roleData } = await supabaseClient.rpc("has_role", {
      _user_id: userId,
      _role: "teacher",
    });
    const { data: adminData } = await supabaseClient.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });

    if (!roleData && !adminData) {
      return new Response(
        JSON.stringify({ error: "Forbidden: only teachers and admins can generate questions" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { subject, topic, grade, board, difficulty, numQuestions, questionTypes } = await req.json();

    // Input validation
    if (!subject || typeof subject !== "string" || subject.length > 200) {
      return new Response(
        JSON.stringify({ error: "Invalid subject parameter" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!questionTypes || !Array.isArray(questionTypes) || questionTypes.length === 0) {
      return new Response(
        JSON.stringify({ error: "questionTypes must be a non-empty array" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const safeNumQuestions = Math.min(Math.max(Number(numQuestions) || 5, 1), 50);
    
    console.log("Generating questions with params:", { subject, topic, grade, board, difficulty, numQuestions: safeNumQuestions, questionTypes, userId });

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const systemPrompt = `You are an expert educator and test creator. Generate high-quality, curriculum-aligned test questions for ${grade || "students"}.
Focus on creating questions that test understanding, application, and critical thinking.
Ensure questions are clear, unambiguous, and age-appropriate.
For MCQ questions, provide 4 options with only one correct answer.
Include detailed explanations for all answers.`;

    const userPrompt = `Create ${safeNumQuestions} ${difficulty} difficulty ${questionTypes.join(" and ")} questions for:
- Subject: ${subject}
- Topic: ${topic}
- Grade: ${grade}
- Board: ${board}

Requirements:
- Each question must have appropriate marks (1-5 based on complexity)
- MCQ questions need exactly 4 options with one correct answer
- Include detailed explanations for all answers
- Questions should be curriculum-aligned and test conceptual understanding`;

    const body: any = {
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "generate_questions",
            description: "Generate test questions with answers and explanations",
            parameters: {
              type: "object",
              properties: {
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question_text: { type: "string", description: "The question text" },
                      question_type: { type: "string", enum: ["mcq", "short_answer", "long_answer"], description: "Type of question" },
                      marks: { type: "integer", minimum: 1, maximum: 10, description: "Marks for the question" },
                      difficulty_level: { type: "string", enum: ["easy", "medium", "hard"], description: "Difficulty level" },
                      options: {
                        type: "array",
                        description: "Array of 4 options for MCQ questions only",
                        items: {
                          type: "object",
                          properties: {
                            text: { type: "string" },
                            is_correct: { type: "boolean" }
                          },
                          required: ["text", "is_correct"]
                        }
                      },
                      correct_answer: { type: "string", description: "Correct answer for non-MCQ questions" },
                      explanation: { type: "string", description: "Detailed explanation of the answer" }
                    },
                    required: ["question_text", "question_type", "marks", "difficulty_level", "explanation"]
                  }
                }
              },
              required: ["questions"]
            }
          }
        }
      ],
      tool_choice: { type: "function", function: { name: "generate_questions" } }
    };

    console.log("Calling AI Gateway...");
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits in Settings -> Workspace -> Usage." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI Gateway error:", response.status, errorText);
      throw new Error(`AI Gateway error: ${response.status}`);
    }

    const data = await response.json();
    console.log("AI Response received");

    // Extract the tool call response
    const toolCall = data.choices[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      throw new Error("No tool call in response");
    }

    const questions = JSON.parse(toolCall.function.arguments).questions;
    console.log(`Generated ${questions.length} questions`);

    return new Response(
      JSON.stringify({ questions }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in generate-test-questions:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
