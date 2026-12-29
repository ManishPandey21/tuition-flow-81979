import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const RECENT = 50;

/** The signed-in person's latest alerts. The database writes them; the browser only marks them as read. */
export const useAlerts = () => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["alerts"],
    queryFn: async () => {
      const [list, unread] = await Promise.all([
        supabase.from("notifications").select("id, type, title, message, link, is_read, created_at").order("created_at", { ascending: false }).order("id").limit(RECENT),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
      ]);
      if (list.error) throw list.error;
      if (unread.error) throw unread.error;
      return { alerts: list.data, unread: unread.count ?? 0 };
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  /** Marks some alerts as read, those that lead to one page, or all of them. */
  const markRead = useMutation({
    mutationFn: async ({ ids, link }: { ids?: string[]; link?: string }) => {
      let update = supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
      if (ids) update = update.in("id", ids);
      if (link) update = update.eq("link", link);
      const { error } = await update;
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  });

  return { alerts: query.data?.alerts ?? [], unread: query.data?.unread ?? 0, isPending: query.isPending, isError: query.isError, refetch: query.refetch, markRead: markRead.mutate };
};

export type Alert = ReturnType<typeof useAlerts>["alerts"][number];
