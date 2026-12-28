import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { IndianRupee, GraduationCap, Users } from "lucide-react";
import FinancialReports from "@/components/reports/FinancialReports";
import AcademicReports from "@/components/reports/AcademicReports";
import AdministrativeReports from "@/components/reports/AdministrativeReports";

const Reports = () => {
  const user = useCurrentUser();
  const [activeTab, setActiveTab] = useState("financial");

  const reportCategories = [
    {
      id: 'financial',
      title: 'Financial Reports',
      description: 'Fee collection, revenue, and outstanding payments',
      icon: IndianRupee
    },
    {
      id: 'academic',
      title: 'Academic Reports',
      description: 'Performance, attendance, and test results',
      icon: GraduationCap
    },
    {
      id: 'administrative',
      title: 'Administrative Reports',
      description: 'Enrollment, teacher performance, and operations',
      icon: Users
    }
  ];

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
            <p className="text-muted-foreground mt-2">
              View figures and export them to Excel
            </p>
          </div>
        </div>

        {/* Report Categories */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid h-auto w-full grid-cols-3">
            {reportCategories.map(category => (
              <TabsTrigger key={category.id} value={category.id}>
                {category.title.split(' ')[0]}
              </TabsTrigger>
            ))}
          </TabsList>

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
