import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { format, isSameDay } from "date-fns";

const AssignmentCalendar = () => {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());

  const { data: assignments } = useQuery({
    queryKey: ["assignments-calendar"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          classes(name)
        `)
        .eq("status", "published")
        .order("due_date");
      
      if (error) throw error;
      return data;
    },
  });

  const assignmentsOnSelectedDate = assignments?.filter((assignment) =>
    selectedDate && isSameDay(new Date(assignment.due_date), selectedDate)
  );

  const datesWithAssignments = assignments?.map(a => new Date(a.due_date)) || [];

  const getDifficultyColor = (level: string | null) => {
    switch (level) {
      case "easy": return "bg-blue-700";
      case "medium": return "bg-orange-700";
      case "hard": return "bg-red-700";
      default: return "bg-gray-500";
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Assignment Calendar</CardTitle>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            className="rounded-md border"
            modifiers={{
              hasAssignment: datesWithAssignments,
            }}
            modifiersStyles={{
              hasAssignment: {
                fontWeight: "bold",
                textDecoration: "underline",
              },
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {selectedDate ? format(selectedDate, "PPP") : "Select a date"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {assignmentsOnSelectedDate && assignmentsOnSelectedDate.length > 0 ? (
            <div className="space-y-4">
              {assignmentsOnSelectedDate.map((assignment) => (
                <div
                  key={assignment.id}
                  className="p-4 border rounded-lg space-y-2 hover:shadow-md transition-shadow"
                >
                  <div className="font-semibold">{assignment.title}</div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{assignment.subject}</Badge>
                    {assignment.difficulty_level && (
                      <Badge className={getDifficultyColor(assignment.difficulty_level)}>
                        {assignment.difficulty_level}
                      </Badge>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Class: {assignment.classes?.name || "N/A"}
                  </div>
                  {assignment.total_marks && (
                    <div className="text-sm text-muted-foreground">
                      Total Marks: {assignment.total_marks}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No assignments due on this date
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AssignmentCalendar;