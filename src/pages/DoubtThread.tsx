import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { DoubtFile } from "@/components/doubts/DoubtFile";
import { FilePicker } from "@/components/FilePicker";
import { usePortalRole } from "@/components/RequireRole";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAlerts } from "@/hooks/useAlerts";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { nameOf, useDoubt } from "@/lib/doubts";
import { PICTURE_OR_PDF, removeStudyFiles, saveWithFile } from "@/lib/studyFiles";

const ago = (time: string) => formatDistanceToNow(new Date(time), { addSuffix: true });

/** One doubt with its replies. The teacher and the student who asked can write; the class can read. */
const DoubtThread = () => {
  const { doubtId = "" } = useParams();
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { markRead } = useAlerts();
  const { data, isPending, isError, refetch } = useDoubt(doubtId);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File>();
  const [pickerKey, setPickerKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<"doubt" | NonNullable<typeof data>["replies"][number]>();
  const doubt = data?.doubt;
  const isStaff = role === "admin" || role === "teacher";
  const mine = data?.people.get(doubtId)?.mine ?? false;
  const canReply = isStaff || mine;
  const newest = data?.replies.length ? data.replies[data.replies.length - 1].id : undefined;

  // Reading the doubt is reading its alert.
  useEffect(() => { if (doubt?.id) markRead({ link: `/doubts/${doubt.id}` }); }, [doubt?.id, newest, markRead]);

  /** Runs one change and shows the result. Says whether it worked. */
  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      toast({ title: failed, description: (error as { message?: string }).message, variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: ["doubts"] });
    }
  };

  const reply = async () => {
    const sent = await run(() => saveWithFile(file, async (saved) => {
      // The database fills author_id and from_staff for the signed-in person.
      const { error } = await supabase.from("doubt_replies").insert({ doubt_id: doubtId, body: body.trim(), ...saved } as never);
      if (error) throw error;
    }), "Could not send the reply");
    if (!sent) return;
    setBody("");
    setFile(undefined);
    setPickerKey((key) => key + 1);
  };

  const markAnswered = () => run(async () => {
    const { error } = await supabase.from("doubts").update({ answered_at: new Date().toISOString() }).eq("id", doubtId).select("id").single();
    if (error) throw error;
  }, "Could not mark the doubt");

  const remove = async () => {
    if (!data?.doubt || !removing) return;
    if (removing !== "doubt") {
      await run(async () => {
        await removeStudyFiles([removing.file_path]);
        const { error } = await supabase.from("doubt_replies").delete().eq("id", removing.id).select("id").single();
        if (error) throw error;
      }, "Could not delete the reply");
      return;
    }
    const files = [data.doubt.file_path, ...data.replies.map((entry) => entry.file_path)];
    const deleteRow = async () => {
      const { error } = await supabase.from("doubts").delete().eq("id", doubtId).select("id").single();
      if (error) throw new Error(isStaff ? error.message : "Your teacher may have replied already. Answered doubts stay for the class.");
    };
    // A student's delete is refused once there is a reply, so their photo may go only after the row has gone.
    const gone = await run(isStaff ? async () => { await removeStudyFiles(files); await deleteRow(); } : async () => { await deleteRow(); await removeStudyFiles(files); }, "Could not delete the doubt");
    if (gone) {
      toast({ title: "Doubt deleted" });
      navigate("/doubts", { replace: true });
    }
  };

  return (
    <DashboardLayout role={role} user={user}>
      <div className="mx-auto max-w-3xl space-y-6">
        <Button asChild variant="ghost" size="sm" className="-ml-3"><Link to="/doubts"><ArrowLeft aria-hidden className="mr-2 h-4 w-4" />All doubts</Link></Button>
        {isError ? (
          <Card role="alert"><CardContent className="py-10 text-center">
            <p className="mb-3 text-destructive">The doubt could not be loaded.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </CardContent></Card>
        )
          : isPending ? <p className="text-muted-foreground">Loading…</p>
          : !doubt ? <Card><CardContent className="py-10 text-center"><h1 className="mb-2 text-xl font-semibold">This doubt is not here</h1><p className="text-muted-foreground">It may have been deleted, or it belongs to another class.</p></CardContent></Card>
          : (
            <>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <h1 className="min-w-0 flex-1 basis-56 break-words text-2xl font-bold">{doubt.title}</h1>
                    <Badge variant={doubt.answered_at ? "secondary" : "outline"}>{doubt.answered_at ? "Answered" : "Waiting"}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{nameOf(data.people, doubt.id)} · {doubt.classes?.name} · {ago(doubt.created_at)}</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {doubt.body && <p className="whitespace-pre-line break-words">{doubt.body}</p>}
                  <DoubtFile path={doubt.file_path} name={doubt.file_name} />
                  {(isStaff || (mine && data.replies.length === 0)) && (
                    <div className="flex flex-wrap gap-2">
                      {isStaff && !doubt.answered_at && <Button size="sm" variant="outline" disabled={busy} onClick={markAnswered}>Mark as answered</Button>}
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving("doubt")}><Trash2 aria-hidden className="mr-2 h-4 w-4" />Delete doubt</Button>
                    </div>
                  )}
                </CardContent>
              </Card>
              {data.replies.length > 0 && (
                <Card>
                  <CardHeader><CardTitle>Replies</CardTitle></CardHeader>
                  <CardContent>
                    <ul className="divide-y">
                      {data.replies.map((entry) => (
                        <li key={entry.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-4">
                            <p className="text-sm"><span className="font-semibold">{nameOf(data.people, entry.id)}</span>{entry.from_staff ? ", teacher" : ""}<span className="text-muted-foreground"> · {ago(entry.created_at)}</span></p>
                            {isStaff && <Button size="sm" variant="ghost" aria-label={`Delete the reply by ${nameOf(data.people, entry.id)}`} disabled={busy} onClick={() => setRemoving(entry)}><Trash2 className="h-4 w-4" /></Button>}
                          </div>
                          <p className="whitespace-pre-line break-words">{entry.body}</p>
                          <DoubtFile path={entry.file_path} name={entry.file_name} />
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
              {canReply && (
                <Card>
                  <CardContent className="space-y-4 pt-6">
                    <div className="space-y-2">
                      <Label htmlFor="doubt-reply">{isStaff ? "Your answer" : "Still stuck? Ask your teacher again"}</Label>
                      <Textarea id="doubt-reply" rows={4} maxLength={5000} value={body} disabled={busy} onChange={(change) => setBody(change.target.value)} />
                    </div>
                    <FilePicker key={pickerKey} label="Photo or PDF (optional)" hint="Up to 20 MB" accept={PICTURE_OR_PDF} disabled={busy} onPick={setFile} />
                    <Button disabled={!body.trim() || busy} onClick={reply}>{busy ? "Please wait…" : isStaff ? "Send answer" : "Send"}</Button>
                  </CardContent>
                </Card>
              )}
            </>
          )}
      </div>
      {removing && (
        <ConfirmDelete title={removing === "doubt" ? "Delete this doubt?" : "Delete this reply?"}
          text={removing === "doubt" ? "The question and its replies will disappear for the whole class. This can't be undone." : "It will disappear for the whole class. This can't be undone."}
          onConfirm={() => void remove()} onClose={() => setRemoving(undefined)} />
      )}
    </DashboardLayout>
  );
};

export default DoubtThread;
