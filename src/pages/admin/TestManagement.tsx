import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import TestCreation from "@/components/admin/tests/TestCreation";
import QuestionBank from "@/components/admin/tests/QuestionBank";
import TestList from "@/components/admin/tests/TestList";
import TestTemplates from "@/components/admin/tests/TestTemplates";
import AITestGeneration from "@/components/admin/tests/AITestGeneration";

const TestManagement = () => {
  const [activeTab, setActiveTab] = useState("tests");
  const navigate = useNavigate();

  return (
    <div className="min-h-screen">
      {/* Navbar */}
      <div className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-6 py-4">
          <Button
            onClick={() => navigate("/dashboard/admin")}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Test Management</h1>
          <p className="text-muted-foreground mt-2">
            Create and manage tests, questions, and templates
          </p>
        </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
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
                View and manage all created tests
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
    </div>
  );
};

export default TestManagement;