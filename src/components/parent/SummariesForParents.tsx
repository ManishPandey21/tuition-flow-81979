import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { periodText } from "@/lib/parentSummaries";

/** Progress summaries that teachers have sent about the parent's children. The access rules choose whose. */
export const SummariesForParents = () => {
  const { data: summaries = [], isError } = useQuery({
    queryKey: ["my-parent-summaries"],
    queryFn: async () => {
      const { data, error } = await supabase.from("parent_summaries").select("id, date_from, date_to, body, students(full_name)").order("sent_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data;
    },
  });
  if (isError) return <p role="alert" className="text-sm text-destructive">The progress summaries could not be loaded. Reload the page to try again.</p>;
  if (!summaries.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Progress summaries</CardTitle>
        <CardDescription>Short notes from the teachers between report cards</CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {summaries.map((summary) => (
          <article key={summary.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
            <h3 className="font-semibold">{summary.students?.full_name}, {periodText(summary)}</h3>
            <p className="max-w-prose whitespace-pre-line text-sm">{summary.body}</p>
          </article>
        ))}
      </CardContent>
    </Card>
  );
};
