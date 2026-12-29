import { StudentList } from "@/components/admin/students/StudentList";
import { StaffPage } from "@/components/staff/StaffPage";

const StaffStudents = () => (
  <StaffPage area="students" title="Students" about="Correct contact details and emergency contacts">
    <StudentList contactsOnly />
  </StaffPage>
);

export default StaffStudents;
