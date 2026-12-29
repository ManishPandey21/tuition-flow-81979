/** The one place that names the AI model and talks to Lovable's AI service. */
export const AI_MODEL = 'google/gemini-3.8-flash';

/** A message that is safe to show to the person who asked. */
export class AiRefused extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

/** Asks for one structured answer. The words sent and received are never written to the logs. */
export const askAi = async (system: string, user: string, answer: Record<string, unknown>): Promise<unknown> => {
  const key = Deno.env.get('LOVABLE_API_KEY');
  if (!key) throw new AiRefused('The AI service is not set up for this site yet.', 503);
  let response: Response;
  try {
    response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        tools: [{ type: 'function', function: { name: 'answer', description: 'Give the finished draft', parameters: answer } }],
        tool_choice: { type: 'function', function: { name: 'answer' } },
      }),
    });
  } catch {
    throw new AiRefused('The AI service did not answer. Please try again.', 504);
  }
  if (!response.ok) {
    await response.body?.cancel();
    console.error('AI service refused a draft:', response.status);
    if (response.status === 429) throw new AiRefused('The AI service is busy. Please try again in a minute.', 429);
    if (response.status === 402) throw new AiRefused('The AI credits have run out. An administrator can add more in Lovable.', 402);
    throw new AiRefused('The AI service could not write a draft. Please try again.');
  }
  try {
    return JSON.parse((await response.json()).choices[0].message.tool_calls[0].function.arguments);
  } catch {
    throw new AiRefused('The AI service sent an answer that could not be read. Please try again.');
  }
};
