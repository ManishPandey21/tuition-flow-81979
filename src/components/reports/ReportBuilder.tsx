import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Download, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { GRADES, useSubjectNames } from "@/lib/curriculum";
import {
  cellText, downloadReportCsv, downloadReportExcel, isNumeric, loadReport, PERIODS, periodText, printReport, REPORTS, reportNamed, usedFilters,
  type ReportFilters,
} from "@/lib/reports";
import { ScheduleReportDialog } from "./ScheduleReportDialog";

const PREVIEW = 50;
const ALL = "all";

/** Pick a report, narrow it down, then download, print or schedule exactly what is on screen. */
const ReportBuilder = () => {
  const [reportId, setReportId] = useState(REPORTS[0].id);
  const [filters, setFilters] = useState<ReportFilters>({ period: "this_month" });
  const [showAll, setShowAll] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const { data: branding } = useBrandingSettings();
  const user = useCurrentUser();
  const subjects = useSubjectNames();
  const definition = reportNamed(reportId)!;
  const uses = (filter: (typeof definition.filters)[number]) => definition.filters.includes(filter);

  const { data: classes = [] } = useQuery({
    queryKey: ["report-classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const chosen = usedFilters(reportId, filters);
  const badDates = Boolean(chosen.from && chosen.to && chosen.from > chosen.to);
  const { data: report, isPending, isError, refetch } = useQuery({
    queryKey: ["report", reportId, chosen],
    queryFn: () => loadReport(reportId, chosen),
    enabled: !badDates,
  });

  const change = (next: Partial<ReportFilters>) => { setFilters((current) => ({ ...current, ...next })); setShowAll(false); };
  const details: [string, string][] = report ? [
    ["Period", periodText(report)],
    ...(chosen.class_id ? [["Class", classes.find(({ id }) => id === chosen.class_id)?.name ?? ""] as [string, string]] : []),
    ...(chosen.grade ? [["Grade", chosen.grade] as [string, string]] : []),
    ...(chosen.subject ? [["Subject", chosen.subject] as [string, string]] : []),
  ] : [];
  const rows = showAll ? report?.rows : report?.rows.slice(0, PREVIEW);
  const empty = !report?.rows.length;

  const choice = (label: string, value: string | undefined, everything: string, options: { value: string; label: string }[], onChange: (value?: string) => void) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? undefined : next)}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{everything}</SelectItem>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Choose a report</CardTitle>
          <CardDescription>{definition.about}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label>Report</Label>
            <Select value={reportId} onValueChange={(id) => { setReportId(id); setShowAll(false); }}>
              <SelectTrigger aria-label="Report"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[...new Set(REPORTS.map(({ group }) => group))].map((group) => (
                  <SelectGroup key={group}>
                    <SelectLabel>{group}</SelectLabel>
                    {REPORTS.filter((item) => item.group === group).map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          {uses("period") && (
            <div className="space-y-2">
              <Label>Period</Label>
              <Select value={filters.period} onValueChange={(period) => change({ period })}>
                <SelectTrigger aria-label="Period"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PERIODS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          {uses("period") && filters.period === "custom" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="report-from">From</Label>
                <Input id="report-from" type="date" value={filters.from ?? ""} onChange={(event) => change({ from: event.target.value || undefined })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-to">To</Label>
                <Input id="report-to" type="date" value={filters.to ?? ""} aria-invalid={badDates} aria-describedby={badDates ? "report-dates" : undefined}
                  onChange={(event) => change({ to: event.target.value || undefined })} />
                {badDates && <p id="report-dates" role="alert" className="text-sm text-destructive">The last day is before the first day.</p>}
              </div>
            </>
          )}
          {uses("class") && choice("Class", filters.class_id, "All classes", classes.map(({ id, name }) => ({ value: id, label: name })), (class_id) => change({ class_id }))}
          {uses("grade") && choice("Grade", filters.grade, "All grades", GRADES.map((grade) => ({ value: grade, label: `Grade ${grade}` })), (grade) => change({ grade }))}
          {uses("subject") && choice("Subject", filters.subject, "All subjects", subjects.map((subject) => ({ value: subject, label: subject })), (subject) => change({ subject }))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4 lg:flex-row lg:items-start lg:justify-between lg:space-y-0">
          <div className="space-y-1.5">
            <CardTitle>{definition.name}</CardTitle>
            <CardDescription aria-live="polite">
              {report && !badDates ? `${periodText(report)}, ${report.rows.length.toLocaleString("en-IN")} ${report.rows.length === 1 ? "row" : "rows"}` : "\u00a0"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={empty} onClick={() => downloadReportExcel(definition.name, report!)}><Download className="mr-2 h-4 w-4" />Excel</Button>
            <Button variant="outline" disabled={empty} onClick={() => downloadReportCsv(definition.name, report!)}><Download className="mr-2 h-4 w-4" />CSV</Button>
            <Button variant="outline" disabled={empty} onClick={() => printReport(branding?.instituteName ?? "Locus Learning Centre", definition.name, details, report!)}>
              <Printer className="mr-2 h-4 w-4" />Print or save as PDF
            </Button>
            <Button variant="outline" disabled={filters.period === "custom" && uses("period")} onClick={() => setScheduling(true)}><CalendarClock className="mr-2 h-4 w-4" />Email regularly</Button>
          </div>
        </CardHeader>
        <CardContent>
          {badDates ? <p className="py-8 text-center text-muted-foreground">Correct the dates to see the report.</p>
            : isError ? (
              <div role="alert" className="py-8 text-center">
                <p className="mb-3 text-destructive">The report could not be loaded.</p>
                <Button variant="outline" onClick={() => refetch()}>Try again</Button>
              </div>
            )
            : isPending ? <p className="py-8 text-center text-muted-foreground">Preparing the report…</p>
            : empty ? <p className="py-8 text-center text-muted-foreground">Nothing matches these choices. Try a longer period or fewer filters.</p>
            : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>{report.columns.map(([label, kind]) => <TableHead key={label} className={isNumeric(kind) ? "text-right" : ""}>{label}</TableHead>)}</TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows!.map((row, index) => (
                      <TableRow key={index}>
                        {row.map((cell, column) => {
                          const kind = report.columns[column][1];
                          return <TableCell key={column} className={isNumeric(kind) ? "whitespace-nowrap text-right tabular-nums" : kind === "date" ? "whitespace-nowrap" : ""}>{cellText(cell, kind)}</TableCell>;
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                  {report.totals && (
                    <TableFooter>
                      <TableRow>
                        {report.totals.map((cell, column) => <TableCell key={column} className={isNumeric(report.columns[column][1]) ? "whitespace-nowrap text-right tabular-nums" : ""}>{cellText(cell, report.columns[column][1])}</TableCell>)}
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
                {report.rows.length > PREVIEW && !showAll && (
                  <div className="mt-4 text-center">
                    <p className="mb-2 text-sm text-muted-foreground">Showing the first {PREVIEW}. Downloads and prints have every row.</p>
                    <Button variant="outline" size="sm" onClick={() => setShowAll(true)}>Show all {report.rows.length.toLocaleString("en-IN")}</Button>
                  </div>
                )}
              </>
            )}
        </CardContent>
      </Card>
      {scheduling && <ScheduleReportDialog reportId={reportId} filters={chosen} details={details.slice(1)} sender={user?.email ?? ""} onClose={() => setScheduling(false)} />}
    </div>
  );
};

export default ReportBuilder;
