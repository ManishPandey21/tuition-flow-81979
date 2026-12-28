import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, Download, AlertCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { csvRow } from "@/lib/safeSpreadsheet";
import { registerStudent } from "@/lib/registerStudent";
import { IMPORT_COLUMNS, planImport, type ImportPlan } from "@/lib/studentImport";

const SAMPLE = [
  "Asha Verma", "asha.verma@example.com", "9876543210", "15/08/2011", "12, Station Road, Pune", "10", "CBSE",
  "Mathematics, Science", "Ravi Verma", "ravi.verma@example.com", "9876543211",
];

interface Results {
  added: number;
  failed: ImportPlan["problems"];
  notEmailed: string[];
}

const message = (error: unknown) => (error as { message?: string })?.message || "Something went wrong";
const count = (total: number) => `${total} ${total === 1 ? "student" : "students"}`;

const ProblemList = ({ title, problems }: { title: string; problems: ImportPlan["problems"] }) => (
  <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20">
    <h4 className="font-semibold text-destructive mb-2">{title}</h4>
    <ul className="text-sm space-y-1 max-h-64 overflow-y-auto">
      {problems.map((problem) => (
        <li key={problem.line} className="text-destructive">Row {problem.line}, {problem.name}: {problem.message}</li>
      ))}
    </ul>
  </div>
);

export const BulkImport = () => {
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const isProcessing = done !== null;

  const downloadTemplate = () => {
    const url = window.URL.createObjectURL(new Blob([[IMPORT_COLUMNS.join(","), csvRow(SAMPLE)].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "student_import_template.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const checkFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    setPlan(null);
    setResults(null);
    if (!file) return;
    try {
      setPlan(planImport(await file.text()));
    } catch (error) {
      input.value = "";
      toast({ title: "The file could not be read", description: message(error), variant: "destructive" });
    }
  };

  const runImport = async (ready: ImportPlan["ready"]) => {
    const outcome: Results = { added: 0, failed: [], notEmailed: [] };
    setDone(0);
    // One at a time, so brothers and sisters in the same file share the parent account made by the first of them.
    for (const { line, student } of ready) {
      try {
        const registered = await registerStudent(student);
        outcome.added++;
        outcome.notEmailed.push(...registered.notEmailed);
      } catch (error) {
        outcome.failed.push({ line, name: student.fullName, message: message(error) });
      }
      setDone((previous) => (previous ?? 0) + 1);
    }
    setDone(null);
    setPlan(null);
    setResults(outcome);
    toast({
      title: outcome.failed.length ? "Import finished with problems" : "Import finished",
      description: `${count(outcome.added)} added${outcome.failed.length ? `, ${outcome.failed.length} not added` : ""}.`,
      variant: outcome.failed.length ? "destructive" : "default",
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bulk Student Import</CardTitle>
        <CardDescription>Add many students and their parents from a CSV file</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Fill in every column of the template. Dates can be written as 15/08/2011. Each student and parent gets their own
            account, and their sign-in details are emailed to them. The file is checked first, and nothing is saved until you confirm.
          </AlertDescription>
        </Alert>

        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="w-4 h-4 mr-2" />
          Download Template
        </Button>

        <div className="space-y-2">
          <Label htmlFor="student-import-file">CSV file</Label>
          <Input id="student-import-file" type="file" accept=".csv" onChange={(e) => void checkFile(e.target)} disabled={isProcessing} />
        </div>

        {plan && (
          <div className="space-y-4">
            {plan.problems.length > 0 && <ProblemList title={`${count(plan.problems.length)} will be skipped. Correct these rows and choose the file again`} problems={plan.problems} />}
            <Button onClick={() => void runImport(plan.ready)} disabled={!plan.ready.length || isProcessing} className="w-full">
              <Upload className="w-4 h-4 mr-2" />
              {isProcessing ? `Adding ${done} of ${plan.ready.length}. Keep this page open` : plan.ready.length ? `Add ${count(plan.ready.length)} and email sign-ins` : "No rows are ready to add"}
            </Button>
          </div>
        )}

        {results && (
          <div className="space-y-4" role="status">
            <p className="p-4 rounded-lg bg-muted text-sm font-medium">{count(results.added)} added.</p>
            {results.failed.length > 0 && <ProblemList title={`${count(results.failed.length)} not added`} problems={results.failed} />}
            {results.notEmailed.length > 0 && (
              <p className="p-4 rounded-lg bg-muted text-sm">
                These accounts are ready, but the sign-in email could not be sent: {results.notEmailed.join(", ")}. Ask them to use Forgot password on the sign-in page.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
