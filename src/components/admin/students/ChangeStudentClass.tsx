import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Class = {
  id: string;
  name: string;
  grade: string;
  section: string;
  academic_year: string;
  teachers?: {
    full_name: string;
  };
};

type StudentClass = {
  id: string;
  class_id: string;
  class: Class;
};

type ChangeStudentClassProps = {
  studentId: string;
  studentName: string;
  currentGrade: string;
  onClassChanged?: () => void;
};

export const ChangeStudentClass = ({ 
  studentId, 
  studentName, 
  currentGrade,
  onClassChanged 
}: ChangeStudentClassProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [classes, setClasses] = useState<Class[]>([]);
  const [currentClasses, setCurrentClasses] = useState<StudentClass[]>([]);
  const [selectedCurrentClass, setSelectedCurrentClass] = useState("");
  const [selectedNewClass, setSelectedNewClass] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchClasses();
      fetchCurrentClasses();
    }
  }, [isOpen, studentId]);

  const fetchClasses = async () => {
    try {
      const { data, error } = await supabase
        .from("classes")
        .select(`
          id,
          name,
          grade,
          section,
          academic_year,
          teachers (
            full_name
          )
        `)
        .eq("grade", currentGrade)
        .order("name");

      if (error) throw error;
      setClasses(data || []);
    } catch (error) {
      console.error("Failed to load classes:", error);
    }
  };

  const fetchCurrentClasses = async () => {
    try {
      const { data, error } = await supabase
        .from("student_classes")
        .select(`
          id,
          class_id,
          class:classes (
            id,
            name,
            grade,
            section,
            academic_year,
            teachers (
              full_name
            )
          )
        `)
        .eq("student_id", studentId);

      if (error) throw error;
      setCurrentClasses(data as any || []);
    } catch (error) {
      console.error("Failed to load current classes:", error);
    }
  };

  const handleChangeClass = async () => {
    if (!selectedCurrentClass || !selectedNewClass) {
      toast({
        title: "Error",
        description: "Please select both current and new class",
        variant: "destructive",
      });
      return;
    }

    if (selectedCurrentClass === selectedNewClass) {
      toast({
        title: "Error",
        description: "Please select a different class",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      // Update the class assignment
      const { error: updateError } = await supabase
        .from("student_classes")
        .update({ class_id: selectedNewClass })
        .eq("id", selectedCurrentClass);

      if (updateError) throw updateError;

      toast({
        title: "Success",
        description: "Student class changed successfully",
      });

      setIsOpen(false);
      setSelectedCurrentClass("");
      setSelectedNewClass("");
      
      if (onClassChanged) {
        onClassChanged();
      }
    } catch (error: any) {
      // Check if it's a duplicate entry error
      if (error.message.includes("duplicate") || error.code === "23505") {
        toast({
          title: "Error",
          description: "Student is already assigned to this class",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: error.message || "Failed to change class",
          variant: "destructive",
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const getClassDisplayName = (cls: Class) => {
    return `${cls.name} - Grade ${cls.grade}${cls.section ? ` (${cls.section})` : ""} - ${cls.teachers?.full_name || "No teacher"}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <ArrowRightLeft className="w-4 h-4 mr-1" />
          Change Class
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change Class - {studentName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Current Class</Label>
            <Select value={selectedCurrentClass} onValueChange={setSelectedCurrentClass}>
              <SelectTrigger aria-label="Current Class">
                <SelectValue placeholder="Select current class..." />
              </SelectTrigger>
              <SelectContent>
                {currentClasses.map((sc) => (
                  <SelectItem key={sc.id} value={sc.id}>
                    {getClassDisplayName(sc.class)}
                  </SelectItem>
                ))}
                {currentClasses.length === 0 && (
                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No classes assigned
                  </div>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5 text-muted-foreground" />
          </div>

          <div>
            <Label>New Class</Label>
            <Select 
              value={selectedNewClass} 
              onValueChange={setSelectedNewClass}
              disabled={!selectedCurrentClass}
            >
              <SelectTrigger aria-label="New Class">
                <SelectValue placeholder="Select new class..." />
              </SelectTrigger>
              <SelectContent>
                {classes
                  .filter((cls) => !currentClasses.some((sc) => sc.class_id === cls.id))
                  .map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {getClassDisplayName(cls)}
                    </SelectItem>
                  ))}
                {(classes.length === 0 || classes.filter((cls) => !currentClasses.some((sc) => sc.class_id === cls.id)).length === 0) && (
                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No available classes
                  </div>
                )}
              </SelectContent>
            </Select>
            {selectedCurrentClass && classes.filter((cls) => !currentClasses.some((sc) => sc.class_id === cls.id)).length === 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                No other classes available in Grade {currentGrade}
              </p>
            )}
          </div>

          <Button 
            onClick={handleChangeClass} 
            className="w-full"
            disabled={!selectedCurrentClass || !selectedNewClass || isLoading}
          >
            {isLoading ? "Changing..." : "Change Class"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
