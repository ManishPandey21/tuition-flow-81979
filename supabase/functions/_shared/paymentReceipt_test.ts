import { assert, assertStringIncludes } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { receiptHtml } from './paymentReceipt.ts';

Deno.test('receipt treats saved names and payment references as text, not markup', () => {
  const html=receiptHtml('<a href="https://attacker.test">Parent</a>', '<img src=x onerror=alert(1)>', '₹5,000', '27 Dec 2026', '<script>bad</script>');
  assert(!html.includes('<a href=') && !html.includes('<img') && !html.includes('<script>'));
  assertStringIncludes(html,'&lt;img src=x onerror=alert(1)&gt;');
  assertStringIncludes(html,'&lt;script&gt;bad&lt;/script&gt;');
});