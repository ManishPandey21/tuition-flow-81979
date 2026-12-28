import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const BOARDS = ["CBSE", "ICSE", "IGCSE", "IB"];
export const GRADES = Array.from({ length: 12 }, (_, index) => String(index + 1));

/** Offered next to the saved curriculum, so questions filed under these names stay reachable. */
const COMMON_SUBJECTS = ["Mathematics", "Applied Mathematics", "Science", "English", "Social Studies"];

/** Subject names from the curriculum. A missing board or grade matches every one. */
export const useSubjectNames = (board?: string, grade?: string): string[] => {
  const { data = [] } = useQuery({
    queryKey: ["curriculum-subject-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("curriculum_subjects").select("board, grade, subject_name").eq("is_active", true).order("display_order").order("subject_name");
      if (error) throw error;
      return data;
    },
  });
  const taught = data
    .filter((subject) => (!board || subject.board === board) && (!grade || subject.grade === grade))
    .map((subject) => subject.subject_name);
  return [...new Set([...taught, ...COMMON_SUBJECTS])];
};
