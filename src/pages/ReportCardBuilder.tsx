import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { RemarksDialog } from "@/components/reportCards/RemarksDialog";
import { usePortalRole } from "@/components/RequireRole";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { schoolYearOf, todayInIndia } from "@/lib/feeBalance";
import { attendanceText, overallText, printReportCard, REPORT_CARD_FIELDS, type ReportCard } from "@/lib/reportCards";

/** Staff prepare a term's report cards for a class, add remarks, and show them to families. */
const ReportCardBuilder = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: branding } = useBrandingSettings();
  const today = todayInIndia();
  const year = schoolYearOf(today);
  const [classId, setClassId] = useState("");
  const [term, setTerm] = useState("Term 1");
  const [from, setFrom] = useState(`${year.slice(0, 4)}-04-01`);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [remarking, setRemarking] = useState<ReportCard>();
  const [publishing, setPublishing] = useState<{ cards: ReportCard[]; publish: boolean }>();

  const { data: classes = [] } = useQuery({
    queryKey: ["report-card-classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });
  // The school year follows the first day, so last year's cards can still be made in April.
  const cardYear = from ? schoolYearOf(from) : year;
  const key = ["report-cards", classId, term.trim(), cardYear];
  const { data: cards = [], isFetching, isError } = useQuery({
    queryKey: key,
    enabled: Boolean(classId && term.trim()),
    queryFn: async () => {
      const { data: members, error: memberError } = await supabase.from("student_classes").select("student_id").eq("class_id", classId);
      if (memberError) throw memberError;
      const { data, error } = await supabase.from("report_cards").select(REPORT_CARD_FIELDS)
        .in("student_id", members.map(({ student_id }) => student_id)).eq("term", term.trim()).eq("academic_year", cardYear).order("created_at");
      if (error) throw error;
      return data.sort((a, b) => (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? ""));
    },
  });
  const drafts = cards.filter((card) => !card.published_at);
  const ready = classId && term.trim() && from && to && from <= to;

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    try {
      toast({ title: await action() });
    } catch (error) {
      toast({ title: "That did not work", description: (error as { message?: string }).message, variant: "destructive" });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["report-cards"] });
      setBusy(false);
    }
  };
  const cardCount = (count: number) => `${count} report ${count === 1 ? "card" : "cards"}`;
  const prepare = () => run(async () => {
    const { data, error } = await supabase.rpc("prepare_report_cards", { p_class: classId, p_term: term.trim(), p_year: cardYear, p_from: from, p_to: to });
    if (error) throw error;
    return data ? `${cardCount(data)} prepared` : cards.length ? "Every card is already published. Take one back to change it." : "This class has no active students";
  });
  const publish = (list: ReportCard[], show: boolean) => run(async () => {
    const { data, error } = await supabase.rpc("publish_report_cards", { p_cards: list.map(({ id }) => id), p_publish: show });
    if (error) throw error;
    return `${cardCount(data)} ${show ? "published" : "taken back"}`;
  });

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Report Cards</h1>
          <p className="mt-2 text-muted-foreground">Prepare them from recorded marks and attendance, add remarks, then publish to families</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Class and term</CardTitle>
            <CardDescription>Preparing again refreshes the figures and keeps the remarks. Published cards do not change.</CardDescription>
          </CardHeader>
          <CardContent className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-2">
              <Label>Class</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger aria-label="Class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
                <SelectContent>{classes.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="card-term">Term</Label><Input id="card-term" maxLength={60} value={term} onChange={(event) => setTerm(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="card-from">First day</Label><Input id="card-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="card-to">Last day</Label><Input id="card-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div>
            <Button disabled={!ready || busy} onClick={prepare}>{cards.length ? "Prepare again" : "Prepare report cards"}</Button>
          </CardContent>
        </Card>
        {classId && (
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-4 space-y-0">
              <div className="space-y-1.5">
                <CardTitle>{term.trim()}, {cardYear}</CardTitle>
                <CardDescription>{cards.length ? `${drafts.length} to publish, ${cards.length - drafts.length} published` : "Nothing prepared yet"}</CardDescription>
              </div>
              <Button disabled={!drafts.length || busy} onClick={() => setPublishing({ cards: drafts, publish: true })}>Publish all</Button>
            </CardHeader>
            <CardContent>
              {isError ? <p role="alert" className="text-sm text-destructive">The report cards could not be loaded. Reload the page to try again.</p>
                : cards.length === 0 ? <p className="py-6 text-center text-muted-foreground">{isFetching ? "Loading…" : "Press “Prepare report cards” to begin."}</p>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Overall</TableHead><TableHead>Attendance</TableHead><TableHead>Remarks</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {cards.map((card) => {
                        const name = card.students?.full_name ?? "Student";
                        return (
                          <TableRow key={card.id}>
                            <TableCell className="font-medium">{name}</TableCell>
                            <TableCell>{overallText(card)}</TableCell>
                            <TableCell>{attendanceText(card)}</TableCell>
                            <TableCell className="max-w-60"><p className="line-clamp-2 text-sm">{card.teacher_remarks || card.principal_remarks || <span className="text-muted-foreground">None yet</span>}</p></TableCell>
                            <TableCell>{card.published_at ? <Badge>Published</Badge> : <Badge variant="secondary">Draft</Badge>}</TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-2">
                                {!card.published_at && <Button size="sm" variant="outline" aria-label={`Write remarks for ${name}`} disabled={busy} onClick={() => setRemarking(card)}><Pencil className="mr-1 h-4 w-4" />Remarks</Button>}
                                <Button size="sm" variant="ghost" aria-label={`Print ${name}'s report card`} onClick={() => printReportCard(branding?.instituteName ?? "Locus Learning Centre", card)}><Printer className="h-4 w-4" /></Button>
                                <Button size="sm" variant="outline" disabled={busy} onClick={() => setPublishing({ cards: [card], publish: !card.published_at })}>{card.published_at ? "Take back" : "Publish"}</Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
            </CardContent>
          </Card>
        )}
      </div>
      {remarking && <RemarksDialog card={remarking} onClose={() => setRemarking(undefined)} />}
      <AlertDialog open={Boolean(publishing)} onOpenChange={(open) => { if (!open) setPublishing(undefined); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{publishing?.publish ? `Publish ${cardCount(publishing.cards.length)}?` : "Take this report card back?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {publishing?.publish ? "Students and their parents can open them at once and get an alert." : "The family can no longer see it until you publish it again."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (publishing) void publish(publishing.cards, publishing.publish); }}>{publishing?.publish ? "Publish" : "Take back"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default ReportCardBuilder;
