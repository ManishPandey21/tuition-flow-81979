import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";

// Contracts from 0017_family_access_and_working_links.sql. This does not
// install the migration: missing functions still return normal server errors.
type FamilyAccessDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Database["public"]["Functions"] & {
      conversation_people: {
        Args: { p_conversation: string };
        Returns: { user_id: string; full_name: string }[];
      };
      messaging_contacts: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          role: Database["public"]["Enums"]["app_role"];
          detail: string | null;
        }[];
      };
      get_test_questions: {
        Args: { p_test: string };
        Returns: {
          id: string;
          question_text: string;
          question_type: Database["public"]["Enums"]["question_type"];
          options: Json;
          marks: number;
          image_url: string | null;
        }[];
      };
    };
  };
};

// Reuse the existing authenticated client; never create a second session.
export const familyAccessClient = supabase as SupabaseClient<FamilyAccessDatabase>;