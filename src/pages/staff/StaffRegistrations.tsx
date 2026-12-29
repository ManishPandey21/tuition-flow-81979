import { PendingApprovalsPage } from "@/components/admin/pending/PendingApprovalsPage";
import { StaffPage } from "@/components/staff/StaffPage";

const StaffRegistrations = () => (
  <StaffPage area="registrations" title="Registrations" about="Check, approve or reject new registrations">
    <PendingApprovalsPage />
  </StaffPage>
);

export default StaffRegistrations;
