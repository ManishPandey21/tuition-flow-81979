import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import { SummariesForParents } from "@/components/parent/SummariesForParents";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { attendanceText, overallText, printReportCard, REPORT_CARD_FIELDS, subjectMarks } from "@/lib/reportCards";

/** Published report cards of the signed-in student, or of a parent's children. The access rules choose whose. */
const ReportCards = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const { data: branding } = useBrandingSettings();
  const { data: cards = [], isPending, isError, refetch } = useQuery({
    queryKey: ["my-report-cards"],
    queryFn: async () => {
      const { data, error } = await supabase.from("report_cards").select(REPORT_CARD_FIELDS).not("published_at", "is", null).order("published_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const manyChildren = new Set(cards.map((card) => card.student_id)).size > 1;

  // Cards made before the portal could build them were uploaded as files.
  const download = async (path: string) => {
    const { data, error } = await supabase.storage.from("report-cards").createSignedUrl(path, 60, { download: true });
    if (error) toast({ title: "The file could not be downloaded", description: error.message, variant: "destructive" });
    else window.location.assign(data.signedUrl);
  };

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Report Cards</h1>
          <p className="mt-2 text-muted-foreground">Marks, attendance and remarks for each term</p>
        </div>
        {role === "parent" && <SummariesForParents />}
        {isError ? (
          <Card role="alert"><CardContent className="py-10 text-center">
            <p className="mb-3 text-destructive">The report cards could not be loaded.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </CardContent></Card>
        )
          : isPending ? <p className="text-muted-foreground">Loading…</p>
          : cards.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center py-16 text-center">
              <FileText aria-hidden className="mb-4 h-12 w-12 text-muted-foreground" />
              <h2 className="mb-2 text-xl font-semibold">No report cards yet</h2>
              <p className="text-muted-foreground">You get an alert when a report card is ready.</p>
            </CardContent></Card>
          )
          : cards.map((card) => (
            <Card key={card.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-4 space-y-0">
                <div className="space-y-1.5">
                  <CardTitle>{manyChildren ? `${card.students?.full_name}: ` : ""}{card.term}</CardTitle>
                  <CardDescription>{card.academic_year}</CardDescription>
                </div>
                {card.file_path
                  ? <Button variant="outline" onClick={() => download(card.file_path!)}><Download className="mr-2 h-4 w-4" />Download</Button>
                  : <Button variant="outline" onClick={() => printReportCard(branding?.instituteName ?? "Locus Learning Centre", card)}><Printer className="mr-2 h-4 w-4" />Print or save as PDF</Button>}
              </CardHeader>
              <CardContent className="space-y-6">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div><dt className="text-sm text-muted-foreground">Overall</dt><dd className="text-lg font-semibold">{overallText(card)}</dd></div>
                  {!card.file_path && <div><dt className="text-sm text-muted-foreground">Attendance</dt><dd className="text-lg font-semibold">{attendanceText(card)}</dd></div>}
                </dl>
                {subjectMarks(card).length > 0 && (
                  <Table>
                    <TableHeader><TableRow><TableHead>Subject</TableHead><TableHead className="text-right">Tests</TableHead><TableHead className="text-right">Average</TableHead><TableHead>Grade</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {subjectMarks(card).map((mark) => (
                        <TableRow key={mark.subject}>
                          <TableCell className="font-medium">{mark.subject}</TableCell>
                          <TableCell className="text-right tabular-nums">{mark.tests}</TableCell>
                          <TableCell className="text-right tabular-nums">{mark.percentage}%</TableCell>
                          <TableCell>{mark.grade}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
                {([["Teacher's remarks", card.teacher_remarks], ["Principal's remarks", card.principal_remarks]] as const).map(([heading, text]) => text && (
                  <div key={heading}>
                    <h3 className="mb-1 text-sm font-semibold">{heading}</h3>
                    <p className="whitespace-pre-line text-sm">{text}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
      </div>
    </DashboardLayout>
  );
};

export default ReportCards;
