import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, RefreshCw, Receipt } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";

type Student = { id: string; full_name: string; monthly_fee: number | null; monthly_billing_start: string | null };
type Charge = { id: string; billing_month: string | null; final_amount: number; student: { full_name: string } | null; fee_payments: { amount: number }[] };
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);
const outstanding = (charge: Charge) => Math.max(0, Number(charge.final_amount) - charge.fee_payments.reduce((sum, payment) => sum + Number(payment.amount), 0));
const monthLabel = (value: string | null) => value ? format(new Date(`${value}T12:00:00`), "MMMM yyyy") : "—";

export function MonthlyCharges() {
  const [students, setStudents] = useState<Student[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("pending");
  const [editing, setEditing] = useState<Student | null>(null);
  const [feeAmount, setFeeAmount] = useState("");
  const [settling, setSettling] = useState<Charge | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const studentRows: Student[] = [];
      const chargeRows: Charge[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("students").select("id, full_name, monthly_fee, monthly_billing_start")
          .eq("enrollment_status", "active").order("full_name").order("id").range(offset, offset + 999);
        if (error) throw error;
        studentRows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("student_fees")
          .select("id, billing_month, final_amount, student:students(full_name), fee_payments(amount)")
          .not("billing_month", "is", null).order("billing_month", { ascending: false }).order("id").range(offset, offset + 999);
        if (error) throw error;
        chargeRows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      setStudents(studentRows);
      setCharges(chargeRows);
    } catch (error) {
      toast({ title: "Could not load monthly fees", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const saveFee = async () => {
    if (!editing || saving) return;
    const amount = Number(feeAmount);
    if (!feeAmount.trim() || !Number.isFinite(amount) || amount < 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) {
      toast({ title: "Enter a valid monthly fee", description: "Use a non-negative amount with at most two decimal places.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from("students").update({ monthly_fee: amount }).eq("id", editing.id).select("id").single();
      if (error) throw error;
      toast({ title: "Monthly fee saved", description: "Future charges will use this amount; existing charges are unchanged." });
      setEditing(null);
      await load();
    } catch (error) {
      toast({ title: "Could not save monthly fee", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const recordPayment = async () => {
    if (!settling || saving) return;
    const amount = Number(paymentAmount);
    if (!paymentAmount.trim() || !Number.isFinite(amount) || amount <= 0 || amount > outstanding(settling)) {
      toast({ title: "Invalid payment", description: "Enter a positive amount no greater than the outstanding balance.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc("record_student_fee_payment", {
        p_student_fee_id: settling.id, p_amount: amount, p_payment_method: method, p_transaction_id: reference,
      });
      if (error) throw error;
      toast({ title: "Payment recorded" });
      setSettling(null);
      await load();
    } catch (error) {
      toast({ title: "Could not record payment", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const query = search.toLowerCase();
  const filteredCharges = charges.filter(charge => (charge.student?.full_name || "").toLowerCase().includes(query)
    && (status === "all" || (status === "pending" ? outstanding(charge) > 0 : outstanding(charge) === 0)));

  return <div className="space-y-8">
    <div className="flex items-center justify-between gap-4">
      <h3 className="text-lg font-semibold">Monthly Fees</h3>
      <Button variant="outline" size="icon" aria-label="Refresh monthly fees" title="Refresh monthly fees" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    <div className="flex flex-wrap gap-3">
      <Input aria-label="Search monthly fees" placeholder="Search student name" value={search} onChange={event => setSearch(event.target.value)} className="max-w-sm" />
      <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-44" aria-label="Charge status"><SelectValue /></SelectTrigger><SelectContent>
        <SelectItem value="pending">Pending charges</SelectItem><SelectItem value="settled">Settled charges</SelectItem><SelectItem value="all">All charges</SelectItem>
      </SelectContent></Select>
    </div>
    <section className="space-y-3">
      <h4 className="font-semibold">Monthly Charges</h4>
      <Table><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Month</TableHead><TableHead>Fee</TableHead><TableHead>Outstanding</TableHead><TableHead>Status</TableHead><TableHead>Payment</TableHead></TableRow></TableHeader>
        <TableBody>{filteredCharges.map(charge => <TableRow key={charge.id}>
          <TableCell>{charge.student?.full_name || "Student"}</TableCell><TableCell>{monthLabel(charge.billing_month)}</TableCell>
          <TableCell>{money(charge.final_amount)}</TableCell><TableCell>{money(outstanding(charge))}</TableCell>
          <TableCell><Badge variant={outstanding(charge) ? "outline" : "secondary"}>{outstanding(charge) === 0 ? "Settled" : outstanding(charge) < charge.final_amount ? "Part-paid" : "Pending"}</Badge></TableCell>
          <TableCell>{outstanding(charge) > 0 && <Button variant="outline" size="sm" onClick={() => { setSettling(charge); setPaymentAmount(outstanding(charge).toFixed(2)); setMethod("cash"); setReference(""); }}><Receipt className="mr-2 h-4 w-4" />Record payment</Button>}</TableCell>
        </TableRow>)}{filteredCharges.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">{loading ? "Loading…" : "No monthly charges"}</TableCell></TableRow>}</TableBody>
      </Table>
    </section>
    <section className="space-y-3">
      <h4 className="font-semibold">Active Student Monthly Fees</h4>
      <Table><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Monthly fee</TableHead><TableHead>Billing starts</TableHead><TableHead>Edit</TableHead></TableRow></TableHeader>
        <TableBody>{students.filter(student => student.full_name.toLowerCase().includes(query)).map(student => <TableRow key={student.id}>
          <TableCell>{student.full_name}</TableCell><TableCell>{student.monthly_fee == null ? "Not set" : money(student.monthly_fee)}</TableCell><TableCell>{monthLabel(student.monthly_billing_start)}</TableCell>
          <TableCell><Button variant="ghost" size="icon" aria-label={`Edit monthly fee for ${student.full_name}`} title="Edit monthly fee" onClick={() => { setEditing(student); setFeeAmount(student.monthly_fee == null ? "" : String(student.monthly_fee)); }}><Pencil className="h-4 w-4" /></Button></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </section>
    <Dialog open={Boolean(editing)} onOpenChange={open => { if (!open && !saving) setEditing(null); }}><DialogContent><DialogHeader><DialogTitle>Monthly Fee — {editing?.full_name}</DialogTitle></DialogHeader>
      <Label htmlFor="monthly-fee">Monthly fee (₹)</Label><Input id="monthly-fee" type="number" min="0" step="0.01" value={feeAmount} onChange={event => setFeeAmount(event.target.value)} />
      <Button onClick={() => void saveFee()} disabled={saving}>{saving ? "Saving…" : "Save monthly fee"}</Button>
    </DialogContent></Dialog>
    <Dialog open={Boolean(settling)} onOpenChange={open => { if (!open && !saving) setSettling(null); }}><DialogContent><DialogHeader><DialogTitle>Record Monthly Payment</DialogTitle></DialogHeader>
      <p>{settling?.student?.full_name} · {monthLabel(settling?.billing_month || null)}</p>
      <Label htmlFor="monthly-payment">Payment amount (₹)</Label><Input id="monthly-payment" type="number" min="0.01" step="0.01" value={paymentAmount} onChange={event => setPaymentAmount(event.target.value)} />
      <Label>Payment method</Label><Select value={method} onValueChange={setMethod}><SelectTrigger aria-label="Monthly payment method"><SelectValue /></SelectTrigger><SelectContent>
        <SelectItem value="cash">Cash</SelectItem><SelectItem value="check">Check</SelectItem><SelectItem value="bank_transfer">Bank transfer</SelectItem><SelectItem value="upi">UPI</SelectItem><SelectItem value="card">Card</SelectItem>
      </SelectContent></Select>
      <Label htmlFor="monthly-reference">Reference (optional)</Label><Input id="monthly-reference" value={reference} onChange={event => setReference(event.target.value)} />
      <Button onClick={() => void recordPayment()} disabled={saving}>{saving ? "Recording…" : "Record payment"}</Button>
    </DialogContent></Dialog>
  </div>;
}