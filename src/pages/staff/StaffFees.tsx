import { FeeDefaulters } from "@/components/admin/fees/FeeDefaulters";
import { PaymentHistory } from "@/components/admin/fees/PaymentHistory";
import { PaymentRecording } from "@/components/admin/fees/PaymentRecording";
import { StaffPage } from "@/components/staff/StaffPage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const StaffFees = () => (
  <StaffPage area="fees" title="Fees" about="Record payments, print receipts and see what is overdue">
    <Tabs defaultValue="payment">
      <TabsList className="grid h-auto w-full max-w-xl grid-cols-3">
        <TabsTrigger value="payment">Record Payment</TabsTrigger>
        <TabsTrigger value="history">Receipts</TabsTrigger>
        <TabsTrigger value="overdue">Overdue</TabsTrigger>
      </TabsList>
      <TabsContent value="payment" className="mt-6"><PaymentRecording /></TabsContent>
      <TabsContent value="history" className="mt-6"><PaymentHistory /></TabsContent>
      <TabsContent value="overdue" className="mt-6"><FeeDefaulters /></TabsContent>
    </Tabs>
  </StaffPage>
);

export default StaffFees;
