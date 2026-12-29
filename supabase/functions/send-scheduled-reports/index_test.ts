import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import * as XLSX from 'npm:xlsx@0.18.5';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const ask = (headers: Record<string, string>, body = '{}') => handler(new Request('https://example.test', { method: 'POST', headers, body }));

Deno.test('only administrators and the timer can send reports', async () => {
  await withFakes(({ url }) => url.pathname === '/auth/v1/user' ? json({ id: 'parent' }) : json(false), async (sent) => {
    for (const headers of [{}, { Authorization: 'Bearer parent-session' }, { 'x-job-key': 'guess' }]) {
      const response = await ask(headers as Record<string, string>);
      assertEquals(response.status, 403); await response.text();
    }
    assertEquals(sent.some(({ url }) => url.pathname.endsWith('/claim_scheduled_reports')), false);
  });
});

Deno.test('a due report is emailed with its Excel file, and a refused address is recorded', async () => {
  const report = { columns: [['Due date', 'date'], ['Student', 'text'], ['Owed', 'money']], rows: [['2026-12-05', '=1+1<b>', 1500], ['2026-12-09', 'Asha', 250.5]], totals: ['Total', null, 1750.5], from: '2026-12-01', to: '2026-12-31' };
  await withFakes(({ url, body }) => {
    if (url.pathname.endsWith('/rpc/is_job_key')) return json(body.p_key === 'timer');
    if (url.pathname.endsWith('/rpc/claim_scheduled_reports')) return json([{ run_id: 'run-1', name: 'Fees owed / monthly', recipients: ['a@example.test', 'b@example.test'], report: 'outstanding_fees', filters: {} }]);
    if (url.pathname.endsWith('/rpc/run_report')) return json(report);
    if (url.pathname === '/rest/v1/email_delivery_settings') return json(null);
    if (url.hostname === 'smtp.maileroo.com') return body.to[0].address === 'b@example.test' ? json({}, 422) : json({ success: true });
    if (url.pathname === '/rest/v1/report_runs') return new Response(null, { status: 204 });
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const response = await ask({ 'x-job-key': 'timer' });
    assertEquals(await response.json(), { reports: 1, sent: 1, problems: ['Fees owed / monthly: Not sent to b@example.test'] });
    const mail = sent.find(({ url }) => url.hostname === 'smtp.maileroo.com')!.body;
    assertEquals(mail.subject, 'Fees owed / monthly: 1 Dec 2026 to 31 Dec 2026');
    assertStringIncludes(mail.html, '=1+1&lt;b&gt;');
    assertStringIncludes(mail.html, '5 Dec 2026');
    assertStringIncludes(mail.html, '>Total<');
    assertStringIncludes(mail.html, '1,750.50');
    assertEquals(mail.attachments[0].file_name, 'Fees owed  monthly.xlsx');
    const sheet = XLSX.read(mail.attachments[0].content, { type: 'base64' }).Sheets.Report;
    assertEquals([sheet.B2.t, sheet.B2.v, sheet.B2.f, sheet.C2.v, sheet.C4.v], ['s', '=1+1<b>', undefined, 1500, 1750.5]);
    assertEquals(sent.find(({ url }) => url.pathname === '/rest/v1/report_runs')!.body.status, 'failed');
  }, { MAILEROO_API_KEY: 'test-only-mail' });
});
