import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import * as XLSX from 'npm:xlsx@0.18.5';
import { escapeHtml } from '../_shared/emailSafety.ts';
import { serviceClient } from '../_shared/messagingSettings.ts';
import { isPrivilegedCaller } from '../_shared/privilegedCaller.ts';
import { sendMail } from '../_shared/welcomeEmail.ts';

const PREVIEW_ROWS = 25;
const PAGE = 'https://locuslearningcentre.com/admin/reports';

type Cell = string | number | null;
interface Report { columns: [label: string, kind: string][]; rows: Cell[][]; totals: Cell[] | null; from: string | null; to: string | null }

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const show = (cell: Cell, kind: string) => {
  if (cell === null || cell === '') return '';
  if (kind === 'money' && typeof cell === 'number') return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(cell);
  if (kind === 'percent' && typeof cell === 'number') return `${cell}%`;
  // The totals row has its label in the first column, whatever that column holds.
  return kind === 'date' && /^\d{4}-/.test(String(cell)) ? day(String(cell)) : String(cell);
};
const period = ({ from, to }: Report) => (from && to ? (from === to ? day(from) : `${day(from)} to ${day(to)}`) : 'All dates');

const workbook = ({ columns, rows, totals }: Report): string => {
  // Numbers stay numbers; everything else is a typed text cell, so nothing a person typed can run as a formula.
  const cells = [columns.map(([label]) => label), ...rows, ...(totals ? [totals] : [])].map((row) => row.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? ''))));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(cells), 'Report');
  return XLSX.write(book, { type: 'base64', bookType: 'xlsx' });
};

const page = (name: string, report: Report) => {
  const row = (cells: Cell[], tag: 'td' | 'th', bold = false) => `<tr>${cells.map((cell, index) => {
    const kind = report.columns[index][1];
    const right = ['money', 'number', 'percent'].includes(kind) ? 'right' : 'left';
    return `<${tag} style="padding:6px 8px;border-bottom:1px solid #cfd5e1;text-align:${right};${bold ? 'font-weight:bold;' : ''}">${escapeHtml(tag === 'th' ? cell : show(cell, kind))}</${tag}>`;
  }).join('')}</tr>`;
  const table = report.rows.length === 0 ? '<p>There is nothing to report for this period.</p>' : `
    <table style="border-collapse:collapse;width:100%;font-size:13px;">
      ${row(report.columns.map(([label]) => label), 'th')}
      ${report.rows.slice(0, PREVIEW_ROWS).map((cells) => row(cells, 'td')).join('')}
      ${report.totals ? row(report.totals, 'td', true) : ''}
    </table>
    <p>${report.rows.length > PREVIEW_ROWS ? `These are the first ${PREVIEW_ROWS} of ${report.rows.length} rows. ` : ''}The attached Excel file has the full report.</p>`;
  return `<div style="font-family:Arial,sans-serif;color:#0d224a;max-width:900px;">
    <h1 style="font-size:20px;">${escapeHtml(name)}</h1><p>${escapeHtml(period(report))}</p>${table}
    <p style="font-size:12px;color:#4a5670;">An administrator of Locus Learning Centre set up this email. It can be changed or stopped on the <a href="${PAGE}">Reports page</a>.</p></div>`;
};

/** Sends every report that is due, or one chosen by an administrator with "Send now". */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (!(await isPrivilegedCaller(req))) return reply(403, { error: 'Administrator access required' });

  try {
    const { scheduleId = null } = await req.json().catch(() => ({}));
    const client = serviceClient();
    const { data: due, error } = await client.rpc('claim_scheduled_reports', { p_schedule: scheduleId });
    if (error) throw new Error('Unable to load the scheduled reports');
    if (scheduleId && !due.length) return reply(404, { error: 'This schedule could not be found' });

    let sent = 0;
    const problems: string[] = [];
    for (const item of due) {
      let failure: string | null = null;
      const missed: string[] = [];
      try {
        const { data: report, error: reportError } = await client.rpc('run_report', { p_report: item.report, p_filters: item.filters });
        if (reportError) throw new Error('The report could not be prepared');
        const attachments = report.rows.length ? [{
          file_name: `${item.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Report'}.xlsx`,
          content_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          content: workbook(report),
        }] : [];
        for (const address of item.recipients) {
          try {
            await sendMail({ to: { address, display_name: address }, subject: `${item.name}: ${period(report)}`.slice(0, 250), html: page(item.name, report), attachments });
            sent++;
          } catch { missed.push(address); }
        }
        if (missed.length) failure = `Not sent to ${missed.join(', ')}`;
      } catch (cause) {
        failure = cause instanceof Error ? cause.message : 'The report could not be prepared';
      }
      if (failure) problems.push(`${item.name}: ${failure}`);
      await client.from('report_runs').update({ status: failure ? 'failed' : 'completed', error_message: failure, completed_at: new Date().toISOString() }).eq('id', item.run_id);
    }
    return reply(200, { reports: due.length, sent, problems });
  } catch (error) {
    console.error('Scheduled reports failed:', error instanceof Error ? error.message : 'unknown');
    return reply(500, { error: 'The scheduled reports could not be sent' });
  }
};

if (import.meta.main) Deno.serve(handler);
