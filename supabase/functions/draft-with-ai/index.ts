import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { z } from 'npm:zod@4.6.6';
import { AiRefused, askAi } from '../_shared/aiGateway.ts';
import {
  data, draftRequest, homeworkAnswer, homeworkAnswerShape, LONGEST_WORK, markingPrompt, remarkPrompt, safeMarks, summaryPrompt, testAnswer, testAnswerShape, textAnswer,
  textAnswerShape, withName, withoutIdentity,
} from './prompts.ts';

type DraftRequest = z.infer<typeof draftRequest>;
type Ask<K extends DraftRequest['kind']> = Extract<DraftRequest, { kind: K }>;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Reads one record with the caller's own access, so nobody gets a draft about a student they cannot open. */
const found = async <T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> => {
  const { data: row, error } = await query;
  if (error) throw new Error('A record could not be read');
  if (!row) throw new AiRefused('The record was not found, or it belongs to a student you do not teach.', 404);
  return row;
};

/** Checks the role, the switch in Settings and the daily limit, and counts the draft. Always runs before anything is sent to the AI service. */
const claim = async (caller: SupabaseClient, kind: DraftRequest['kind']) => {
  const { error } = await caller.rpc('claim_ai_draft', { p_kind: kind });
  if (!error) return;
  if (error.code === '42501') throw new AiRefused(error.message, 403);
  if (error.code === 'PT429') throw new AiRefused(error.message, 429);
  throw new Error('The draft could not be counted');
};

const read = <T>(shape: z.ZodType<T>, answer: unknown): T => {
  const parsed = shape.safeParse(answer);
  if (!parsed.success) throw new AiRefused('The AI service sent an incomplete draft. Please try again.');
  return parsed.data;
};
const tooLong = () => new AiRefused('This work is too long for an AI draft. Please mark it by hand.', 413);

const draftTest = async (caller: SupabaseClient, { submissionId }: Ask<'test'>) => {
  const submission = await found(caller.from('test_submissions')
    .select('status, test_id, students(full_name, grade), tests(subject), student_answers(id, answer_text, question_id, questions(question_text, question_type, correct_answer, explanation, image_url))')
    .eq('id', submissionId).maybeSingle()) as any;
  if (submission.status === 'in_progress') throw new AiRefused('The student has not finished this test yet.', 409);
  const { data: maximums, error } = await caller.from('test_questions').select('question_id, marks').eq('test_id', submission.test_id);
  if (error) throw new Error('The marks could not be read');
  const name = submission.students?.full_name ?? '';
  const written = submission.student_answers
    .filter((answer: any) => answer.questions?.question_type === 'descriptive' && answer.answer_text?.trim())
    .map((answer: any) => ({ ...answer, maximum: maximums.find(({ question_id }) => question_id === answer.question_id)?.marks }))
    .filter((answer: any) => answer.maximum > 0);
  if (!written.length) throw new AiRefused('This test has no written answers to read.', 422);
  if (written.reduce((total: number, answer: any) => total + answer.answer_text.length, 0) > LONGEST_WORK) throw tooLong();
  await claim(caller, 'test');
  const answer = read(testAnswer, await askAi(markingPrompt, data({
    subject: submission.tests?.subject, grade: submission.students?.grade,
    answers: written.map((item: any, index: number) => ({
      number: index + 1, question: item.questions.question_text, has_picture_you_cannot_see: Boolean(item.questions.image_url) || undefined,
      model_answer: item.questions.correct_answer || undefined, explanation: item.questions.explanation || undefined, maximum: item.maximum,
      student_answer: withoutIdentity(item.answer_text, name),
    })),
  }), testAnswerShape));
  return {
    answers: written.flatMap((item: any, index: number) => {
      const draft = answer.answers.find(({ number }) => number === index + 1);
      if (!draft) return [];
      const unsure = draft.check || Boolean(item.questions.image_url) || !item.questions.correct_answer;
      return [{ answerId: item.id, reason: withName(draft.reason, name), ...safeMarks(draft.marks, item.maximum, unsure) }];
    }),
    feedback: withName(answer.feedback, name),
  };
};

const draftHomework = async (caller: SupabaseClient, { submissionId }: Ask<'homework'>) => {
  const submission = await found(caller.from('assignment_submissions')
    .select('submission_text, students(full_name, grade), assignments(title, subject, topic, description, instructions, total_marks), submission_attachments(id)').eq('id', submissionId).maybeSingle()) as any;
  const work = submission.submission_text?.trim();
  if (!work) throw new AiRefused('Only typed answers can be read, and this homework has none.', 422);
  if (work.length > LONGEST_WORK) throw tooLong();
  const task = submission.assignments;
  const maximum: number | null = task?.total_marks > 0 ? task.total_marks : null;
  const name = submission.students?.full_name ?? '';
  await claim(caller, 'homework');
  const answer = read(homeworkAnswer, await askAi(markingPrompt, data({
    subject: task?.subject, topic: task?.topic || undefined, grade: submission.students?.grade, title: task?.title, description: task?.description || undefined,
    instructions: task?.instructions || undefined, maximum: maximum ?? 'This homework has no marks. Give feedback only.',
    has_attached_files_you_cannot_see: submission.submission_attachments.length > 0 || undefined, student_answer: withoutIdentity(work, name),
  }), homeworkAnswerShape(maximum !== null)));
  const unsure = answer.check || submission.submission_attachments.length > 0;
  const marks = maximum !== null && answer.marks !== undefined ? safeMarks(answer.marks, maximum, unsure) : { marks: null, check: unsure };
  return { ...marks, reason: withName(answer.reason, name), feedback: withName(answer.feedback, name) };
};

const draftRemark = async (caller: SupabaseClient, { cardId, notes }: Ask<'remark'>) => {
  const card = await found(caller.from('report_cards').select('subjects, attendance, overall_percentage, overall_grade, students(full_name, grade)').eq('id', cardId).maybeSingle()) as any;
  const name = card.students?.full_name ?? '';
  if (!card.subjects?.length && !card.attendance?.counted && !notes) throw new AiRefused('This card has no marks or attendance yet. Add a few points for the draft to work from.', 422);
  await claim(caller, 'remark');
  const answer = read(textAnswer, await askAi(remarkPrompt, data({
    grade: card.students?.grade, subjects: card.subjects, overall_percentage: card.overall_percentage, attendance: card.attendance?.counted ? card.attendance : undefined,
    points_from_the_teacher: withoutIdentity(notes, name) || undefined,
  }), textAnswerShape));
  return { text: withName(answer.text, name).slice(0, 1000) };
};

const draftSummary = async (caller: SupabaseClient, { studentId, from, to, notes }: Ask<'summary'>) => {
  const student = await found(caller.from('students').select('full_name, grade').eq('id', studentId).maybeSingle());
  const { data: facts, error } = await caller.rpc('progress_facts', { p_student: studentId, p_from: from, p_to: to });
  if (error) throw ['42501', 'P0001'].includes(error.code) ? new AiRefused(error.message, error.code === '42501' ? 403 : 400) : new Error('The figures could not be read');
  if (!facts.subjects.length && !facts.attendance.counted && !facts.homework.due && !notes) {
    throw new AiRefused('Nothing is recorded for these dates. Choose other dates, or add a few points for the draft to work from.', 422);
  }
  await claim(caller, 'summary');
  const answer = read(textAnswer, await askAi(summaryPrompt, data({
    grade: student.grade, from, to, subjects: facts.subjects, attendance: facts.attendance.counted ? facts.attendance : undefined, homework: facts.homework.due ? facts.homework : undefined,
    points_from_the_teacher: withoutIdentity(notes, student.full_name) || undefined,
  }), textAnswerShape));
  return { text: withName(answer.text, student.full_name) };
};

/** Writes a draft for a member of staff to check. It never saves anything. */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const authorization = req.headers.get('Authorization') ?? '';
    const token = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization } },
    });
    if (!token || (await caller.auth.getUser(token)).error) return reply(401, { error: 'Please sign in again.' });
    const parsed = draftRequest.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(400, { error: 'The draft request was not understood.' });
    const ask = parsed.data;
    switch (ask.kind) {
      case 'test': return reply(200, await draftTest(caller, ask));
      case 'homework': return reply(200, await draftHomework(caller, ask));
      case 'remark': return reply(200, await draftRemark(caller, ask));
      case 'summary': return reply(200, await draftSummary(caller, ask));
    }
  } catch (error) {
    if (error instanceof AiRefused) return reply(error.status, { error: error.message });
    console.error('Draft failed:', error instanceof Error ? error.message : 'unknown error');
    return reply(500, { error: 'The draft could not be written. Please try again.' });
  }
};

if (import.meta.main) Deno.serve(handler);
