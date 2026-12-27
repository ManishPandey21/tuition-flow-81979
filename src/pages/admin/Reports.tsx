import { useState } from "react";
import { useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import { 
  DollarSign, 
  GraduationCap, 
  BarChart3, 
  FileText, 
  Download, 
  Calendar,
  TrendingUp,
  Users,
  Plus,
  Clock
} from "lucide-react";
import FinancialReports from "@/components/reports/FinancialReports";
import AcademicReports from "@/components/reports/AcademicReports";
import AdministrativeReports from "@/components/reports/AdministrativeReports";
import CustomReportBuilder from "@/components/reports/CustomReportBuilder";
import ScheduledReports from "@/components/reports/ScheduledReports";

const Reports = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState("financial");

  // Fetch saved reports
  const { data: savedReports = [] } = useQuery({
    queryKey: ['report-configurations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('report_configurations')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    }
  });

  const reportCategories = [
    {
      id: 'financial',
      title: 'Financial Reports',
      description: 'Fee collection, revenue, and outstanding payments',
      icon: DollarSign,
      color: 'from-green-500 to-teal-600'
    },
    {
      id: 'academic',
      title: 'Academic Reports',
      description: 'Performance, attendance, and test results',
      icon: GraduationCap,
      color: 'from-blue-500 to-indigo-600'
    },
    {
      id: 'administrative',
      title: 'Administrative Reports',
      description: 'Enrollment, teacher performance, and operations',
      icon: Users,
      color: 'from-purple-500 to-pink-600'
    },
    {
      id: 'custom',
      title: 'Custom Reports',
      description: 'Build your own custom reports',
      icon: FileText,
      color: 'from-orange-500 to-red-600'
    },
    {
      id: 'scheduled',
      title: 'Scheduled Reports',
      description: 'Automated and recurring reports',
      icon: Clock,
      color: 'from-cyan-500 to-blue-600'
    }
  ];

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Reports & Analytics</h1>
            <p className="text-muted-foreground mt-2">
              Generate comprehensive reports and export data
            </p>
          </div>
          <Button onClick={() => setActiveTab('custom')}>
            <Plus className="w-4 h-4 mr-2" />
            New Report
          </Button>
        </div>

        {/* Quick Stats */}
        <div className="grid md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Saved Reports</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{savedReports.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Scheduled Reports</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {savedReports.filter(r => r.report_type === 'scheduled').length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">This Month</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">24</div>
              <p className="text-xs text-muted-foreground">Reports generated</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Export Count</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">156</div>
              <p className="text-xs text-muted-foreground">Total exports</p>
            </CardContent>
          </Card>
        </div>

        {/* Report Categories */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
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

          <TabsContent value="custom" className="space-y-4">
            <CustomReportBuilder />
          </TabsContent>

          <TabsContent value="scheduled" className="space-y-4">
            <ScheduledReports />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Reports;
