import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { familyAccessClient } from "@/lib/familyAccessClient";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { usePortalRole } from "@/components/RequireRole";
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
  const role = usePortalRole();
  const canPickClasses = role === "admin" || role === "teacher";

  const { data: participantGroups, isLoading, isError } = useQuery({
    queryKey: ["participant-groups", role],
    queryFn: async (): Promise<ParticipantGroups> => {
      // The server decides whom this person may write to.
      const [contacts, classes] = await Promise.all([
        familyAccessClient.rpc("messaging_contacts"),
        canPickClasses ? supabase.from("classes").select("id, name, grade, section, student_classes(count)").order("name") : null,
      ]);
      if (contacts.error) throw contacts.error;
      if (classes?.error) throw classes.error;

      const group = (wanted: string): Participant[] =>
        contacts.data
          .filter((contact) => contact.role === wanted)
          .map((contact) => ({ id: contact.user_id, name: contact.full_name, metadata: contact.detail ?? "" }))
          .sort((a, b) => a.name.localeCompare(b.name));

      return {
        classes: (classes?.data ?? []).map((c) => ({
          id: c.id,
          name: `${c.name} ${c.grade || ""} ${c.section || ""}`.trim(),
          studentCount: c.student_classes?.[0]?.count || 0,
        })),
        teachers: group("teacher"),
        students: group("student"),
        parents: group("parent"),
        admins: group("admin"),
      };
    },
  });

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading participants...</div>;
  }

  if (isError) {
    return <p role="alert" className="text-sm text-destructive">We couldn't load the people you can write to. Close this and try again.</p>;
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
                            Parent of {parent.metadata}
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
