import { useDeferredValue, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { MessageCircleQuestion, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { AskDialog } from "@/components/doubts/AskDialog";
import { usePortalRole } from "@/components/RequireRole";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { nameOf, useDoubts, type DoubtFilter } from "@/lib/doubts";
import { useMyClasses } from "@/lib/library";

const PAGE = 30;
const ALL = "all";

/** Questions students asked in their classes. A question answered once helps the whole class. */
const Doubts = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const isStudent = role === "student";
  const [state, setState] = useState<DoubtFilter["state"]>(isStudent ? "all" : "waiting");
  const [classId, setClassId] = useState(ALL);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [asking, setAsking] = useState(false);
  const { data: classes = [] } = useMyClasses();
  const { data, isPending, isError, refetch } = useDoubts({ state, classId: classId === ALL ? undefined : classId, search: useDeferredValue(search), limit });
  const filtering = classId !== ALL || Boolean(search.trim()) || (isStudent && state !== "all");

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Doubts</h1>
            <p className="mt-2 text-muted-foreground">{isStudent ? "Ask your teacher, and learn from what your class has asked" : "Your answer helps the whole class"}</p>
          </div>
          {isStudent && <Button onClick={() => setAsking(true)}><Plus className="mr-2 h-4 w-4" />Ask a doubt</Button>}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2"><Label htmlFor="doubt-search">Search</Label><Input id="doubt-search" type="search" value={search} onChange={(change) => setSearch(change.target.value)} /></div>
          <div className="space-y-2">
            <Label htmlFor="doubt-state">Show</Label>
            <Select value={state} onValueChange={(value) => setState(value as DoubtFilter["state"])}>
              <SelectTrigger id="doubt-state"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="waiting">Waiting for an answer</SelectItem>
                <SelectItem value="answered">Answered</SelectItem>
                <SelectItem value="all">All doubts</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {classes.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="doubt-class">Class</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger id="doubt-class"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All classes</SelectItem>
                  {classes.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        {isError ? (
          <Card role="alert"><CardContent className="py-10 text-center">
            <p className="mb-3 text-destructive">The doubts could not be loaded.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </CardContent></Card>
        )
          : isPending ? <p className="text-muted-foreground">Loading…</p>
          : data.doubts.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center py-16 text-center">
              <MessageCircleQuestion aria-hidden className="mb-4 h-12 w-12 text-muted-foreground" />
              <h2 className="mb-2 text-xl font-semibold">{filtering ? "Nothing matches" : isStudent ? "No doubts yet" : state === "waiting" ? "No one is waiting" : "No doubts yet"}</h2>
              <p className="text-muted-foreground">{filtering ? "Try another word or show all doubts." : isStudent ? "Stuck on something? Ask, and add a photo if it helps." : "You get an alert when a student asks."}</p>
            </CardContent></Card>
          )
          : (
            <>
              <Card><CardContent className="p-0 md:p-0">
                <ul className="divide-y">
                  {data.doubts.map((doubt) => (
                    <li key={doubt.id}>
                      <Link to={`/doubts/${doubt.id}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-6 py-4 hover:bg-muted focus-visible:bg-muted">
                        <span className="min-w-0 flex-1 basis-56">
                          <span className="block break-words font-medium">{doubt.title}</span>
                          <span className="block text-sm text-muted-foreground">{nameOf(data.people, doubt.id)} · {doubt.classes?.name} · {formatDistanceToNow(new Date(doubt.created_at), { addSuffix: true })}</span>
                        </span>
                        <Badge variant={doubt.answered_at ? "secondary" : "outline"}>{doubt.answered_at ? "Answered" : "Waiting"}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent></Card>
              {data.total > data.doubts.length && (
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <p className="text-sm text-muted-foreground">Showing {data.doubts.length} of {data.total}</p>
                  <Button variant="outline" onClick={() => setLimit(limit + PAGE)}>Show more</Button>
                </div>
              )}
            </>
          )}
      </div>
      {asking && <AskDialog onClose={() => setAsking(false)} />}
    </DashboardLayout>
  );
};

export default Doubts;
