import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { isPicture, openStudyFile, studyFileUrl } from "@/lib/studyFiles";

/** A picture shown in place, or a button for a PDF. */
export const DoubtFile = ({ path, name }: { path: string | null; name: string | null }) => {
  const { toast } = useToast();
  const picture = isPicture(name ?? "");
  const { data: url } = useQuery({ queryKey: ["study-file", path], queryFn: () => studyFileUrl(path!), enabled: Boolean(path) && picture, staleTime: 240_000, refetchOnWindowFocus: false });
  if (!path) return null;
  const open = () => openStudyFile(path).catch((error: { message?: string }) => toast({ title: "The file could not be opened", description: error.message, variant: "destructive" }));
  return picture && url
    ? <button type="button" onClick={open} aria-label="Open the picture in a new tab"><img src={url} alt="Attached by the writer" className="max-h-96 max-w-full rounded-md border" /></button>
    : <Button size="sm" variant="outline" className="max-w-full" onClick={open}><FileText aria-hidden className="mr-2 h-4 w-4 shrink-0" /><span className="truncate">{name}</span></Button>;
};
