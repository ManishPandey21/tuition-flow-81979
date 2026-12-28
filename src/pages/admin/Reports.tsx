import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import FinancialReports from "@/components/reports/FinancialReports";
import AcademicReports from "@/components/reports/AcademicReports";
import AdministrativeReports from "@/components/reports/AdministrativeReports";
import ReportBuilder from "@/components/reports/ReportBuilder";
import ScheduledReports from "@/components/reports/ScheduledReports";

const TABS = [["all", "All Reports"], ["scheduled", "Scheduled Emails"], ["financial", "Fee Charts"], ["academic", "Learning Charts"], ["administrative", "Enrolment Charts"]];

const Reports = () => {
  const user = useCurrentUser();
  const [activeTab, setActiveTab] = useState("all");

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
            <p className="text-muted-foreground mt-2">
              Download, print or email any report, or see the figures as charts
            </p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-5">
            {TABS.map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="all" className="space-y-4">
            <ReportBuilder />
          </TabsContent>

          <TabsContent value="scheduled" className="space-y-4">
            <ScheduledReports />
          </TabsContent>

          <TabsContent value="financial" className="space-y-4">
            <FinancialReports />
          </TabsContent>

          <TabsContent value="academic" className="space-y-4">
            <AcademicReports />
          </TabsContent>

          <TabsContent value="administrative" className="space-y-4">
            <AdministrativeReports />
          </TabsContent>

        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Reports;
