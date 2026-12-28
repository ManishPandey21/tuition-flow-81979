import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface DeleteTestDialogProps {
  test: Tables<"tests"> | null;
  onClose: () => void;
}

const DeleteTestDialog = ({ test, onClose }: DeleteTestDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Deleting a test also deletes its results, so a test with results can only be archived.
  const { data: results, isError } = useQuery({
    queryKey: ["test-result-count", test?.id],
    queryFn: async () => {
      const counts = await Promise.all((["test_submissions", "offline_test_scores"] as const).map(async (table) => {
        const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("test_id", test!.id);
        if (error) throw error;
        return count ?? 0;
      }));
      return counts[0] + counts[1];
    },
    enabled: !!test,
    gcTime: 0,
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("tests").delete().eq("id", test!.id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Only the teacher who made this test, or an administrator, can delete it");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      toast({ title: "Test deleted" });
      onClose();
    },
    onError: (error: Error) => toast({ title: "Test not deleted", description: error.message, variant: "destructive" }),
  });

  return (
    <AlertDialog open={!!test} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{results ? "This test has results" : `Delete "${test?.title}"?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {isError
              ? "We couldn't check whether this test has results. Close this and try again."
              : results
                ? `Deleting it would also delete ${results} student ${results === 1 ? "result" : "results"}. Use Edit and set the status to Archived instead.`
                : "This can't be undone. Its questions stay in the question bank."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{results ? "Close" : "Cancel"}</AlertDialogCancel>
          {!results && (
            <Button variant="destructive" onClick={() => remove.mutate()} disabled={results === undefined || remove.isPending}>
              {remove.isPending ? "Deleting..." : "Delete test"}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteTestDialog;
