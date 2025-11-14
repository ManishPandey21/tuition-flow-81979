import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link as LinkIcon, Copy, Loader2, User, DollarSign } from "lucide-react";
import { format } from "date-fns";

interface Student {
  id: string;
  full_name: string;
}

interface StudentFee {
  id: string;
  final_amount: number;
  fee_structures: any;
}

interface PaymentLink {
  id: string;
  short_url: string;
  amount: number;
  description: string;
  status: string;
  expires_at: string;
  created_at: string;
  students: {
    full_name: string;
  };
}

export const PaymentLinkGenerator = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [selectedFee, setSelectedFee] = useState<StudentFee | null>(null);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [links, setLinks] = useState<PaymentLink[]>([]);

  useEffect(() => {
    fetchStudents();
    fetchPaymentLinks();
  }, []);

  useEffect(() => {
    if (selectedStudent) {
      fetchStudentFees(selectedStudent.id);
    }
  }, [selectedStudent]);

  const fetchStudents = async () => {
    // @ts-ignore - Bypassing Supabase type inference issue
    const result = await supabase
      .from("students")
      .select("id, full_name")
      .eq("status", "active")
      .order("full_name");

    if (result.error) {
      toast.error("Failed to load students");
      return;
    }

    if (result.data) {
      setStudents(result.data);
    }
  };

  const fetchStudentFees = async (studentId: string) => {
    const { data, error } = await supabase
      .from("student_fees")
      .select("id, final_amount, fee_structure_id")
      .eq("student_id", studentId);

    if (error) {
      toast.error("Failed to load student fees");
      return;
    }

    // Fetch fee structure names separately
    if (data && data.length > 0) {
      const feeStructureIds = data.map(f => f.fee_structure_id);
      const { data: feeStructures } = await supabase
        .from("fee_structures")
        .select("id, name")
        .in("id", feeStructureIds);

      const mappedData = data.map(fee => ({
        ...fee,
        fee_structures: feeStructures?.find(fs => fs.id === fee.fee_structure_id) || { name: "Unknown" }
      }));

      setStudentFees(mappedData);
    } else {
      setStudentFees([]);
    }
  };

  const fetchPaymentLinks = async () => {
    const { data, error } = await supabase
      .from("payment_links")
      .select(`
        id,
        short_url,
        amount,
        description,
        status,
        expires_at,
        created_at,
        students (full_name)
      `)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      toast.error("Failed to load payment links");
      return;
    }

    setLinks(data || []);
  };

  const handleGenerateLink = async () => {
    if (!selectedStudent || !selectedFee || !amount) {
      toast.error("Please fill in all required fields");
      return;
    }

    const linkAmount = parseFloat(amount);
    if (isNaN(linkAmount) || linkAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("create-payment-link", {
        body: {
          studentId: selectedStudent.id,
          studentFeeId: selectedFee.id,
          amount: linkAmount,
          description: description || `Fee payment for ${selectedStudent.full_name}`,
          expiresAt: expiresAt || null,
        },
      });

      if (error) throw error;

      toast.success("Payment link generated successfully!");
      resetForm();
      fetchPaymentLinks();
    } catch (error: any) {
      console.error("Link generation error:", error);
      toast.error(error.message || "Failed to generate payment link");
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success("Link copied to clipboard!");
  };

  const resetForm = () => {
    setSelectedStudent(null);
    setSelectedFee(null);
    setAmount("");
    setDescription("");
    setExpiresAt("");
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold mb-4">Generate Payment Link</h3>
            <p className="text-sm text-muted-foreground">
              Create shareable payment links for fee reminders
            </p>
          </div>

          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="student">Select Student *</Label>
              <Select
                value={selectedStudent?.id}
                onValueChange={(value) => {
                  const student = students.find((s) => s.id === value);
                  setSelectedStudent(student || null);
                }}
              >
                <SelectTrigger id="student">
                  <SelectValue placeholder="Choose a student" />
                </SelectTrigger>
                <SelectContent>
                  {students.map((student) => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedStudent && studentFees.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="fee">Select Fee *</Label>
                <Select
                  value={selectedFee?.id}
                  onValueChange={(value) => {
                    const fee = studentFees.find((f) => f.id === value);
                    setSelectedFee(fee || null);
                    if (fee) {
                      setAmount(fee.final_amount.toString());
                    }
                  }}
                >
                  <SelectTrigger id="fee">
                    <SelectValue placeholder="Choose a fee" />
                  </SelectTrigger>
                  <SelectContent>
                    {studentFees.map((fee) => (
                      <SelectItem key={fee.id} value={fee.id}>
                        {fee.fee_structures.name} - ₹{fee.final_amount}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            )}

            {selectedStudent && selectedFee && (
              <Card className="bg-muted/50 border-primary/20">
                <CardContent className="pt-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <User className="h-5 w-5 text-primary" />
                      <div>
                        <p className="text-sm text-muted-foreground">Student</p>
                        <p className="font-semibold">{selectedStudent.full_name}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <DollarSign className="h-5 w-5 text-primary" />
                      <div>
                        <p className="text-sm text-muted-foreground">Fee</p>
                        <p className="font-semibold">{selectedFee.fee_structures?.name || "Unknown"}</p>
                        <p className="text-sm text-muted-foreground">₹{selectedFee.final_amount.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="space-y-2">
              <Label htmlFor="amount">Amount (₹) *</Label>
              <Input
                id="amount"
                type="number"
                step="0.01"
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Enter description (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expires">Expires At (optional)</Label>
              <Input
                id="expires"
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>

            <Button
              onClick={handleGenerateLink}
              disabled={isLoading || !selectedStudent || !selectedFee}
              className="w-full"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <LinkIcon className="mr-2 h-4 w-4" />
                  Generate Payment Link
                </>
              )}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Recent Payment Links</h3>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Link</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {links.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No payment links found
                  </TableCell>
                </TableRow>
              ) : (
                links.map((link) => (
                  <TableRow key={link.id}>
                    <TableCell>{link.students.full_name}</TableCell>
                    <TableCell>₹{link.amount}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          link.status === "active"
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {link.status}
                      </span>
                    </TableCell>
                    <TableCell>{format(new Date(link.created_at), "PPp")}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => copyToClipboard(link.short_url)}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
