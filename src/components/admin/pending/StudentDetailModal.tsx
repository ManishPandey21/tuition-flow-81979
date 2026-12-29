import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StudentRegistration } from "@/types/studentRegistration";
import { useProfilePhoto } from "@/hooks/useProfilePhoto";
import { usePortalRole } from "@/components/RequireRole";

interface StudentDetailModalProps {
  student: StudentRegistration | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const StudentDetailModal = ({ student, open, onOpenChange }: StudentDetailModalProps) => {
  const photoUrl = useProfilePhoto(open ? student?.profilePhotoUrl : null);
  // The server leaves health details out for staff, so an empty line would mislead them.
  const isStaff = usePortalRole() === "staff";
  if (!student) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Student Registration Details</DialogTitle>
          <DialogDescription>Full information submitted by the student.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-4 items-center">
          <Avatar className="h-16 w-16">
            <AvatarImage src={photoUrl} />
            <AvatarFallback>{student.firstName?.[0]}{student.lastName?.[0]}</AvatarFallback>
          </Avatar>
          <div>
            <h3 className="text-lg font-semibold">{student.firstName} {student.lastName}</h3>
            <p className="text-muted-foreground text-sm">{student.email}</p>
          </div>
        </div>

        <Separator />

        <div className="grid md:grid-cols-2 gap-4">
          <Section title="Personal">
            <Field label="Name" value={`${student.firstName} ${student.middleName || ""} ${student.lastName}`.trim()} />
            <Field label="Date of Birth" value={student.dateOfBirth} />
            <Field label="Gender" value={student.gender} />
            {!isStaff && <Field label="Blood Group" value={student.bloodGroup} />}
          </Section>
          <Section title="Contact">
            <Field label="Phone" value={student.phoneNumber} />
            <Field label="Alternate Phone" value={student.alternatePhoneNumber} />
            <Field label="Address" value={`${student.addressLine1}, ${student.city}, ${student.state} ${student.postalCode}, ${student.country}`} />
            <Field label="Emergency Contact" value={`${student.emergencyContactName} (${student.emergencyContactNumber})`} />
          </Section>
          <Section title="Academic">
            <Field label="School" value={student.schoolName} />
            <Field label="Grade" value={student.grade} />
            <Field label="Board" value={student.board} />
            <Field label="Academic Year" value={student.academicYear} />
            <Field label="Roll Number" value={student.rollNumber} />
            <Field label="Previous School" value={student.previousSchool} />
          </Section>
          <Section title="Parent / Guardian">
            <Field label="Parent Name" value={student.parentName} />
            <Field label="Relationship" value={student.parentRelationship} />
            <Field label="Parent Email" value={student.parentEmail} />
            <Field label="Parent Phone" value={student.parentPhone} />
            <Field label="Occupation" value={student.occupation} />
          </Section>
          {!isStaff && <Section title="Special Notes">
            <Field label="Medical Conditions" value={student.medicalConditions} />
            <Field label="Special Requirements" value={student.specialRequirements} />
          </Section>}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-2">
    <h4 className="font-semibold text-foreground">{title}</h4>
    <div className="space-y-1 text-sm text-muted-foreground">{children}</div>
  </div>
);

const Field = ({ label, value }: { label: string; value?: string | null }) => (
  <p>
    <span className="font-medium text-foreground">{label}: </span>
    <span>{value || "-"}</span>
  </p>
);
