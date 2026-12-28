import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CreditCard, Loader2, User, Mail, Phone } from "lucide-react";

interface Student {
  id: string;
  full_name: string;
  email: string;
  phone: string;
}

interface StudentFee {
  id: string;
  total_amount: number;
  final_amount: number;
  fee_structure_id: string;
  fee_structures: any;
}

interface Class {
  id: string;
  name: string;
  grade: string;
  section: string;
}

interface ParentInfo {
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string;
}

declare global {
  interface Window {
    Razorpay: any;
  }
}

export const OnlinePaymentGateway = () => {
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [parentInfo, setParentInfo] = useState<ParentInfo | null>(null);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [selectedFee, setSelectedFee] = useState<StudentFee | null>(null);
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRazorpayLoaded, setIsRazorpayLoaded] = useState(false);

  // Load Razorpay script
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => setIsRazorpayLoaded(true);
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, []);

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    if (selectedClass === "all") {
      fetchStudents();
    } else if (selectedClass) {
      fetchStudentsByClass(selectedClass);
    } else {
      setStudents([]);
    }
  }, [selectedClass]);

  useEffect(() => {
    if (selectedStudent) {
      fetchStudentFees(selectedStudent.id);
      fetchParentInfo(selectedStudent.id);
      setEmail(selectedStudent.email || "");
      setContact(selectedStudent.phone || "");
    } else {
      setParentInfo(null);
    }
  }, [selectedStudent]);

  const fetchClasses = async () => {
    const { data, error } = await supabase
      .from("classes")
      .select("id, name, grade, section")
      .order("grade")
      .order("name");

    if (error) {
      toast.error("Failed to load classes");
      return;
    }

    if (data) {
      setClasses(data);
    }
  };

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name, email, phone")
      .order("full_name");

    if (error) {
      toast.error("Failed to load students");
      return;
    }

    if (data) {
      setStudents(data);
    }
  };

  const fetchStudentsByClass = async (classId: string) => {
    const { data, error } = await supabase
      .from("students")
      .select(`
        id,
        full_name,
        email,
        phone,
        student_classes!inner(class_id)
      `)
      .eq("student_classes.class_id", classId)
      .order("full_name");

    if (error) {
      toast.error("Failed to load students");
      return;
    }

    if (data) {
      setStudents(data);
    }
  };

  const fetchParentInfo = async (studentId: string) => {
    const { data, error } = await supabase
      .from("parents")
      .select("full_name, email, phone, whatsapp_number")
      .eq("student_id", studentId)
      .maybeSingle();

    if (!error && data) {
      setParentInfo(data);
    } else {
      setParentInfo(null);
    }
  };

  const fetchStudentFees = async (studentId: string) => {
    const { data, error } = await supabase
      .from("student_fees")
      .select("id, total_amount, final_amount, fee_structure_id")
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

  const handlePayment = async () => {
    if (!selectedStudent || !selectedFee || !amount || !email || !contact) {
      toast.error("Please fill in all required fields");
      return;
    }

    const paymentAmount = parseFloat(amount);
    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setIsLoading(true);

    try {
      // Create Razorpay order
      const { data: orderData, error: orderError } = await supabase.functions.invoke(
        "create-razorpay-order",
        {
          body: {
            studentId: selectedStudent.id,
            studentFeeId: selectedFee.id,
            amount: paymentAmount,
            email: email,
            contact: contact,
          },
        }
      );

      if (orderError) throw orderError;

      // Open Razorpay checkout
      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "School Fee Payment",
        description: `Payment for ${selectedStudent.full_name}`,
        order_id: orderData.orderId,
        handler: async (response: any) => {
          await verifyPayment(response, orderData.transactionId);
        },
        prefill: {
          email: email,
          contact: contact,
          name: selectedStudent.full_name,
        },
        theme: {
          color: "#11305F",
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.message || "Failed to initiate payment");
    } finally {
      setIsLoading(false);
    }
  };

  const verifyPayment = async (response: any, transactionId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("verify-razorpay-payment", {
        body: {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          transactionId: transactionId,
        },
      });

      if (error) throw error;

      toast.success("Payment successful!");
      resetForm();
    } catch (error: any) {
      console.error("Verification error:", error);
      toast.error("Payment verification failed");
    }
  };

  const resetForm = () => {
    setSelectedStudent(null);
    setSelectedFee(null);
    setAmount("");
    setEmail("");
    setContact("");
  };

  return (
    <Card className="p-6">
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold mb-4">Online Payment Gateway</h3>
          <p className="text-sm text-muted-foreground">
            Process online fee payments securely through Razorpay
          </p>
        </div>

        <div className="grid gap-4">
          <div className="space-y-2">
            <Label htmlFor="class-select">Select Class</Label>
            <Select
              value={selectedClass || ""}
              onValueChange={(value) => {
                setSelectedClass(value);
                setSelectedStudent(null);
                setParentInfo(null);
                setStudentFees([]);
                setSelectedFee(null);
                setAmount("");
              }}
            >
              <SelectTrigger id="class-select">
                <SelectValue placeholder="Choose a class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Students</SelectItem>
                {classes.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.grade} - {cls.name} {cls.section && `(Section ${cls.section})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedClass && (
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
          )}

          {selectedStudent && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="pt-4">
                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-blue-700 mt-1" />
                  <div className="flex-1 space-y-3">
                    <div>
                      <h3 className="font-semibold text-lg">
                        {selectedStudent.full_name}
                      </h3>
                      {selectedClass && selectedClass !== "all" && (
                        <p className="text-sm text-muted-foreground mt-1">
                          Class: {classes.find(c => c.id === selectedClass)?.grade} - {classes.find(c => c.id === selectedClass)?.name}
                        </p>
                      )}
                      <div className="space-y-1 mt-2">
                        <div className="flex items-center gap-2 text-sm">
                          <Mail className="h-4 w-4 text-gray-500" />
                          <span>{selectedStudent.email || "Not provided"}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <Phone className="h-4 w-4 text-gray-500" />
                          <span>{selectedStudent.phone || "Not provided"}</span>
                        </div>
                      </div>
                    </div>

                    {parentInfo && (
                      <div className="border-t pt-3 space-y-1">
                        <p className="text-sm font-medium text-gray-700">
                          Parent/Guardian Information
                        </p>
                        <p className="text-sm">
                          <span className="font-medium">Name:</span> {parentInfo.full_name}
                        </p>
                        <p className="text-sm">
                          <span className="font-medium">Email:</span> {parentInfo.email || "Not provided"}
                        </p>
                        {parentInfo.phone && (
                          <p className="text-sm">
                            <span className="font-medium">Phone:</span> {parentInfo.phone}
                          </p>
                        )}
                      </div>
                    )}

                    {!parentInfo && (
                      <div className="border-t pt-3">
                        <p className="text-sm text-muted-foreground">
                          No parent information available
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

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

          <div className="space-y-2">
            <Label htmlFor="amount">Amount (₹) *</Label>
            <Input
              id="amount"
              type="number"
              step="0.01"
              placeholder="Enter amount"
              value={amount}
              readOnly
            />
            <p className="text-sm text-muted-foreground">Checkout charges the full unpaid balance, calculated securely from the saved fee and recorded payments.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              placeholder="Enter email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="contact">Contact Number *</Label>
            <Input
              id="contact"
              type="tel"
              placeholder="Enter contact number"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>

          <Button
            onClick={handlePayment}
            disabled={isLoading || !isRazorpayLoaded || !selectedStudent || !selectedFee}
            className="w-full"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <CreditCard className="mr-2 h-4 w-4" />
                Pay with Razorpay
              </>
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
};
