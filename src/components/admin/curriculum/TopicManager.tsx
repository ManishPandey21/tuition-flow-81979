import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export default function TopicManager() {
  const [board, setBoard] = useState("all");
  const [grade, setGrade] = useState("all");
  const [search, setSearch] = useState("");
  const { data: topics = [], isLoading, error } = useQuery({
    queryKey: ["curriculum-topics", board, grade],
    queryFn: async () => {
      let query = supabase.from("curriculum_topics")
        .select("id, topic_name, description, display_order, curriculum_subjects!inner(board, grade, subject_name, is_active)")
        .eq("is_active", true).eq("curriculum_subjects.is_active", true)
        .order("display_order").limit(1000);
      if (board !== "all") query = query.eq("curriculum_subjects.board", board);
      if (grade !== "all") query = query.eq("curriculum_subjects.grade", grade);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
  const filtered = topics.filter((topic) => `${topic.topic_name} ${topic.description ?? ""} ${topic.curriculum_subjects.subject_name}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2"><Label htmlFor="topic-search">Search topics</Label><Input id="topic-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search chapters or domains..." /></div>
        <div className="space-y-2"><Label htmlFor="topic-board">Board</Label><Select value={board} onValueChange={setBoard}><SelectTrigger id="topic-board"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Boards</SelectItem>{["CBSE", "ICSE", "IGCSE", "IB", "State Board"].map((value) => <SelectItem key={value} value={value}>{value === "ICSE" ? "ICSE / ISC" : value}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="topic-grade">Grade</Label><Select value={grade} onValueChange={setGrade}><SelectTrigger id="topic-grade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Grades</SelectItem>{Array.from({ length: 12 }, (_, index) => String(index + 1)).map((value) => <SelectItem key={value} value={value}>Grade {value}</SelectItem>)}</SelectContent></Select></div>
      </div>
      {isLoading ? <p className="py-8 text-muted-foreground">Loading topics...</p> : error ? <p role="alert" className="py-8 text-destructive">Unable to load topics. Please try again.</p> : filtered.length === 0 ? <p className="py-8 text-muted-foreground">No topics found.</p> : <>
        <p className="text-sm text-muted-foreground">{filtered.length} curriculum domains</p>
        <div className="divide-y divide-border">{filtered.map((topic) => {
          const subject = topic.curriculum_subjects;
          const displayBoard = subject.board === "ICSE" && Number(subject.grade) >= 11 ? "ISC" : subject.board;
          return <article key={topic.id} className="space-y-3 py-5 first:pt-0">
            <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{displayBoard}</Badge><Badge variant="outline">Grade {subject.grade}</Badge><span className="text-sm text-muted-foreground">{subject.subject_name}</span></div>
            <h2 className="text-lg font-semibold">{topic.topic_name}</h2>
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{topic.description}</p>
          </article>;
        })}</div>
      </>}
    </div>
  );
}