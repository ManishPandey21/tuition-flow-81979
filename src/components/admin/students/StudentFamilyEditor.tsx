import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Save } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Student = Tables<"students">;
type Parent = Tables<"parents">;
export function StudentFamilyEditor({ studentId, onClose, onSaved, contactsOnly = false }: { studentId: string; contactsOnly?: boolean; onClose: () => void; onSaved: () => void }) {
  const [student, setStudent] = useState<Student | null>(null);
  const [parents, setParents] = useState<Parent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cache = useQueryClient();
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("students").select("*").eq("id", studentId).single(),
      supabase.from("parents").select("*").eq("student_id", studentId).order("created_at"),
    ]).then(([s, p]) => {
      if (!active) return;
      if (s.error || p.error) setError("Unable to load student and parent details.");
      else { setStudent(s.data); setParents(p.data ?? []); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [studentId]);
  const save = async (parent?: Parent) => {
    if (!student) return;
    const record = parent ?? student;
    const normalized = (record.phone ?? "").replace(/[\s()-]/g, "");
    const phone = /^\d{10}$/.test(normalized) ? `+91${normalized}` : normalized;
    if (!record.full_name.trim() || (phone && !/^\+[1-9]\d{9,14}$/.test(phone))) {
      setError("Enter a name and a valid contact number, including country code."); return;
    }
    setBusy(true); setError("");
    try {
      const common = { full_name: record.full_name.trim(), phone: phone || null, notification_email: record.notification_email?.trim() || null };
      const result = parent
        ? await supabase.from("parents").update({ ...common, whatsapp_number: parent.whatsapp_number?.trim() || null }).eq("id", parent.id).eq("student_id", studentId).select("id").single()
        : await supabase.from("students").update({ ...common, date_of_birth: student.date_of_birth || null, address: student.address?.trim() || null, ...(contactsOnly ? {} : { grade: student.grade?.trim() || null, board: student.board?.trim() || null }) }).eq("id", studentId).select("id").single();
      if (result.error) throw result.error;
      await cache.invalidateQueries();
      onSaved();
      toast({ title: parent ? "Parent details saved" : "Student details saved" });
    } catch { setError("Unable to save details. Check the details and try again."); }
    finally { setBusy(false); }
  };
  const field = (id: string, label: string, value: string | null, change: (v: string) => void, type = "text", required = false) => <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} value={value ?? ""} onChange={e => change(e.target.value)} type={type} required={required} maxLength={type === "email" ? 254 : 500} disabled={busy} /></div>;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Edit student & parents</DialogTitle><DialogDescription>Sign-in email addresses remain unchanged.</DialogDescription></DialogHeader>
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    {loading ? <Loader2 className="animate-spin" aria-label="Loading family details" /> : student && <Tabs defaultValue="student"><TabsList><TabsTrigger value="student">Student details</TabsTrigger><TabsTrigger value="parents">Parent details ({parents.length})</TabsTrigger></TabsList>
      <TabsContent value="student"><form className="space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}><div className="grid gap-4 sm:grid-cols-2">
        {field("edit-student-name", "Student name", student.full_name, v => setStudent({ ...student, full_name: v }), "text", true)}
        {field("edit-student-phone", "Student contact number", student.phone, v => setStudent({ ...student, phone: v }), "tel")}
        {field("edit-student-notify", "Student notification email", student.notification_email, v => setStudent({ ...student, notification_email: v }), "email")}
        {field("edit-student-dob", "Date of birth", student.date_of_birth, v => setStudent({ ...student, date_of_birth: v }), "date")}
        {!contactsOnly && field("edit-student-grade", "Grade", student.grade, v => setStudent({ ...student, grade: v }))}
        {!contactsOnly && field("edit-student-board", "Board", student.board, v => setStudent({ ...student, board: v }))}
      </div>{field("edit-student-address", "Address", student.address, v => setStudent({ ...student, address: v }))}<Button disabled={busy} type="submit"><Save className="h-4 w-4 mr-2" />Save Student Details</Button></form></TabsContent>
      <TabsContent value="parents" className="space-y-6">{!parents.length && <p className="text-muted-foreground">No linked parent records found.</p>}{parents.map(parent => {
        const update = (key: keyof Parent, value: string) => setParents(current => current.map(p => p.id === parent.id ? { ...p, [key]: value } : p));
        return <form key={parent.id} className="space-y-4 border-b pb-6" onSubmit={e => { e.preventDefault(); void save(parent); }}><h3 className="font-semibold">{parent.full_name}</h3><div className="grid gap-4 sm:grid-cols-2">
          {field(`parent-name-${parent.id}`, "Parent name", parent.full_name, v => update("full_name", v), "text", true)}
          {field(`parent-phone-${parent.id}`, "Parent contact number", parent.phone, v => update("phone", v), "tel")}
          {field(`parent-notify-${parent.id}`, "Parent notification email", parent.notification_email, v => update("notification_email", v), "email")}
          {field(`parent-whatsapp-${parent.id}`, "WhatsApp number", parent.whatsapp_number, v => update("whatsapp_number", v), "tel")}
        </div><Button type="submit" disabled={busy}><Save className="h-4 w-4 mr-2" />Save Parent Details</Button></form>;
      })}</TabsContent></Tabs>}
    <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button>
  </DialogContent></Dialog>;
}