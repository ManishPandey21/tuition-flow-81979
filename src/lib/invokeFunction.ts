import { supabase } from "@/integrations/supabase/client";

/** Calls a server function and surfaces its own message instead of "non-2xx status code". */
export const invokeFunction = async (name: string, body: Record<string, unknown> = {}) => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const details = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(details?.error || error.message);
  }
  return data;
};
