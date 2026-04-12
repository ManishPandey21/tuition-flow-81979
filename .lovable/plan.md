

## Plan: Add Student Assignment Targeting (All or Selected Students)

### Overview
Add the ability for teachers to assign assignments to either all students in a class or selected individual students. Currently, assignments are linked only to a `class_id` and all students in that class see the assignment via RLS. This plan adds a targeting mechanism.

### Database Changes

**New table: `assignment_students`** - Maps assignments to specific students when not assigned to the entire class.

```sql
CREATE TABLE public.assignment_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(assignment_id, student_id)
);
```

**New column on `assignments`:**
```sql
ALTER TABLE public.assignments ADD COLUMN assign_to TEXT NOT NULL DEFAULT 'all';
-- 'all' = entire class, 'selected' = only students in assignment_students
```

**RLS on `assignment_students`:**
- Teachers can manage rows for their own assignments
- Students can view their own rows
- Admins full access

**Update RLS on `assignments`** for student SELECT policy to also check `assignment_students` when `assign_to = 'selected'`.

### UI Changes

| File | Change |
|------|--------|
| `src/components/teacher/assignments/AssignmentCreation.tsx` | Add "Assign To" radio (All Students / Selected Students), student multi-select picker that loads students from selected class |
| `src/pages/student/StudentAssignments.tsx` | Update query to respect `assign_to` and `assignment_students` filtering |
| `src/pages/dashboard/ParentDashboard.tsx` | Update assignment query similarly |
| `src/pages/dashboard/StudentDashboard.tsx` | Update assignment query similarly |

### Implementation Details

#### AssignmentCreation.tsx Changes
1. Add `assign_to` field to form schema (`"all"` | `"selected"`)
2. When a class is selected and `assign_to = "selected"`, fetch students in that class from `student_classes` joined with `students`
3. Show a multi-select checkbox list of students
4. On submit:
   - Insert assignment with `assign_to` value
   - If `"selected"`, insert rows into `assignment_students` for each chosen student

#### Student-Facing Query Changes
Update the student assignment visibility logic:
- If `assign_to = 'all'`: visible to all students in the class (current behavior)
- If `assign_to = 'selected'`: visible only if student is in `assignment_students`

This will primarily be handled via updated RLS policies so no major frontend query changes are needed.

### Files Summary

| File | Action |
|------|--------|
| Database migration | **Create** - new table + column + RLS |
| `src/components/teacher/assignments/AssignmentCreation.tsx` | **Modify** - add assign-to UI and student picker |
| RLS policies | **Create** - for `assignment_students` table and update `assignments` student SELECT policy |

