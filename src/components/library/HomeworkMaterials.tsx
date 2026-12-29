import { Link } from "react-router-dom";
import { MaterialRow } from "@/components/library/MaterialRow";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMaterials } from "@/lib/library";

/** Study materials the teacher linked to one homework, and the way to the rest of the subject. */
export const HomeworkMaterials = ({ assignmentId, subject }: { assignmentId: string; subject: string }) => {
  const { data: all = [], isError } = useMaterials();
  const materials = all.filter((material) => material.assignment_id === assignmentId);
  const more = all.some((material) => material.subject === subject && material.assignment_id !== assignmentId);
  if (!isError && !materials.length && !more) return null;
  return (
    <Card>
      <CardHeader><CardTitle>Study Material</CardTitle></CardHeader>
      <CardContent>
        {isError && <p role="alert" className="text-sm text-destructive">The study material could not be loaded.</p>}
        {materials.length > 0 && <ul className="divide-y">{materials.map((material) => <MaterialRow key={material.id} material={material} />)}</ul>}
        {more && <Link className="text-sm font-medium text-primary underline underline-offset-4" to={`/library?subject=${encodeURIComponent(subject)}`}>
          {materials.length ? "More" : "See"} {subject} material in the library
        </Link>}
      </CardContent>
    </Card>
  );
};
