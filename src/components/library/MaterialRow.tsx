import type { ReactNode } from "react";
import { ExternalLink, FileText, Image, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { Material } from "@/lib/library";
import { isPicture, openStudyFile } from "@/lib/studyFiles";

/** One study material with its button to open it. */
export const MaterialRow = ({ material, details, actions }: { material: Material; details?: string; actions?: ReactNode }) => {
  const { toast } = useToast();
  const { title, description, url, file_path, file_name } = material;
  const Icon = url ? Link2 : isPicture(file_name ?? "") ? Image : FileText;
  const open = async () => {
    try {
      await openStudyFile(file_path!);
    } catch (error) {
      toast({ title: "The file could not be opened", description: (error as { message?: string }).message, variant: "destructive" });
    }
  };
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
      <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="break-words font-medium">{title}</p>
        {description && <p className="whitespace-pre-line break-words text-sm">{description}</p>}
        {details && <p className="text-sm text-muted-foreground">{details}</p>}
      </div>
      <div className="flex items-center gap-1">
        {url
          ? <Button asChild size="sm" variant="outline"><a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title} in a new tab`}><ExternalLink aria-hidden className="mr-2 h-4 w-4" />Open</a></Button>
          : <Button size="sm" variant="outline" aria-label={`Open ${title} in a new tab`} onClick={open}><ExternalLink aria-hidden className="mr-2 h-4 w-4" />Open</Button>}
        {actions}
      </div>
    </li>
  );
};
