import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, Download, AlertCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const BulkImport = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<{ success: number; failed: number; errors: string[] } | null>(null);

  const downloadTemplate = () => {
    const headers = ["full_name", "email", "phone", "grade", "date_of_birth", "address"];
    const sample = ["John Doe", "john.doe@example.com", "1234567890", "10", "2008-01-15", "123 Main St"];
    
    const csvContent = [headers.join(","), sample.join(",")].join("\n");
    
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student_import_template.csv";
    a.click();
  };

  const parseCSV = (text: string): any[] => {
    const lines = text.split("\n").filter((line) => line.trim());
    if (lines.length < 2) return [];

    const headers = lines[0].split(",").map((h) => h.trim());
    const data = [];

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
      const row: any = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || null;
      });
      data.push(row);
    }

    return data;
  };

  const processImport = async () => {
    if (!file) {
      toast({
        title: "Error",
        description: "Please select a CSV file",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    setResults(null);

    try {
      const text = await file.text();
      const students = parseCSV(text);

      if (students.length === 0) {
        throw new Error("No valid data found in CSV");
      }

      let success = 0;
      let failed = 0;
      const errors: string[] = [];

      for (const student of students) {
        try {
          const { error } = await supabase.from("students").insert([
            {
              full_name: student.full_name,
              email: student.email,
              phone: student.phone,
              grade: student.grade,
              date_of_birth: student.date_of_birth,
              address: student.address,
              enrollment_status: "active",
            },
          ]);

          if (error) throw error;
          success++;
        } catch (error: any) {
          failed++;
          errors.push(`${student.full_name || "Unknown"}: ${error.message}`);
        }
      }

      setResults({ success, failed, errors: errors.slice(0, 10) });

      toast({
        title: "Import Complete",
        description: `Successfully imported ${success} students. ${failed} failed.`,
        variant: failed > 0 ? "destructive" : "default",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to process CSV",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bulk Student Import</CardTitle>
        <CardDescription>Import multiple students from a CSV file</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Download the template CSV file, fill in your student data, and upload it here.
            Required fields: full_name, email. Optional: phone, grade, date_of_birth, address.
          </AlertDescription>
        </Alert>

        <div className="flex gap-4">
          <Button variant="outline" onClick={downloadTemplate}>
            <Download className="w-4 h-4 mr-2" />
            Download Template
          </Button>
        </div>

        <div className="space-y-4">
          <div>
            <Input
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              disabled={isProcessing}
            />
          </div>

          <Button onClick={processImport} disabled={!file || isProcessing} className="w-full">
            <Upload className="w-4 h-4 mr-2" />
            {isProcessing ? "Processing..." : "Import Students"}
          </Button>
        </div>

        {results && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-muted">
              <h4 className="font-semibold mb-2">Import Results</h4>
              <div className="space-y-1 text-sm">
                <p className="text-green-600">✓ Successfully imported: {results.success}</p>
                <p className="text-red-600">✗ Failed: {results.failed}</p>
              </div>
            </div>

            {results.errors.length > 0 && (
              <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20">
                <h4 className="font-semibold text-destructive mb-2">Errors (showing first 10)</h4>
                <ul className="text-sm space-y-1">
                  {results.errors.map((error, index) => (
                    <li key={index} className="text-destructive">
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
