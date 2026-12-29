import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const FIELDS = "id, class_id, title, body, file_path, file_name, answered_at, created_at, classes(name)";

/** Names the reader may know. The database leaves out classmates' names. */
const loadPeople = async (ids: string[]) => {
  if (!ids.length) return new Map<string, { person: string | null; mine: boolean }>();
  const { data, error } = await supabase.rpc("doubt_people", { p_doubts: ids });
  if (error) throw error;
  return new Map(data.map(({ item, person, mine }) => [item, { person: person as string | null, mine }]));
};
export type People = Awaited<ReturnType<typeof loadPeople>>;

export const nameOf = (people: People, id: string) => {
  const entry = people.get(id);
  return entry?.mine ? "You" : entry?.person ?? "A classmate";
};

export type DoubtFilter = { state: "waiting" | "answered" | "all"; classId?: string; search: string; limit: number };

/** Doubts in the signed-in person's classes. Teachers find the longest wait first; otherwise the newest is first. */
export const useDoubts = ({ state, classId, search, limit }: DoubtFilter) => useQuery({
  queryKey: ["doubts", "list", state, classId, search, limit],
  queryFn: async () => {
    let query = supabase.from("doubts").select(FIELDS, { count: "exact" });
    if (state === "waiting") query = query.is("answered_at", null);
    if (state === "answered") query = query.not("answered_at", "is", null);
    if (classId) query = query.eq("class_id", classId);
    // Commas, brackets, quotes and wildcards have a meaning of their own in this filter.
    for (const word of search.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean)) query = query.or(`title.ilike.%${word}%,body.ilike.%${word}%`);
    const { data, error, count } = await query.order("created_at", { ascending: state === "waiting" }).order("id").limit(limit);
    if (error) throw error;
    return { doubts: data, total: count ?? 0, people: await loadPeople(data.map(({ id }) => id)) };
  },
  placeholderData: (previous) => previous,
  refetchInterval: 60_000,
});

export const useDoubt = (id: string) => useQuery({
  queryKey: ["doubts", "one", id],
  queryFn: async () => {
    const [doubt, replies, people] = await Promise.all([
      supabase.from("doubts").select(FIELDS).eq("id", id).maybeSingle(),
      supabase.from("doubt_replies").select("id, from_staff, body, file_path, file_name, created_at").eq("doubt_id", id).order("created_at").order("id"),
      loadPeople([id]),
    ]);
    if (doubt.error) throw doubt.error;
    if (replies.error) throw replies.error;
    return { doubt: doubt.data, replies: replies.data, people };
  },
  refetchInterval: 60_000,
});
