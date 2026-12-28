-- Limits on public registration. Runs after access_rules.sql, which defines the test helpers.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
DELETE FROM student_registrations; DELETE FROM registration_attempts;
CREATE FUNCTION test.register(n int, email text, parent text, address text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM set_config('request.headers', json_build_object('cf-connecting-ip', address, 'x-forwarded-for', 'spoofed-' || n)::text, true);
 INSERT INTO student_registrations (id, first_name, last_name, email, parent_email, registration_source, created_at)
 VALUES (gen_random_uuid(), 'New', 'Student', email, parent, 'self_signup', now() - interval '9 days');
END $$;
SET ROLE anon;
SELECT test.register(n, 'child' || n || '@example.test', 'Shared@example.test', '203.0.113.1') FROM generate_series(1, 4) n;
SELECT test.refused($$SELECT test.register(5, 'child5@example.test', 'shared@example.test', '203.0.113.1')$$, 'a fifth registration in a day for one address is refused', 'PT429');
SELECT test.refused($$SELECT test.register(5, ' SHARED@example.test', 'other@example.test', '203.0.113.2')$$, 'the address limit covers both email fields', 'PT429');
SELECT test.register(n, 'net' || n || '@example.test', 'netp' || n || '@example.test', '203.0.113.1') FROM generate_series(1, 6) n;
SELECT test.refused($$SELECT test.register(7, 'net7@example.test', 'netp7@example.test', '203.0.113.1')$$, 'an eleventh registration in an hour from one network is refused', 'PT429');
SELECT test.register(8, 'net8@example.test', 'netp8@example.test', '203.0.113.9');
SELECT test.register(n, 'six' || n || '@example.test', 'sixp' || n || '@example.test', '2001:db8:1:1::' || n) FROM generate_series(1, 9) n;
SELECT test.register(10, 'six10@example.test', 'sixp10@example.test', '2001:db8:1:1:ffff::1');
SELECT test.refused($$SELECT test.register(11, 'six11@example.test', 'sixp11@example.test', '2001:db8:1:1:aaaa::1')$$, 'one IPv6 network counts as one', 'PT429');
SELECT test.register(12, 'none@example.test', 'nonep@example.test', NULL), test.register(13, 'odd@example.test', 'oddp@example.test', 'not an address');
SELECT test.refused('SELECT count(*) FROM registration_attempts', 'visitors cannot read network addresses');
SELECT test.refused($$SELECT claim_registration_attempt('registration', NULL)$$, 'visitors cannot use up the limit directly');
RESET ROLE;
SELECT test.ok((SELECT count(*) = 23 AND bool_and(created_at > now() - interval '1 hour') FROM student_registrations), 'other networks still register and applicants cannot backdate');
INSERT INTO registration_attempts (kind) SELECT 'registration' FROM generate_series(1, 100);
SET ROLE anon;
SELECT test.refused($$SELECT test.register(14, 'cap@example.test', 'capp@example.test', '203.0.113.77')$$, 'the hourly total is capped', 'PT429');
SET ROLE authenticated;
SELECT test.act_as('admin');
SELECT test.register(n, 'desk' || n || '@example.test', 'shared@example.test', '203.0.113.1') FROM generate_series(1, 12) n;
RESET ROLE;
SELECT test.ok((SELECT count(*) = 35 FROM student_registrations), 'administrators are not limited');
UPDATE registration_attempts SET created_at = now() - interval '61 minutes';
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
SET ROLE anon;
SELECT test.register(15, 'later@example.test', 'laterp@example.test', '203.0.113.1');
RESET ROLE;
SELECT test.ok(claim_registration_attempt('photo', '203.0.113.1'), 'photo uploads have their own allowance');
UPDATE registration_attempts SET created_at = now() - interval '25 hours';
SELECT claim_registration_attempt('photo', '203.0.113.1');
SELECT test.ok((SELECT count(*) = 1 FROM registration_attempts), 'network addresses are removed after a day');
