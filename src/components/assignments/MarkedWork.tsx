import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import { marksText, type StoredFile } from "@/lib/assignments";

/** What the teacher sent back: marks, feedback and the corrected copy. Shows nothing until the work is marked. */
export const MarkedWork = ({ submission, totalMarks }: {
  submission: { marks_obtained: number | null; feedback: string | null; submission_corrections?: StoredFile[] }; totalMarks: number | null;
}) => {
  if (submission.marks_obtained == null) return null;
  return (
    <div className="space-y-4">
      <p className="text-2xl font-bold tabular-nums">{marksText(submission.marks_obtained, totalMarks)}</p>
      {submission.feedback && (
        <div>
          <h3 className="text-sm font-medium">Teacher's feedback</h3>
          <p className="mt-1 max-w-prose whitespace-pre-wrap break-words text-muted-foreground">{submission.feedback}</p>
        </div>
      )}
      <AssignmentFiles title="Corrected copy" files={submission.submission_corrections} />
    </div>
  );
};
