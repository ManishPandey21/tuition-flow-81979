import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Mail, Phone, MapPin, Calendar, GraduationCap } from "lucide-react";
import { AcademicHistory } from "@/components/admin/students/AcademicHistory";
import { EmergencyContacts } from "@/components/admin/students/EmergencyContacts";
import { ClassAssignments } from "@/components/admin/students/ClassAssignments";
import { toast } from "@/hooks/use-toast";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { StudentFamilyEditor } from "@/components/admin/students/StudentFamilyEditor";
import { useProfilePhoto } from "@/hooks/useProfilePhoto";

type Student = {
  id: string;
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  address: string;
  grade: string;
  enrollment_status: string;
  photo_url: string;
  created_at: string;
};

const StudentDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isLoading: authLoading, accessError } = useAdminAccess();
  const [editing, setEditing] = useState(false);
  const [student, setStudent] = useState<Student | null>(null);
  const photoUrl = useProfilePhoto(student?.photo_url);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => { if (user && id) void fetchStudent(); }, [user, id]);

  const fetchStudent = async () => {
    try {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      setStudent(data);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load student details",
        variant: "destructive",
      });
      navigate("/admin/students");
    } finally {
      setIsLoading(false);
    }
  };

  if (accessError) return <div role="alert" className="p-8 text-destructive">{accessError}</div>;

  if (isLoading || authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!student) return null;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-green-500/10 text-green-700";
      case "inactive":
        return "bg-yellow-500/10 text-yellow-800";
      case "graduated":
        return "bg-blue-500/10 text-blue-700";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button aria-label="Back to students" variant="ghost" size="icon" onClick={() => navigate("/admin/students")}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-foreground">Student Profile</h1>
            <p className="text-muted-foreground mt-1">Complete student information and records</p>
          </div>
        </div>

        <Button onClick={() => setEditing(true)}>Edit Student & Parents</Button>
        {editing && <StudentFamilyEditor studentId={student.id} onClose={() => setEditing(false)} onSaved={() => void fetchStudent()} />}

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col md:flex-row gap-6">
              <div className="flex-shrink-0">
                {student.photo_url ? (
                  <img
                    src={photoUrl}
                    alt={student.full_name}
                    className="w-32 h-32 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-32 h-32 rounded-lg bg-primary flex items-center justify-center">
                    <GraduationCap className="w-16 h-16 text-white" />
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground">{student.full_name}</h2>
                    <p className="text-muted-foreground">Student ID: {student.student_id}</p>
                  </div>
                  <Badge className={getStatusColor(student.enrollment_status)}>
                    {student.enrollment_status}
                  </Badge>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Email</p>
                      <p className="font-medium">{student.email}</p>
                    </div>
                  </div>

                  {student.phone && (
                    <div className="flex items-center gap-3">
                      <Phone className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Phone</p>
                        <p className="font-medium">{student.phone}</p>
                      </div>
                    </div>
                  )}

                  {student.date_of_birth && (
                    <div className="flex items-center gap-3">
                      <Calendar className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Date of Birth</p>
                        <p className="font-medium">
                          {new Date(student.date_of_birth).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  )}

                  {student.grade && (
                    <div className="flex items-center gap-3">
                      <GraduationCap className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Grade</p>
                        <p className="font-medium">Grade {student.grade}</p>
                      </div>
                    </div>
                  )}

                  {student.address && (
                    <div className="flex items-center gap-3 md:col-span-2">
                      <MapPin className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Address</p>
                        <p className="font-medium">{student.address}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="classes" className="w-full">
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="classes">Class Assignments</TabsTrigger>
            <TabsTrigger value="academic">Academic History</TabsTrigger>
            <TabsTrigger value="contacts">Emergency Contacts</TabsTrigger>
          </TabsList>
          <TabsContent value="classes" className="mt-6">
            <ClassAssignments studentId={student.id} />
          </TabsContent>
          <TabsContent value="academic" className="mt-6">
            <AcademicHistory studentId={student.id} />
          </TabsContent>
          <TabsContent value="contacts" className="mt-6">
            <EmergencyContacts studentId={student.id} />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default StudentDetails;
