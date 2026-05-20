## Root cause found

The approval is still failing in `approve-student-registration` because the function tries to create a `students` row with these fields:

- `blood_group`
- `medical_conditions`

But the live `students` table does not have those columns. The current backend log confirms the exact failure:

```text
Failed to create student record: Could not find the 'blood_group' column of 'students' in the schema cache
```

I also found a second issue from the same logs: the student and parent email can be the same. In that case the function currently reuses the same auth account twice and may reset the password twice, which can make the emailed student password invalid or slow the approval process.

## Plan to resolve

1. **Fix the schema mismatch**
   - Add the missing student health fields to the `students` table so approved registration data is preserved instead of failing.
   - Fields to add:
     - `blood_group`
     - `medical_conditions`
     - `special_requirements`
   - No public access changes; existing student table access rules remain in place.

2. **Make approval safe when student and parent email are the same**
   - Detect when `registration.email` and `registration.parent_email` match.
   - Create/reuse only one auth account.
   - Assign both `student` and `parent` roles to that account.
   - Use one valid temporary password in the welcome email so the received password actually works.

3. **Reduce approval time and partial-failure risk**
   - Avoid duplicate auth lookup/reset work when both emails are the same.
   - Keep the welcome email fire-and-forget so email provider delays do not block account approval.
   - Keep rollback only for auth users created during the current approval attempt.

4. **Improve error visibility for admins**
   - Return the backend error message from the approval function so the UI toast shows the real cause instead of only “Edge Function returned a non-2xx status code”.
   - Keep the existing audit log after successful approval.

5. **Validate after implementation**
   - Deploy the updated approval function.
   - Check the latest function logs to confirm the previous `blood_group` schema error no longer appears.
   - Verify the approval flow can complete for the stuck registration without waiting on welcome email delivery.