import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FeeStructures } from "@/components/admin/fees/FeeStructures";
import { FeeAssignment } from "@/components/admin/fees/FeeAssignment";
import { DiscountManagement } from "@/components/admin/fees/DiscountManagement";
import { LateFeeConfig } from "@/components/admin/fees/LateFeeConfig";
import { PaymentRecording } from "@/components/admin/fees/PaymentRecording";
import { PaymentHistory } from "@/components/admin/fees/PaymentHistory";
import { PaymentDashboard } from "@/components/admin/fees/PaymentDashboard";
import { FeeDefaulters } from "@/components/admin/fees/FeeDefaulters";

const FeeManagement = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=admin");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=admin");
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Fee Management</h2>
          <p className="text-muted-foreground mt-1">Manage fee structures, assignments, and payments</p>
        </div>

        <Tabs defaultValue="dashboard" className="w-full">
          <TabsList className="grid w-full max-w-4xl grid-cols-4 lg:grid-cols-8">
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="payment">Record Payment</TabsTrigger>
            <TabsTrigger value="history">Payment History</TabsTrigger>
            <TabsTrigger value="defaulters">Defaulters</TabsTrigger>
            <TabsTrigger value="structures">Fee Structures</TabsTrigger>
            <TabsTrigger value="assignment">Assignment</TabsTrigger>
            <TabsTrigger value="discounts">Discounts</TabsTrigger>
            <TabsTrigger value="late-fees">Late Fees</TabsTrigger>
          </TabsList>
          <TabsContent value="dashboard" className="mt-6">
            <PaymentDashboard />
          </TabsContent>
          <TabsContent value="payment" className="mt-6">
            <PaymentRecording />
          </TabsContent>
          <TabsContent value="history" className="mt-6">
            <PaymentHistory />
          </TabsContent>
          <TabsContent value="defaulters" className="mt-6">
            <FeeDefaulters />
          </TabsContent>
          <TabsContent value="structures" className="mt-6">
            <FeeStructures />
          </TabsContent>
          <TabsContent value="assignment" className="mt-6">
            <FeeAssignment />
          </TabsContent>
          <TabsContent value="discounts" className="mt-6">
            <DiscountManagement />
          </TabsContent>
          <TabsContent value="late-fees" className="mt-6">
            <LateFeeConfig />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default FeeManagement;
