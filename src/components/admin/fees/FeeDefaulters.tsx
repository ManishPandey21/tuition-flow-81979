import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Download } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Defaulter = {
  student_id: string;
  student_name: string;
  grade: string;
  email: string;
  phone: string;
  total_due: number;
  fee_structures: string[];
};

export const FeeDefaulters = () => {
  const [defaulters, setDefaulters] = useState<Defaulter[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDefaulters();
  }, []);

  const fetchDefaulters = async () => {
    try {
      // Get all student fees
      const { data: studentFees } = await supabase
        .from("student_fees")
        .select(`
          id,
          student_id,
          final_amount,
          student:students(student_id, full_name, grade, email, phone),
          fee_structure:fee_structures(name)
        `);

      if (!studentFees) {
        setIsLoading(false);
        return;
      }

      // Get all payments
      const { data: payments } = await supabase
        .from("fee_payments")
        .select("student_fee_id, amount");

      const paymentsByFee = (payments || []).reduce((acc, payment) => {
        if (!acc[payment.student_fee_id]) {
          acc[payment.student_fee_id] = 0;
        }
        acc[payment.student_fee_id] += parseFloat(payment.amount.toString());
        return acc;
      }, {} as { [key: string]: number });

      // Calculate defaulters
      const defaulterMap = new Map<string, Defaulter>();

      studentFees.forEach((fee) => {
        const paid = paymentsByFee[fee.id] || 0;
        const outstanding = parseFloat(fee.final_amount.toString()) - paid;

        if (outstanding > 0 && fee.student) {
          const studentId = fee.student_id;
          if (defaulterMap.has(studentId)) {
            const existing = defaulterMap.get(studentId)!;
            existing.total_due += outstanding;
            existing.fee_structures.push(fee.fee_structure?.name || "Unknown");
          } else {
            defaulterMap.set(studentId, {
              student_id: fee.student.student_id,
              student_name: fee.student.full_name,
              grade: fee.student.grade || "N/A",
              email: fee.student.email,
              phone: fee.student.phone || "N/A",
              total_due: outstanding,
              fee_structures: [fee.fee_structure?.name || "Unknown"],
            });
          }
        }
      });

      const defaultersList = Array.from(defaulterMap.values()).sort(
        (a, b) => b.total_due - a.total_due
      );

      setDefaulters(defaultersList);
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

  const exportToCSV = () => {
    const headers = ["Student ID", "Name", "Grade", "Email", "Phone", "Outstanding Amount", "Fee Structures"];
    const rows = defaulters.map((d) => [
      d.student_id,
      d.student_name,
      d.grade,
      d.email,
      d.phone,
      d.total_due.toFixed(2),
      d.fee_structures.join("; "),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fee-defaulters-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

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
            Fee Defaulters Report
          </CardTitle>
          <Button onClick={exportToCSV} variant="outline" size="sm">
            <Download className="w-4 h-4 mr-2" />
            Export CSV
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
                <TableHead className="text-right">Outstanding</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {defaulters.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No fee defaulters found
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
                        {defaulter.fee_structures.map((structure, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">
                            {structure}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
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
            Total Defaulters: {defaulters.length} | Total Outstanding: ₹
            {defaulters.reduce((sum, d) => sum + d.total_due, 0).toFixed(2)}
          </p>
          <Button variant="outline" onClick={fetchDefaulters}>
            Refresh
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
