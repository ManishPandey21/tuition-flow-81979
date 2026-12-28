import { csvRow, downloadExcel } from "@/lib/safeSpreadsheet";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Download } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { allRows } from "@/lib/allRows";
import { isOverdue, rupeeText, unpaidBalance } from "@/lib/feeBalance";
import { dateText } from "@/lib/feeDocuments";

type Defaulter = {
  student_id: string;
  student_name: string;
  grade: string;
  email: string;
  phone: string;
  total_due: number;
  oldest_due: string;
  fee_structures: string[];
};

export const FeeDefaulters = () => {
  const [defaulters, setDefaulters] = useState<Defaulter[]>([]);
  const [dueLater, setDueLater] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDefaulters();
  }, []);

  const fetchDefaulters = async () => {
    try {
      const studentFees = await allRows((from, to) =>
        supabase.from("student_fees").select(`
          id,
          student_id,
          final_amount,
          due_date,
          fee_payments(amount),
          student:students(student_id, full_name, grade, email, phone),
          fee_structure:fee_structures(name)
        `).order("id").range(from, to));

      // Calculate defaulters
      let notYetDue = 0;
      const defaulterMap = new Map<string, Defaulter>();

      studentFees.forEach((fee) => {
        const outstanding = unpaidBalance(fee);

        if (outstanding > 0 && !isOverdue(fee)) notYetDue += outstanding;
        if (isOverdue(fee) && fee.student) {
          const studentId = fee.student_id;
          if (defaulterMap.has(studentId)) {
            const existing = defaulterMap.get(studentId)!;
            existing.total_due += outstanding;
            if (fee.due_date < existing.oldest_due) existing.oldest_due = fee.due_date;
            existing.fee_structures.push(fee.fee_structure?.name || "Unknown");
          } else {
            defaulterMap.set(studentId, {
              student_id: fee.student.student_id,
              student_name: fee.student.full_name,
              grade: fee.student.grade || "N/A",
              email: fee.student.email,
              phone: fee.student.phone || "N/A",
              total_due: outstanding,
              oldest_due: fee.due_date,
              fee_structures: [fee.fee_structure?.name || "Unknown"],
            });
          }
        }
      });

      const defaultersList = Array.from(defaulterMap.values()).sort(
        (a, b) => b.total_due - a.total_due
      );

      setDefaulters(defaultersList);
      setDueLater(notYetDue);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load fee defaulters",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const exportToCSV = async () => {
    const headers = ["Student ID", "Name", "Grade", "Email", "Phone", "Overdue Since", "Overdue Amount", "Fee Structures"];
    const rows = defaulters.map((d) => [
      d.student_id,
      d.student_name,
      d.grade,
      d.email,
      d.phone,
      d.oldest_due,
      d.total_due.toFixed(2),
      d.fee_structures.join("; "),
    ]);

    await downloadExcel([headers, ...rows], `fee-defaulters-${new Date().toISOString().split("T")[0]}.xlsx`);

    toast({
      title: "Success",
      description: "Defaulter report exported successfully",
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            Overdue Fees
          </CardTitle>
          <Button onClick={exportToCSV} variant="outline" size="sm">
            <Download className="w-4 h-4 mr-2" />
            Export Excel
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Fee Structures</TableHead>
                <TableHead>Overdue since</TableHead>
                <TableHead className="text-right">Overdue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {defaulters.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    No fees are overdue
                  </TableCell>
                </TableRow>
              ) : (
                defaulters.map((defaulter, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium">{defaulter.student_id}</TableCell>
                    <TableCell>{defaulter.student_name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{defaulter.grade}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <div>{defaulter.email}</div>
                        <div className="text-muted-foreground">{defaulter.phone}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {[...new Set(defaulter.fee_structures)].map((structure, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">
                            {structure}{defaulter.fee_structures.filter((name) => name === structure).length > 1 && ` × ${defaulter.fee_structures.filter((name) => name === structure).length}`}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{dateText(defaulter.oldest_due)}</TableCell>
                    <TableCell className="text-right font-bold text-destructive">
                      ₹{defaulter.total_due.toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 flex justify-between items-center">
          <p className="text-sm text-muted-foreground">
            {defaulters.length} {defaulters.length === 1 ? "student has" : "students have"} overdue fees of {rupeeText(defaulters.reduce((sum, d) => sum + d.total_due, 0))}. Another {rupeeText(dueLater)} is unpaid but not due yet.
          </p>
          <Button variant="outline" onClick={fetchDefaulters}>
            Refresh
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
