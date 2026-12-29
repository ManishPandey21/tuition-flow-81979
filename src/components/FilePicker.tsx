import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ANY_STUDY_FILE, fileProblem } from "@/lib/studyFiles";

/** Takes one study file, and says at once why a file can't be used. */
export const FilePicker = ({ label, hint, accept = ANY_STUDY_FILE, disabled, onPick }: {
  label: string; hint: string; accept?: string; disabled?: boolean; onPick: (file: File | undefined) => void;
}) => {
  const id = useId();
  const [problem, setProblem] = useState("");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="file" accept={accept} disabled={disabled} className="cursor-pointer" aria-invalid={Boolean(problem)} aria-describedby={`${id}-hint`}
        onChange={(change) => {
          const file = change.target.files?.[0];
          const found = file ? fileProblem(file, accept) : "";
          setProblem(found);
          onPick(found ? undefined : file);
        }} />
      <p id={`${id}-hint`} role={problem ? "alert" : undefined} className={`text-sm ${problem ? "text-destructive" : "text-muted-foreground"}`}>{problem || hint}</p>
    </div>
  );
};
