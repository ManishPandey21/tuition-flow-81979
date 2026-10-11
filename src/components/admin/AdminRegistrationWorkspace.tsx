import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PendingApprovalsPage } from "./pending/PendingApprovalsPage";
import { StudentList } from "./students/StudentList";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RefreshCw } from "lucide-react";

export function AdminRegistrationWorkspace({ adminId }: { adminId: string }) {
  const cache = useQueryClient();
  const counts = useQuery({ queryKey: ["admin-registration-counts"], queryFn: async () => {
    const results = await Promise.all([
      supabase.from("student_registrations").select("id", { count: "exact", head: true }).eq("approval_status", "pending"),
      supabase.from("students").select("id", { count: "exact", head: true }),
      supabase.from("parents").select("id", { count: "exact", head: true }),
    ]);
    for (const result of results) if (result.error) throw result.error;
    return results.map(r => r.count ?? 0);
  } });
  return <section className="space-y-4" aria-label="Registration management">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl font-semibold">Registrations & families</h3><p className="text-sm text-muted-foreground">{counts.data ? `${counts.data[1]} students · ${counts.data[2]} linked parents` : "Loading current status…"}</p></div><Button variant="outline" onClick={() => void cache.invalidateQueries()} disabled={counts.isFetching}><RefreshCw className="h-4 w-4 mr-2" />Refresh status</Button></div>
    {counts.isError && <Alert variant="destructive"><AlertDescription>Unable to load current registration counts.</AlertDescription></Alert>}
    <Tabs defaultValue="pending"><TabsList><TabsTrigger value="pending">Pending approvals ({counts.data?.[0] ?? "…"})</TabsTrigger><TabsTrigger value="students">Students & parents</TabsTrigger></TabsList><TabsContent value="pending"><PendingApprovalsPage adminId={adminId} /></TabsContent><TabsContent value="students"><StudentList /></TabsContent></Tabs>
  </section>;
}