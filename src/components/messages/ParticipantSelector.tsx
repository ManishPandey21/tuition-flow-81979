import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users, GraduationCap, User, UserCircle, Shield } from "lucide-react";

interface ParticipantClass {
  id: string;
  name: string;
  studentCount: number;
}

interface Participant {
  id: string;
  name: string;
  metadata?: string;
}

interface ParticipantGroups {
  classes: ParticipantClass[];
  teachers: Participant[];
  students: Participant[];
  parents: Participant[];
  admins: Participant[];
}

interface ParticipantSelectorProps {
  selectedUserIds: string[];
  selectedClassIds: string[];
  onUserToggle: (userId: string) => void;
  onClassToggle: (classId: string) => void;
}

export const ParticipantSelector = ({
  selectedUserIds,
  selectedClassIds,
  onUserToggle,
  onClassToggle,
}: ParticipantSelectorProps) => {
  const [searchTerm, setSearchTerm] = useState("");

  const { data: participantGroups, isLoading } = useQuery({
    queryKey: ["participant-groups"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Check user role
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      const isAdmin = roles?.some(r => r.role === "admin");
      const isTeacher = roles?.some(r => r.role === "teacher");
      const isParent = roles?.some(r => r.role === "parent");

      const groups: ParticipantGroups = {
        classes: [],
        teachers: [],
        students: [],
        parents: [],
        admins: [],
      };

      if (isAdmin) {
        // Admin can see everything
        // Fetch classes
        const { data: classesData } = await supabase
          .from("classes")
          .select(`
            id,
            name,
            grade,
            section,
            student_classes(count)
          `);

        groups.classes = classesData?.map(c => ({
          id: c.id,
          name: `${c.name} ${c.grade || ''} ${c.section || ''}`.trim(),
          studentCount: c.student_classes?.[0]?.count || 0,
        })) || [];

        // Fetch all teachers
        const { data: teachersData } = await supabase
          .from("teachers")
          .select("id, user_id")
          .neq("user_id", user.id);

        if (teachersData && teachersData.length > 0) {
          const teacherUserIds = teachersData.map(t => t.user_id).filter(Boolean);
          const { data: teacherProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", teacherUserIds);

          groups.teachers = teacherProfiles?.map(p => ({
            id: p.id,
            name: p.full_name || "Unknown Teacher",
          })) || [];
        }

        // Fetch all students with their class info
        const { data: studentsData } = await supabase
          .from("students")
          .select(`
            id,
            user_id,
            student_classes(
              classes(name)
            )
          `);

        if (studentsData && studentsData.length > 0) {
          const studentUserIds = studentsData.map(s => s.user_id).filter(Boolean);
          const { data: studentProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", studentUserIds);

          groups.students = studentsData.map(s => {
            const profile = studentProfiles?.find(p => p.id === s.user_id);
            return {
              id: s.user_id!,
              name: profile?.full_name || "Unknown Student",
              metadata: (s.student_classes as any)?.[0]?.classes?.name || "",
            };
          }).filter(s => s.id);
        }

        // Fetch all parents
        const { data: parentsData } = await supabase
          .from("parents")
          .select(`
            id,
            user_id,
            full_name,
            student_id,
            students(
              user_id
            )
          `);

        if (parentsData && parentsData.length > 0) {
          const studentUserIds = parentsData.map(p => (p.students as any)?.user_id).filter(Boolean);
          const { data: studentProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", studentUserIds);

          groups.parents = parentsData.map(p => {
            const studentProfile = studentProfiles?.find(sp => sp.id === (p.students as any)?.user_id);
            return {
              id: p.user_id!,
              name: p.full_name || "Unknown Parent",
              metadata: studentProfile?.full_name || "",
            };
          }).filter(p => p.id);
        }

        // Fetch admins
        const { data: adminRoles } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin")
          .neq("user_id", user.id);

        if (adminRoles && adminRoles.length > 0) {
          const { data: adminProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", adminRoles.map(r => r.user_id));

          groups.admins = adminProfiles?.map(a => ({
            id: a.id,
            name: a.full_name || "Unknown Admin",
          })) || [];
        }

      } else if (isTeacher) {
        // Teacher can see their classes and students
        const { data: teacher } = await supabase
          .from("teachers")
          .select("id")
          .eq("user_id", user.id)
          .single();

        if (teacher) {
          // Fetch teacher's classes
          const { data: classesData } = await supabase
            .from("classes")
            .select(`
              id,
              name,
              grade,
              section,
              student_classes(count)
            `)
            .eq("teacher_id", teacher.id);

          groups.classes = classesData?.map(c => ({
            id: c.id,
            name: `${c.name} ${c.grade || ''} ${c.section || ''}`.trim(),
            studentCount: c.student_classes?.[0]?.count || 0,
          })) || [];

          const classIds = classesData?.map(c => c.id) || [];

          if (classIds.length > 0) {
            // Fetch students in these classes
            const { data: studentClassData } = await supabase
              .from("student_classes")
              .select("student_id, class_id")
              .in("class_id", classIds);

            const studentIds = studentClassData?.map(sc => sc.student_id) || [];

            if (studentIds.length > 0) {
              const { data: studentsData } = await supabase
                .from("students")
                .select("id, user_id")
                .in("id", studentIds);

              if (studentsData && studentsData.length > 0) {
                const studentUserIds = studentsData.map(s => s.user_id).filter(Boolean);
                const { data: studentProfiles } = await supabase
                  .from("profiles")
                  .select("id, full_name")
                  .in("id", studentUserIds);

                // Get class names
                const classMap = new Map();
                for (const sc of studentClassData || []) {
                  const cls = classesData?.find(c => c.id === sc.class_id);
                  if (cls) {
                    classMap.set(sc.student_id, cls.name);
                  }
                }

                groups.students = studentsData.map(s => {
                  const profile = studentProfiles?.find(p => p.id === s.user_id);
                  return {
                    id: s.user_id!,
                    name: profile?.full_name || "Unknown Student",
                    metadata: classMap.get(s.id) || "",
                  };
                }).filter(s => s.id);
              }

              // Fetch parents
              const { data: parentsData } = await supabase
                .from("parents")
                .select(`
                  id,
                  user_id,
                  full_name,
                  student_id,
                  students(user_id)
                `)
                .in("student_id", studentIds);

              if (parentsData && parentsData.length > 0) {
                const parentStudentUserIds = parentsData.map(p => (p.students as any)?.user_id).filter(Boolean);
                const { data: parentStudentProfiles } = await supabase
                  .from("profiles")
                  .select("id, full_name")
                  .in("id", parentStudentUserIds);

                groups.parents = parentsData.map(p => {
                  const studentProfile = parentStudentProfiles?.find(sp => sp.id === (p.students as any)?.user_id);
                  return {
                    id: p.user_id!,
                    name: p.full_name || "Unknown Parent",
                    metadata: studentProfile?.full_name || "",
                  };
                }).filter(p => p.id);
              }
            }
          }

          // Fetch other teachers
          const { data: teachersData } = await supabase
            .from("teachers")
            .select("id, user_id")
            .neq("user_id", user.id);

          if (teachersData && teachersData.length > 0) {
            const otherTeacherUserIds = teachersData.map(t => t.user_id).filter(Boolean);
            const { data: teacherProfiles } = await supabase
              .from("profiles")
              .select("id, full_name")
              .in("id", otherTeacherUserIds);

            groups.teachers = teacherProfiles?.map(p => ({
              id: p.id,
              name: p.full_name || "Unknown Teacher",
            })) || [];
          }
        }

        // Fetch admins
        const { data: adminRoles } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");

        if (adminRoles && adminRoles.length > 0) {
          const { data: adminProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", adminRoles.map(r => r.user_id));

          groups.admins = adminProfiles?.map(a => ({
            id: a.id,
            name: a.full_name || "Unknown Admin",
          })) || [];
        }

      } else if (isParent) {
        // Parent can only see admins and their child's teachers
        const { data: parent } = await supabase
          .from("parents")
          .select("student_id")
          .eq("user_id", user.id)
          .single();

        if (parent) {
          // Fetch child's classes
          const { data: studentClasses } = await supabase
            .from("student_classes")
            .select("class_id")
            .eq("student_id", parent.student_id);

          const classIds = studentClasses?.map(sc => sc.class_id) || [];

          if (classIds.length > 0) {
            // Fetch teachers of these classes
            const { data: classesData } = await supabase
              .from("classes")
              .select("teacher_id, teachers(user_id)")
              .in("id", classIds);

            if (classesData && classesData.length > 0) {
              const teacherUserIds = classesData
                .map(c => (c.teachers as any)?.user_id)
                .filter(Boolean);

              if (teacherUserIds.length > 0) {
                const { data: teacherProfiles } = await supabase
                  .from("profiles")
                  .select("id, full_name")
                  .in("id", teacherUserIds);

                groups.teachers = teacherProfiles?.map(p => ({
                  id: p.id,
                  name: p.full_name || "Unknown Teacher",
                })) || [];
              }
            }
          }
        }

        // Fetch admins
        const { data: adminRoles } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");

        if (adminRoles && adminRoles.length > 0) {
          const { data: adminProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", adminRoles.map(r => r.user_id));

          groups.admins = adminProfiles?.map(a => ({
            id: a.id,
            name: a.full_name || "Unknown Admin",
          })) || [];
        }

      } else {
        // Student can see teachers and admins
        const { data: student } = await supabase
          .from("students")
          .select("id")
          .eq("user_id", user.id)
          .single();

        if (student) {
          // Fetch student's classes
          const { data: studentClasses } = await supabase
            .from("student_classes")
            .select("class_id")
            .eq("student_id", student.id);

          const classIds = studentClasses?.map(sc => sc.class_id) || [];

          if (classIds.length > 0) {
            // Fetch teachers
            const { data: classesData } = await supabase
              .from("classes")
              .select("teacher_id, teachers(user_id)")
              .in("id", classIds);

            if (classesData && classesData.length > 0) {
              const teacherUserIds = classesData
                .map(c => (c.teachers as any)?.user_id)
                .filter(Boolean);

              if (teacherUserIds.length > 0) {
                const { data: teacherProfiles } = await supabase
                  .from("profiles")
                  .select("id, full_name")
                  .in("id", teacherUserIds);

                groups.teachers = teacherProfiles?.map(p => ({
                  id: p.id,
                  name: p.full_name || "Unknown Teacher",
                })) || [];
              }
            }
          }
        }

        // Fetch admins
        const { data: adminRoles } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");

        if (adminRoles && adminRoles.length > 0) {
          const { data: adminProfiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", adminRoles.map(r => r.user_id));

          groups.admins = adminProfiles?.map(a => ({
            id: a.id,
            name: a.full_name || "Unknown Admin",
          })) || [];
        }
      }

      return groups;
    },
  });

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading participants...</div>;
  }

  const filterItems = (items: any[], searchField: string) => {
    if (!searchTerm) return items;
    return items.filter(item =>
      item[searchField]?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  };

  const filteredClasses = filterItems(participantGroups?.classes || [], "name");
  const filteredTeachers = filterItems(participantGroups?.teachers || [], "name");
  const filteredStudents = filterItems(participantGroups?.students || [], "name");
  const filteredParents = filterItems(participantGroups?.parents || [], "name");
  const filteredAdmins = filterItems(participantGroups?.admins || [], "name");

  return (
    <div className="space-y-4">
      <Input
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder="Search participants..."
      />
      
      <ScrollArea className="h-96 border rounded-lg">
        <Accordion type="multiple" className="px-4">
          {filteredClasses.length > 0 && (
            <AccordionItem value="classes">
              <AccordionTrigger>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <span>Classes ({filteredClasses.length})</span>
                  {selectedClassIds.length > 0 && (
                    <Badge variant="secondary">{selectedClassIds.length} selected</Badge>
                  )}
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {filteredClasses.map((cls) => (
                    <div key={cls.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`class-${cls.id}`}
                        checked={selectedClassIds.includes(cls.id)}
                        onCheckedChange={() => onClassToggle(cls.id)}
                      />
                      <label
                        htmlFor={`class-${cls.id}`}
                        className="text-sm cursor-pointer flex items-center gap-2 flex-1"
                      >
                        {cls.name}
                        <Badge variant="outline" className="text-xs">
                          {cls.studentCount} students
                        </Badge>
                      </label>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          )}

          {filteredTeachers.length > 0 && (
            <AccordionItem value="teachers">
              <AccordionTrigger>
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4" />
                  <span>Teachers ({filteredTeachers.length})</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {filteredTeachers.map((teacher) => (
                    <div key={teacher.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`teacher-${teacher.id}`}
                        checked={selectedUserIds.includes(teacher.id)}
                        onCheckedChange={() => onUserToggle(teacher.id)}
                      />
                      <label
                        htmlFor={`teacher-${teacher.id}`}
                        className="text-sm cursor-pointer"
                      >
                        {teacher.name}
                      </label>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          )}

          {filteredStudents.length > 0 && (
            <AccordionItem value="students">
              <AccordionTrigger>
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4" />
                  <span>Students ({filteredStudents.length})</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {filteredStudents.map((student) => (
                    <div key={student.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`student-${student.id}`}
                        checked={selectedUserIds.includes(student.id)}
                        onCheckedChange={() => onUserToggle(student.id)}
                      />
                      <label
                        htmlFor={`student-${student.id}`}
                        className="text-sm cursor-pointer flex items-center gap-2"
                      >
                        {student.name}
                        {student.metadata && (
                          <Badge variant="outline" className="text-xs">
                            {student.metadata}
                          </Badge>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          )}

          {filteredParents.length > 0 && (
            <AccordionItem value="parents">
              <AccordionTrigger>
                <div className="flex items-center gap-2">
                  <UserCircle className="h-4 w-4" />
                  <span>Parents ({filteredParents.length})</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {filteredParents.map((parent) => (
                    <div key={parent.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`parent-${parent.id}`}
                        checked={selectedUserIds.includes(parent.id)}
                        onCheckedChange={() => onUserToggle(parent.id)}
                      />
                      <label
                        htmlFor={`parent-${parent.id}`}
                        className="text-sm cursor-pointer flex items-center gap-2"
                      >
                        {parent.name}
                        {parent.metadata && (
                          <Badge variant="outline" className="text-xs">
                            {parent.metadata}'s parent
                          </Badge>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          )}

          {filteredAdmins.length > 0 && (
            <AccordionItem value="admins">
              <AccordionTrigger>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4" />
                  <span>Admins ({filteredAdmins.length})</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pt-2">
                  {filteredAdmins.map((admin) => (
                    <div key={admin.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`admin-${admin.id}`}
                        checked={selectedUserIds.includes(admin.id)}
                        onCheckedChange={() => onUserToggle(admin.id)}
                      />
                      <label
                        htmlFor={`admin-${admin.id}`}
                        className="text-sm cursor-pointer"
                      >
                        {admin.name}
                      </label>
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
      </ScrollArea>
    </div>
  );
};
