import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { LEVELS, loadTopics, PROGRESS_RULE, type Topic } from "@/lib/practice";
import { cn } from "@/lib/utils";

const ORDER = ["needs_work", "getting_there", "too_little", "strong", "not_started"];
const questionCount = (count: number) => `${count} ${count === 1 ? "question" : "questions"}`;

export const LevelBadge = ({ level }: { level: string }) => (
  <Badge variant={LEVELS[level].badge ? "default" : "outline"} className={cn("whitespace-nowrap", LEVELS[level].badge)}>{LEVELS[level].label}</Badge>
);

export const useTopics = (studentId?: string) =>
  useQuery({ queryKey: ["topic-progress", studentId], queryFn: () => loadTopics(studentId!), enabled: Boolean(studentId) });

/** One student's level in every topic, weakest first. `action` adds a button to a topic, such as Practise. */
export const TopicProgress = ({ studentId, action, showNotStarted = false }: { studentId?: string; action?: (topic: Topic) => ReactNode; showNotStarted?: boolean }) => {
  const { data, isError } = useTopics(studentId);
  if (isError) return <p role="alert" className="text-sm text-destructive">Topic progress could not be loaded. Reload the page to try again.</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const topics = data.filter((topic) => showNotStarted || topic.level !== "not_started");
  if (!topics.length) return <p className="py-6 text-center text-muted-foreground">Nothing to show yet. Topics appear here after a marked test or some practice.</p>;

  return (
    <div className="space-y-6">
      {[...new Set(topics.map(({ subject }) => subject))].map((subject) => (
        <section key={subject} aria-label={subject}>
          <h3 className="mb-2 font-semibold">{subject}</h3>
          <ul className="divide-y rounded-lg border">
            {topics.filter((topic) => topic.subject === subject)
              .sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || (a.percentage ?? 0) - (b.percentage ?? 0) || a.topic.localeCompare(b.topic))
              .map((topic) => (
                <li key={topic.topic} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                  <div className="min-w-0 flex-1 basis-56 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-words font-medium">{topic.topic}</span>
                      <LevelBadge level={topic.level} />
                    </div>
                    {topic.percentage !== null && topic.level !== "too_little" && (
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                          <div className={cn("h-full rounded-full", LEVELS[topic.level].bar)} style={{ width: `${topic.percentage}%` }} />
                        </div>
                        <span className="text-sm font-semibold tabular-nums">{Math.round(topic.percentage)}%</span>
                      </div>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {[
                        topic.test_percentage !== null && `Tests ${Math.round(topic.test_percentage)}%`,
                        topic.practice_percentage !== null && `Practice ${Math.round(topic.practice_percentage)}%`,
                        topic.level === "too_little" && `${questionCount(topic.questions)} so far, 5 needed`,
                        action && topic.available > 0 && `${questionCount(topic.available)} to practise`,
                      ].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {action?.(topic)}
                </li>
              ))}
          </ul>
        </section>
      ))}
      <p className="text-sm text-muted-foreground">{PROGRESS_RULE}</p>
    </div>
  );
};
