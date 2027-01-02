import { isPast } from "date-fns";
import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import { MarkedWork } from "@/components/assignments/MarkedWork";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { formatAssignmentTime } from "@/lib/assignmentTime";
import type { StoredFile } from "@/lib/assignments";
import { ChevronDown } from "lucide-react";

export interface ChildHomework {
  id: string; title: string; subject: string; description: string | null; instructions: string | null; due_date: string; total_marks: number | null;
  assignment_attachments: StoredFile[];
  assignment_submissions: { submission_date: string; submission_text: string | null; marks_obtained: number | null; feedback: string | null; submission_attachments: StoredFile[]; submission_corrections: StoredFile[] }[];
}

/** One piece of homework as a parent sees it: what was set, what was handed in, and what came back. */
export const HomeworkCard = ({ assignment }: { assignment: ChildHomework }) => {
  const work = assignment.assignment_submissions[0];
  const overdue = !work && isPast(new Date(assignment.due_date));
  const hasDetails = assignment.instructions || assignment.assignment_attachments.length > 0 || work?.submission_text || work?.submission_attachments.length > 0;
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="break-words text-lg">{assignment.title}</CardTitle>
            <p className="text-sm text-muted-foreground">{assignment.subject}</p>
          </div>
          {work?.marks_obtained != null ? <Badge className="bg-green-700">Marked</Badge>
            : <Badge variant={work ? "default" : overdue ? "destructive" : "secondary"}>{work ? "Submitted" : overdue ? "Overdue" : "Pending"}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {assignment.description && <p className="max-w-prose break-words text-sm">{assignment.description}</p>}
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>Due: {formatAssignmentTime(assignment.due_date)}</span>
          {work && <span>Handed in: {formatAssignmentTime(work.submission_date)}</span>}
        </div>
        {work && <MarkedWork submission={work} totalMarks={assignment.total_marks} />}
        {hasDetails && (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="outline" size="sm" className="group" aria-label={`Questions and work for ${assignment.title}`}>
                {work ? "Questions and work handed in" : "Questions"}<ChevronDown aria-hidden className="transition-transform group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-4">
              {assignment.instructions && (
                <div>
                  <h3 className="text-sm font-medium">Instructions</h3>
                  <p className="mt-1 max-w-prose whitespace-pre-wrap break-words text-sm text-muted-foreground">{assignment.instructions}</p>
                </div>
              )}
              <AssignmentFiles title="Question files" files={assignment.assignment_attachments} />
              {work?.submission_text && (
                <div>
                  <h3 className="text-sm font-medium">Typed answer</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">{work.submission_text}</p>
                </div>
              )}
              <AssignmentFiles title="Files handed in" files={work?.submission_attachments} />
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  );
};
