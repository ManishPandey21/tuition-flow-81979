import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Library, Pencil, Plus, Trash2, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { MaterialDialog } from "@/components/library/MaterialDialog";
import { MaterialRow } from "@/components/library/MaterialRow";
import { usePortalRole } from "@/components/RequireRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { audienceText, useMaterials, useMyClasses, type Material } from "@/lib/library";
import { removeStudyFiles } from "@/lib/studyFiles";

const ALL = "all";
const byName = ([a]: [string, unknown], [b]: [string, unknown]) => a.localeCompare(b);
const group = (materials: Material[], name: (material: Material) => string) => {
  const groups = new Map<string, Material[]>();
  for (const material of materials) groups.set(name(material), [...(groups.get(name(material)) ?? []), material]);
  return [...groups].sort(byName);
};

/** Notes, files and links by subject and topic. Teachers add them for their classes, administrators for anyone. */
const StudyLibrary = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // ?subject= and ?topic= open the library at one place, for links from homework and progress pages.
  const [params, setParams] = useSearchParams();
  const subject = params.get("subject") ?? ALL;
  const topic = params.get("topic");
  const classId = params.get("class") ?? ALL;
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Material | "new">();
  const [removing, setRemoving] = useState<Material>();
  const { data: materials = [], isPending, isError, refetch } = useMaterials();
  const { data: classes = [] } = useMyClasses();
  const isStaff = role === "admin" || role === "teacher";
  const canChange = (material: Material) => role === "admin" || (role === "teacher" && classes.some(({ id }) => id === material.class_id));

  const filter = (name: string, value: string | null) => setParams((current) => {
    if (!value || value === ALL) current.delete(name);
    else current.set(name, value);
    return current;
  }, { replace: true });

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = materials.filter((material) => {
    const text = [material.title, material.description, material.subject, material.curriculum_topics?.topic_name].join(" ").toLowerCase();
    return (subject === ALL || material.subject === subject) && (!topic || material.topic_id === topic) && (classId === ALL || material.class_id === classId) && words.every((word) => text.includes(word));
  });
  const subjects = [...new Set([...materials.map((material) => material.subject), ...(subject === ALL ? [] : [subject])])].sort();
  const filtering = subject !== ALL || classId !== ALL || Boolean(topic) || words.length > 0;
  const topicName = materials.find((material) => material.topic_id === topic)?.curriculum_topics?.topic_name ?? "One topic";

  const remove = async (material: Material) => {
    try {
      await removeStudyFiles([material.file_path]);
      const { error } = await supabase.from("library_items").delete().eq("id", material.id).select("id").single();
      if (error) throw error;
      toast({ title: "Material deleted" });
    } catch (error) {
      toast({ title: "Could not delete the material", description: (error as { message?: string }).message, variant: "destructive" });
    }
    await queryClient.invalidateQueries({ queryKey: ["library"] });
  };

  const picker = (label: string, name: string, value: string, options: [string, string][]) => (
    <div className="space-y-2">
      <Label htmlFor={`library-${name}`}>{label}</Label>
      <Select value={value} onValueChange={(chosen) => filter(name, chosen)}>
        <SelectTrigger id={`library-${name}`}><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(([option, text]) => <SelectItem key={option} value={option}>{text}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Study Library</h1>
            <p className="mt-2 text-muted-foreground">Notes, worksheets and videos by subject</p>
          </div>
          {isStaff && <Button onClick={() => setEditing("new")}><Plus className="mr-2 h-4 w-4" />Add material</Button>}
        </div>
        {(materials.length > 0 || filtering) && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="library-search">Search</Label><Input id="library-search" type="search" value={search} onChange={(change) => setSearch(change.target.value)} /></div>
            {picker("Subject", "subject", subject, [[ALL, "All subjects"], ...subjects.map((name): [string, string] => [name, name])])}
            {classes.length > 1 && picker("Class", "class", classId, [[ALL, "All classes"], ...classes.map(({ id, name }): [string, string] => [id, name])])}
          </div>
        )}
        {topic && <Button size="sm" variant="secondary" onClick={() => filter("topic", null)}>{topicName}<X aria-hidden className="ml-2 h-4 w-4" /><span className="sr-only">: show every topic</span></Button>}
        {isError ? (
          <Card role="alert"><CardContent className="py-10 text-center">
            <p className="mb-3 text-destructive">The study library could not be loaded.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </CardContent></Card>
        )
          : isPending ? <p className="text-muted-foreground">Loading…</p>
          : shown.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center py-16 text-center">
              <Library aria-hidden className="mb-4 h-12 w-12 text-muted-foreground" />
              <h2 className="mb-2 text-xl font-semibold">{filtering ? "Nothing matches" : "No study material yet"}</h2>
              <p className="text-muted-foreground">{filtering ? "Try another word, subject or class." : isStaff ? "Add notes, a worksheet or a video link for a class." : "Your teachers' notes and videos will show here."}</p>
            </CardContent></Card>
          )
          : group(shown, (material) => material.subject).map(([name, items]) => (
            <Card key={name}>
              <CardHeader><CardTitle>{name}</CardTitle></CardHeader>
              <CardContent className="space-y-6">
                {group(items, (material) => material.curriculum_topics?.topic_name ?? "").map(([topicTitle, rows]) => (
                  <section key={topicTitle}>
                    {topicTitle && <h3 className="border-b pb-2 text-base font-semibold">{topicTitle}</h3>}
                    <ul className="divide-y">
                      {rows.map((material) => (
                        <MaterialRow key={material.id} material={material}
                          details={[audienceText(material), format(new Date(material.created_at), "d MMM yyyy"), material.assignments && `Homework: ${material.assignments.title}`].filter(Boolean).join(" · ")}
                          actions={canChange(material) && (
                            <>
                              <Button size="sm" variant="ghost" aria-label={`Change ${material.title}`} onClick={() => setEditing(material)}><Pencil className="h-4 w-4" /></Button>
                              <Button size="sm" variant="ghost" aria-label={`Delete ${material.title}`} onClick={() => setRemoving(material)}><Trash2 className="h-4 w-4" /></Button>
                            </>
                          )} />
                      ))}
                    </ul>
                  </section>
                ))}
              </CardContent>
            </Card>
          ))}
      </div>
      {editing && <MaterialDialog material={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {removing && <ConfirmDelete title="Delete this material?" text={`“${removing.title}” will disappear for everyone it was shared with. This can't be undone.`} onConfirm={() => void remove(removing)} onClose={() => setRemoving(undefined)} />}
    </DashboardLayout>
  );
};

export default StudyLibrary;
