import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SIGN_NAMES, useEarlyWarnings } from "@/lib/earlyWarnings";

/** The most pressing students, on the staff dashboards. */
export const EarlyWarningsCard = () => {
  const { data, isPending, isError } = useEarlyWarnings();
  const open = data?.filter((warning) => !warning.handled) ?? [];
  return (
    <Card className="shadow-soft">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>Students who may need help</CardTitle>
        <Button asChild variant="outline" size="sm"><Link to="/student-progress">{open.length > 3 ? `See all ${open.length}` : "Open list"}</Link></Button>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">The list could not be loaded. Reload the page to try again.</p>
          : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
          : open.length === 0 ? <p className="text-sm text-muted-foreground">Nobody stands out in attendance, marks or homework.</p>
          : (
            <ul className="divide-y">
              {open.slice(0, 3).map((warning) => (
                <li key={warning.studentId} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                  <span className="font-medium">{warning.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    {warning.signs.map(({ sign }) => SIGN_NAMES[sign]).join(", ")}
                    {warning.urgent && <Badge variant="destructive">Act now</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </CardContent>
    </Card>
  );
};
