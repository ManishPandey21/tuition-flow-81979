import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BookOpen } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import SubjectManager from "@/components/admin/curriculum/SubjectManager";
import TopicManager from "@/components/admin/curriculum/TopicManager";

const CurriculumManagement = () => {
  const user = useCurrentUser();

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <BookOpen className="h-8 w-8 text-primary" />
              <div>
                <h1 className="text-3xl font-bold">Curriculum Management</h1>
                <p className="text-muted-foreground">
                  Manage subjects and topics for different boards and grades
                </p>
              </div>
            </div>
          </div>
        </div>

        <Tabs defaultValue="subjects" className="w-full">
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="subjects">Manage Subjects</TabsTrigger>
            <TabsTrigger value="topics">Manage Topics</TabsTrigger>
          </TabsList>

          <TabsContent value="subjects" className="mt-6">
            <SubjectManager />
          </TabsContent>

          <TabsContent value="topics" className="mt-6">
            <TopicManager />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default CurriculumManagement;
