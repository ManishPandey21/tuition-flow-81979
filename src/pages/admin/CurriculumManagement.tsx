import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, BookOpen } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SubjectManager from "@/components/admin/curriculum/SubjectManager";
import TopicManager from "@/components/admin/curriculum/TopicManager";

const CurriculumManagement = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard/admin")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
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
    </div>
  );
};

export default CurriculumManagement;
