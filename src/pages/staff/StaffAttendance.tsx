import AttendanceMarking from "@/components/admin/attendance/AttendanceMarking";
import AttendanceView from "@/components/admin/attendance/AttendanceView";
import { StaffPage } from "@/components/staff/StaffPage";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const StaffAttendance = () => (
  <StaffPage area="attendance" title="Attendance" about="Mark and correct attendance for every class">
    <Tabs defaultValue="mark">
      <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
        <TabsTrigger value="mark">Mark</TabsTrigger>
        <TabsTrigger value="view">View</TabsTrigger>
      </TabsList>
      <TabsContent value="mark" className="mt-6"><Card><CardContent className="pt-6"><AttendanceMarking /></CardContent></Card></TabsContent>
      <TabsContent value="view" className="mt-6"><Card><CardContent className="pt-6"><AttendanceView /></CardContent></Card></TabsContent>
    </Tabs>
  </StaffPage>
);

export default StaffAttendance;
