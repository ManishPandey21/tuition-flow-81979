import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadClassTopics, PROGRESS_RULE } from "@/lib/practice";

/** Which topics a class finds hard, and who needs help with each. */
export const ClassTopics = ({ onTopics }: { onTopics: (student: { id: string; name: string }) => void }) => {
  const [chosen, setChosen] = useState("");
  const { data: classes = [] } = useQuery({
    queryKey: ["progress-classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const classId = chosen || classes[0]?.id;
  const { data, isError } = useQuery({ queryKey: ["class-topics", classId], queryFn: () => loadClassTopics(classId!), enabled: Boolean(classId) });

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-end justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Topics by class</CardTitle>
          <CardDescription>Hardest topics first. {PROGRESS_RULE}</CardDescription>
        </div>
        <div className="w-full space-y-2 sm:w-64">
          <Label>Class</Label>
          <Select value={classId ?? ""} onValueChange={setChosen}>
            <SelectTrigger aria-label="Class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
            <SelectContent>{classes.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">The topics could not be loaded. Reload the page to try again.</p>
          : !classId ? <p className="py-6 text-center text-muted-foreground">There are no classes yet.</p>
          : !data ? <p className="text-sm text-muted-foreground">Loading…</p>
          : !data.topics.length ? <p className="py-6 text-center text-muted-foreground">Nothing to show yet. Topics appear after a marked test or some practice.</p>
          : (
            <ul className="divide-y">
              {data.topics.map(({ subject, topic, average, students }) => {
                const judged = students.filter(({ level }) => level !== "too_little");
                const struggling = judged.filter(({ level }) => level === "needs_work");
                return (
                  <li key={`${subject}/${topic}`} className="space-y-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p><span className="font-semibold">{topic}</span> <span className="text-sm text-muted-foreground">{subject}</span></p>
                      <p className="text-sm">{average === null ? "Too early to say" : <><span className="font-semibold">{Math.round(average)}%</span> class average, {judged.length} of {data.students} students</>}</p>
                    </div>
                    {struggling.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Need work:</span>
                        {struggling.map(({ id, name, percentage }) => (
                          <Button key={id} size="sm" variant="outline" onClick={() => onTopics({ id, name })}>{name}, {Math.round(percentage)}%</Button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </CardContent>
    </Card>
  );
};
