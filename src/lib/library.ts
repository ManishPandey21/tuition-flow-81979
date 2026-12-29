import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { allRows } from "@/lib/allRows";

const FIELDS = "id, title, description, subject, topic_id, class_id, board, grade, assignment_id, url, file_path, file_name, created_at, curriculum_topics(topic_name), classes(name), assignments(title)";

const loadMaterials = () => allRows((from, to) =>
  supabase.from("library_items").select(FIELDS).order("created_at", { ascending: false }).order("id").range(from, to));

/** Study materials the signed-in person may see, newest first. The access rules choose them. */
export const useMaterials = () => useQuery({ queryKey: ["library"], queryFn: loadMaterials });
export type Material = Awaited<ReturnType<typeof loadMaterials>>[number];

/** The classes the signed-in person teaches or attends; every class for an administrator. */
export const useMyClasses = () => useQuery({
  queryKey: ["my-classes"],
  queryFn: async () => {
    const { data, error } = await supabase.from("classes").select("id, name, grade").order("name");
    if (error) throw error;
    return data;
  },
});

export const audienceText = ({ classes, board, grade }: Pick<Material, "classes" | "board" | "grade">) =>
  classes?.name ?? ([board, grade && `Grade ${grade}`].filter(Boolean).join(", ") || "Everyone");
