import { useState } from "react";
import { Download, FileText, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { downloadAssignmentFile, type StoredFile } from "@/lib/assignments";

/** Homework files with a download button each, and a remove button where the person may take one back. */
export const AssignmentFiles = ({ title, files, onRemove }: { title: string; files: StoredFile[] | null | undefined; onRemove?: (file: StoredFile) => Promise<void> }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState("");
  if (!files?.length) return null;

  const run = async (file: StoredFile, work: (file: StoredFile) => Promise<void>, failed: string) => {
    setBusy(file.id);
    try {
      await work(file);
    } catch (error) {
      toast({ title: failed, description: (error as { message?: string }).message || "Please try again.", variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="mt-2 divide-y rounded-lg border">
        {files.map((file) => (
          <li key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
            <FileText aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 basis-32 break-words text-sm">{file.file_name}</span>
            <span className="flex gap-1">
              <Button type="button" variant="outline" size="sm" disabled={busy === file.id} aria-label={`Download ${file.file_name}`}
                onClick={() => run(file, downloadAssignmentFile, "The file could not be downloaded")}>
                {busy === file.id ? <Loader2 aria-hidden className="animate-spin" /> : <Download aria-hidden />}Download
              </Button>
              {onRemove && (
                <Button type="button" variant="ghost" size="sm" disabled={busy === file.id} aria-label={`Remove ${file.file_name}`}
                  onClick={() => run(file, onRemove, "The file could not be removed")}><Trash2 aria-hidden /></Button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
