import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { ClassTopics } from "@/components/progress/ClassTopics";
import { EarlyWarnings } from "@/components/progress/EarlyWarnings";
import { TopicProgress } from "@/components/progress/TopicProgress";
import { usePortalRole } from "@/components/RequireRole";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/hooks/useCurrentUser";

/** For staff: who may need help, and with which topics. */
const StudentProgress = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const [student, setStudent] = useState<{ id: string; name: string }>();
  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Student Progress</h1>
          <p className="mt-2 text-muted-foreground">Who may need help, and with which topics. Families do not see this page.</p>
        </div>
        <Tabs defaultValue="warnings">
          <TabsList>
            <TabsTrigger value="warnings">Early warnings</TabsTrigger>
            <TabsTrigger value="topics">Topics by class</TabsTrigger>
          </TabsList>
          <TabsContent value="warnings" className="mt-6"><EarlyWarnings onTopics={setStudent} /></TabsContent>
          <TabsContent value="topics" className="mt-6"><ClassTopics onTopics={setStudent} /></TabsContent>
        </Tabs>
      </div>
      <Dialog open={Boolean(student)} onOpenChange={(open) => { if (!open) setStudent(undefined); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{student?.name}</DialogTitle>
            <DialogDescription>Topic by topic, weakest first</DialogDescription>
          </DialogHeader>
          <TopicProgress studentId={student?.id} />
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default StudentProgress;
