
-- Migration: 20251023055642
-- Create user roles enum
create type public.user_role as enum ('student', 'teacher', 'parent', 'admin');

-- Create profiles table for additional user information
create table public.profiles (
  id uuid not null references auth.users(id) on delete cascade primary key,
  full_name text,
  role user_role not null,
  avatar_url text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- Enable Row Level Security
alter table public.profiles enable row level security;

-- Create policies for profiles
create policy "Users can view their own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles
  for update
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

-- Create function to handle new user creation
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    (new.raw_user_meta_data->>'role')::user_role
  );
  return new;
end;
$$;

-- Create trigger for automatic profile creation
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Create function to update timestamps
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Create trigger for automatic timestamp updates
create trigger handle_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.handle_updated_at();

-- Migration: 20251023055650
-- Fix security warning by setting search_path on function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Migration: 20251023153835
-- Create app_role enum
CREATE TYPE public.app_role AS ENUM ('student', 'teacher', 'parent', 'admin');

-- Create user_roles table
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- RLS policies for user_roles
CREATE POLICY "Users can view their own roles"
  ON public.user_roles
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own role during signup"
  ON public.user_roles
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Remove role column from profiles
ALTER TABLE public.profiles DROP COLUMN IF EXISTS role;

-- Update handle_new_user function to insert into user_roles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert into profiles
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    new.id,
    new.raw_user_meta_data->>'full_name'
  );
  
  -- Insert role into user_roles
  INSERT INTO public.user_roles (user_id, role)
  VALUES (
    new.id,
    (new.raw_user_meta_data->>'role')::app_role
  );
  
  RETURN new;
END;
$$;

-- Create settings table for institute configuration
CREATE TABLE public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_name text NOT NULL DEFAULT 'EduManage',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Insert default settings
INSERT INTO public.settings (institute_name) VALUES ('EduManage');

-- Enable RLS on settings
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read settings
CREATE POLICY "Anyone can view settings"
  ON public.settings
  FOR SELECT
  USING (true);

-- Only admins can update settings
CREATE POLICY "Admins can update settings"
  ON public.settings
  FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

-- Add updated_at trigger for settings
CREATE TRIGGER handle_settings_updated_at
  BEFORE UPDATE ON public.settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Migration: 20251025083554
-- Create storage bucket for profile photos
INSERT INTO storage.buckets (id, name, public) 
VALUES ('profile-photos', 'profile-photos', true)
ON CONFLICT (id) DO NOTHING;

-- Create students table
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  date_of_birth DATE,
  photo_url TEXT,
  address TEXT,
  grade TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create student_subjects table
CREATE TABLE public.student_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.students(id) ON DELETE CASCADE NOT NULL,
  subject_name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(student_id, subject_name)
);

-- Create parents table
CREATE TABLE public.parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.students(id) ON DELETE CASCADE NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  whatsapp_number TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create teachers table
CREATE TABLE public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  photo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create teacher_subjects table
CREATE TABLE public.teacher_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID REFERENCES public.teachers(id) ON DELETE CASCADE NOT NULL,
  subject_name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(teacher_id, subject_name)
);

-- Enable RLS
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_subjects ENABLE ROW LEVEL SECURITY;

-- RLS Policies for students
CREATE POLICY "Admins can manage all students"
  ON public.students FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their own profile"
  ON public.students FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Students can update their own profile"
  ON public.students FOR UPDATE
  USING (auth.uid() = user_id);

-- RLS Policies for student_subjects
CREATE POLICY "Admins can manage student subjects"
  ON public.student_subjects FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their subjects"
  ON public.student_subjects FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.students
    WHERE students.id = student_subjects.student_id
    AND students.user_id = auth.uid()
  ));

-- RLS Policies for parents
CREATE POLICY "Admins can manage all parents"
  ON public.parents FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Parents can view their info"
  ON public.parents FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.students
    WHERE students.id = parents.student_id
    AND students.user_id = auth.uid()
  ));

-- RLS Policies for teachers
CREATE POLICY "Admins can manage all teachers"
  ON public.teachers FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view their own profile"
  ON public.teachers FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Teachers can update their own profile"
  ON public.teachers FOR UPDATE
  USING (auth.uid() = user_id);

-- RLS Policies for teacher_subjects
CREATE POLICY "Admins can manage teacher subjects"
  ON public.teacher_subjects FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view their subjects"
  ON public.teacher_subjects FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.teachers
    WHERE teachers.id = teacher_subjects.teacher_id
    AND teachers.user_id = auth.uid()
  ));

-- Storage policies for profile photos
CREATE POLICY "Anyone can view profile photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'profile-photos');

CREATE POLICY "Authenticated users can upload profile photos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'profile-photos' 
    AND auth.role() = 'authenticated'
  );

CREATE POLICY "Users can update their own photos"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'profile-photos' 
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete their own photos"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'profile-photos' 
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Triggers for updated_at
CREATE TRIGGER update_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_parents_updated_at
  BEFORE UPDATE ON public.parents
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_teachers_updated_at
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Migration: 20251025092342
-- Add enrollment status enum
CREATE TYPE public.enrollment_status AS ENUM ('active', 'inactive', 'graduated');

-- Add student_id and enrollment_status to students table
ALTER TABLE public.students
ADD COLUMN student_id TEXT UNIQUE,
ADD COLUMN enrollment_status enrollment_status DEFAULT 'active';

-- Create a function to generate student IDs
CREATE OR REPLACE FUNCTION generate_student_id()
RETURNS TEXT AS $$
DECLARE
  new_id TEXT;
  max_num INTEGER;
BEGIN
  -- Get the maximum number from existing student IDs
  SELECT COALESCE(MAX(CAST(SUBSTRING(student_id FROM 4) AS INTEGER)), 0)
  INTO max_num
  FROM students
  WHERE student_id ~ '^STU[0-9]+$';
  
  -- Generate new ID
  new_id := 'STU' || LPAD((max_num + 1)::TEXT, 6, '0');
  
  RETURN new_id;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-generate student_id
CREATE OR REPLACE FUNCTION set_student_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.student_id IS NULL THEN
    NEW.student_id := generate_student_id();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_set_student_id
BEFORE INSERT ON students
FOR EACH ROW
EXECUTE FUNCTION set_student_id();

-- Create classes table
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  grade TEXT,
  section TEXT,
  academic_year TEXT,
  teacher_id UUID REFERENCES teachers(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on classes
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

-- Create student_classes junction table (before RLS policies that reference it)
CREATE TABLE public.student_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, class_id)
);

-- Enable RLS on student_classes
ALTER TABLE public.student_classes ENABLE ROW LEVEL SECURITY;

-- RLS policies for classes (now student_classes exists)
CREATE POLICY "Admins can manage classes"
ON public.classes
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view classes"
ON public.classes
FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Students can view their classes"
ON public.classes
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM student_classes sc
    JOIN students s ON s.id = sc.student_id
    WHERE sc.class_id = classes.id
    AND s.user_id = auth.uid()
  )
);

-- RLS policies for student_classes
CREATE POLICY "Admins can manage student classes"
ON public.student_classes
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view student classes"
ON public.student_classes
FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Students can view their own classes"
ON public.student_classes
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = student_classes.student_id
    AND students.user_id = auth.uid()
  )
);

-- Create academic_history table
CREATE TABLE public.academic_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  grade TEXT,
  class_id UUID REFERENCES classes(id),
  gpa DECIMAL(3, 2),
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on academic_history
ALTER TABLE public.academic_history ENABLE ROW LEVEL SECURITY;

-- RLS policies for academic_history
CREATE POLICY "Admins can manage academic history"
ON public.academic_history
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view academic history"
ON public.academic_history
FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Students can view their own academic history"
ON public.academic_history
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = academic_history.student_id
    AND students.user_id = auth.uid()
  )
);

-- Add updated_at trigger for classes
CREATE TRIGGER update_classes_updated_at
BEFORE UPDATE ON public.classes
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

-- Create emergency_contacts table
CREATE TABLE public.emergency_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  whatsapp_number TEXT,
  is_primary BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on emergency_contacts
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;

-- RLS policies for emergency_contacts
CREATE POLICY "Admins can manage emergency contacts"
ON public.emergency_contacts
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their emergency contacts"
ON public.emergency_contacts
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = emergency_contacts.student_id
    AND students.user_id = auth.uid()
  )
);

-- Migration: 20251026030411
-- Create enum for fee frequency
CREATE TYPE fee_frequency AS ENUM ('monthly', 'quarterly', 'annual', 'one_time');

-- Create enum for fee type
CREATE TYPE fee_type_enum AS ENUM ('tuition', 'exam', 'library', 'transport', 'sports', 'laboratory', 'other');

-- Create enum for discount type
CREATE TYPE discount_type AS ENUM ('percentage', 'fixed_amount');

-- Fee structures (templates for different courses/grades)
CREATE TABLE fee_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  grade TEXT,
  academic_year TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fee types and amounts in each structure
CREATE TABLE fee_structure_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_structure_id UUID NOT NULL REFERENCES fee_structures(id) ON DELETE CASCADE,
  fee_type fee_type_enum NOT NULL,
  fee_name TEXT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  frequency fee_frequency NOT NULL,
  is_mandatory BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Student fee assignments
CREATE TABLE student_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_structure_id UUID NOT NULL REFERENCES fee_structures(id),
  total_amount DECIMAL(10, 2) NOT NULL,
  discount_amount DECIMAL(10, 2) DEFAULT 0,
  final_amount DECIMAL(10, 2) NOT NULL,
  academic_year TEXT NOT NULL,
  assigned_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Discounts and scholarships
CREATE TABLE fee_discounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  discount_type discount_type NOT NULL,
  discount_value DECIMAL(10, 2) NOT NULL,
  applicable_fee_types fee_type_enum[],
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Student discount assignments
CREATE TABLE student_discounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  discount_id UUID NOT NULL REFERENCES fee_discounts(id) ON DELETE CASCADE,
  applied_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  expiry_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(student_id, discount_id)
);

-- Late fee configuration
CREATE TABLE late_fee_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_structure_id UUID REFERENCES fee_structures(id) ON DELETE CASCADE,
  grace_period_days INTEGER NOT NULL DEFAULT 5,
  late_fee_type discount_type NOT NULL,
  late_fee_value DECIMAL(10, 2) NOT NULL,
  max_late_fee DECIMAL(10, 2),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fee payments tracking
CREATE TABLE fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  student_fee_id UUID NOT NULL REFERENCES student_fees(id),
  amount DECIMAL(10, 2) NOT NULL,
  payment_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  payment_method TEXT,
  transaction_id TEXT,
  late_fee DECIMAL(10, 2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structure_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_discounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_discounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE late_fee_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_payments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for fee_structures
CREATE POLICY "Admins can manage fee structures"
ON fee_structures FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view fee structures"
ON fee_structures FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role));

-- RLS Policies for fee_structure_items
CREATE POLICY "Admins can manage fee structure items"
ON fee_structure_items FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view fee structure items"
ON fee_structure_items FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role));

-- RLS Policies for student_fees
CREATE POLICY "Admins can manage student fees"
ON student_fees FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their own fees"
ON student_fees FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = student_fees.student_id
    AND students.user_id = auth.uid()
  )
);

-- RLS Policies for fee_discounts
CREATE POLICY "Admins can manage discounts"
ON fee_discounts FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS Policies for student_discounts
CREATE POLICY "Admins can manage student discounts"
ON student_discounts FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their discounts"
ON student_discounts FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = student_discounts.student_id
    AND students.user_id = auth.uid()
  )
);

-- RLS Policies for late_fee_config
CREATE POLICY "Admins can manage late fee config"
ON late_fee_config FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS Policies for fee_payments
CREATE POLICY "Admins can manage payments"
ON fee_payments FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their payments"
ON fee_payments FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students
    WHERE students.id = fee_payments.student_id
    AND students.user_id = auth.uid()
  )
);

-- Triggers for updated_at
CREATE TRIGGER update_fee_structures_updated_at
BEFORE UPDATE ON fee_structures
FOR EACH ROW
EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER update_student_fees_updated_at
BEFORE UPDATE ON student_fees
FOR EACH ROW
EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER update_fee_discounts_updated_at
BEFORE UPDATE ON fee_discounts
FOR EACH ROW
EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER update_late_fee_config_updated_at
BEFORE UPDATE ON late_fee_config
FOR EACH ROW
EXECUTE FUNCTION handle_updated_at();


-- Migration: 20251027032233
-- Create attendance status enum
CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'late', 'excused');

-- Create attendance_records table
CREATE TABLE public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status attendance_status NOT NULL DEFAULT 'present',
  late_arrival_time TIME,
  early_departure_time TIME,
  notes TEXT,
  marked_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(student_id, class_id, attendance_date)
);

-- Enable RLS
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admins can manage all attendance records"
  ON public.attendance_records
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can manage attendance records"
  ON public.attendance_records
  FOR ALL
  USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Students can view their own attendance"
  ON public.attendance_records
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = attendance_records.student_id
        AND students.user_id = auth.uid()
    )
  );

-- Create trigger for updated_at
CREATE TRIGGER handle_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
