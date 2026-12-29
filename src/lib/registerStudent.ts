import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/invokeFunction";

export interface NewStudent {
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  grade: string;
  board: string;
  subjects: string[];
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  parentWhatsapp: string;
  photoUrl?: string | null;
}

export interface Registered {
  /** null means the parent already had an account and keeps their sign-in. */
  parentEmailed: boolean | null;
  notEmailed: string[];
}

/** Saves the student, subjects and parent, then creates and emails their sign-ins. Leaves nothing behind when a step fails. */
export const registerStudent = async (person: NewStudent): Promise<Registered> => {
  const { data: student, error: studentError } = await supabase
    .from("students")
    .insert({
      full_name: person.fullName,
      email: person.email,
      phone: person.phone,
      date_of_birth: person.dateOfBirth,
      photo_url: person.photoUrl,
      address: person.address,
      grade: person.grade,
      board: person.board,
    })
    .select("id")
    .single();
  if (studentError) {
    throw new Error(studentError.code === "23505" ? `A student with the email ${person.email} already exists` : studentError.message);
  }

  try {
    const { error: subjectsError } = await supabase
      .from("student_subjects").insert(person.subjects.map((subject_name) => ({ student_id: student.id, subject_name })));
    if (subjectsError) throw subjectsError;

    const { error: parentError } = await supabase.from("parents").insert({
      student_id: student.id,
      full_name: person.parentName,
      email: person.parentEmail,
      phone: person.parentPhone,
      whatsapp_number: person.parentWhatsapp,
    });
    if (parentError) throw parentError;

    const accounts = await invokeFunction("register-student", {
      studentEmail: person.email,
      studentFullName: person.fullName,
      parentEmail: person.parentEmail,
      parentFullName: person.parentName,
      studentId: student.id,
    });
    return {
      parentEmailed: accounts.parentEmailed,
      notEmailed: [
        accounts.studentEmailed === false ? person.email : "",
        accounts.parentEmailed === false ? person.parentEmail : "",
      ].filter(Boolean),
    };
  } catch (error) {
    await supabase.from("students").delete().eq("id", student.id).is("user_id", null);
    throw error;
  }
};
