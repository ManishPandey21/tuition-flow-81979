import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

const id = "00000000-0000-4000-8000-000000000001";
const day = 24 * 60 * 60 * 1000;
const open = async (record: Record<string, unknown>, token = "code") => {
  let result = "", writes = 0;
  await withFakes(({ method }) => method === "GET"
    ? json([{ student_verification_token: "code", student_email_verified: false, parent_email_verified: false, ...record }])
    : json(null), async (sent) => {
    const response = await handler(new Request(`https://example.test?token=${token}&type=student&id=${id}`));
    result = new URL(response.headers.get("Location")!).searchParams.get("status")!;
    writes = sent.filter(({ method }) => method !== "GET").length;
  });
  return [result, writes];
};
const options = { sanitizeOps: false, sanitizeResources: false };
const ago = (days: number) => ({ verification_sent_at: new Date(Date.now() - days * day).toISOString() });

Deno.test("verification links stop working after seven days", options, async () => {
  assertEquals(await open(ago(6.9)), ["waiting", 1]);
  assertEquals(await open(ago(7.1)), ["expired", 0]);
  assertEquals(await open({ verification_sent_at: null }), ["expired", 0]);
});

Deno.test("an address that is already verified still shows as verified", options, async () => {
  assertEquals(await open({ ...ago(30), student_email_verified: true, parent_email_verified: true }), ["verified", 0]);
});

Deno.test("a wrong code is refused whatever its age", options, async () => {
  assertEquals(await open(ago(30), "guess"), ["invalid", 0]);
});
