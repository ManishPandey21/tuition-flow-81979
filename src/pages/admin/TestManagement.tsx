import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import TestCreation from "@/components/admin/tests/TestCreation";
import QuestionBank from "@/components/admin/tests/QuestionBank";
import TestList from "@/components/admin/tests/TestList";
import TestTemplates from "@/components/admin/tests/TestTemplates";
import AITestGeneration from "@/components/admin/tests/AITestGeneration";

const TestManagement = () => {
  const [activeTab, setActiveTab] = useState("tests");
  const user = useCurrentUser();
  const role = usePortalRole();

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Test Management</h1>
          <p className="text-muted-foreground mt-2">
            Create and manage tests, questions, and templates
          </p>
        </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
          <TabsTrigger value="tests">Tests</TabsTrigger>
          <TabsTrigger value="create">Create Test</TabsTrigger>
          <TabsTrigger value="ai-generate">AI Generate</TabsTrigger>
          <TabsTrigger value="questions">Question Bank</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="tests" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>All Tests</CardTitle>
              <CardDescription>
                {role === "admin" ? "View and manage all created tests" : "Tests you made, and tests for the classes you teach"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TestList />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="create" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Create New Test</CardTitle>
              <CardDescription>
                Build a test by adding questions from the question bank
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TestCreation />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ai-generate" className="space-y-4">
          <AITestGeneration />
        </TabsContent>

        <TabsContent value="questions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Question Bank</CardTitle>
              <CardDescription>
                Manage your collection of questions by subject and topic
              </CardDescription>
            </CardHeader>
            <CardContent>
              <QuestionBank />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Test Templates</CardTitle>
              <CardDescription>
                Create and manage reusable test templates
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TestTemplates />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default TestManagement;