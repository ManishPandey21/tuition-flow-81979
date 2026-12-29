import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, IndianRupee, UserCog, UserPlus, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type StaffArea = "fees" | "students" | "registrations" | "attendance";
export type StaffAccount = Tables<"staff_members">;

/** The areas an administrator can give a staff account. The database function `staff_can` enforces each one. */
export const STAFF_AREAS: { area: StaffArea; label: string; about: string; path: string; icon: LucideIcon }[] = [
  { area: "fees", label: "Fees", about: "Record payments, print receipts and see what is overdue", path: "/staff/fees", icon: IndianRupee },
  { area: "students", label: "Students", about: "Correct contact details and emergency contacts", path: "/staff/students", icon: UserCog },
  { area: "registrations", label: "Registrations", about: "Check, approve or reject new registrations", path: "/staff/registrations", icon: UserPlus },
  { area: "attendance", label: "Attendance", about: "Mark and correct attendance for every class", path: "/staff/attendance", icon: ClipboardCheck },
];

/** The signed-in person's own staff account, or null when they have none. */
export const useStaffAccount = (enabled = true) => useQuery({
  queryKey: ["staff-account"],
  queryFn: async (): Promise<StaffAccount | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const { data, error } = await supabase.from("staff_members").select("*").eq("user_id", session.user.id).maybeSingle();
    if (error) throw error;
    return data;
  },
  enabled,
});
