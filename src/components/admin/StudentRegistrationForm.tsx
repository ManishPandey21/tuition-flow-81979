import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Upload, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { invokeFunction } from "@/lib/invokeFunction";

const studentSchema = z.object({
  fullName: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address").max(255),
  phone: z.string().min(10, "Phone number must be at least 10 digits").max(20),
  dateOfBirth: z.string().min(1, "Date of birth is required"),
  address: z.string().min(5, "Address must be at least 5 characters").max(500),
  grade: z.string().min(1, "Grade is required").max(50),
  board: z.string().min(1, "Board is required"),
  subjects: z.string().min(2, "At least one subject is required").max(500),
  parentName: z.string().min(2, "Parent name must be at least 2 characters").max(100),
  parentEmail: z.string().email("Invalid parent email").max(255),
  parentPhone: z.string().min(10, "Parent phone must be at least 10 digits").max(20),
  parentWhatsapp: z.string().min(10, "WhatsApp number must be at least 10 digits").max(20),
});

type StudentFormData = z.infer<typeof studentSchema>;

export const StudentRegistrationForm = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const form = useForm<StudentFormData>({
    resolver: zodResolver(studentSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      dateOfBirth: "",
      address: "",
      grade: "",
      board: "",
      subjects: "",
      parentName: "",
      parentEmail: "",
      parentPhone: "",
      parentWhatsapp: "",
    },
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Photo must be less than 5MB",
          variant: "destructive",
        });
        return;
      }
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const onSubmit = async (data: StudentFormData) => {
    setIsSubmitting(true);
    let savedStudentId: string | undefined;
    try {
      let photoUrl = null;

      // Upload photo if provided
      if (photoFile) {
        const fileExt = photoFile.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const filePath = `students/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('profile-photos')
          .upload(filePath, photoFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('profile-photos')
          .getPublicUrl(filePath);

        photoUrl = publicUrl;
      }

      // Insert student record
      const { data: student, error: studentError } = await supabase
        .from('students')
        .insert({
          full_name: data.fullName,
          email: data.email,
          phone: data.phone,
          date_of_birth: data.dateOfBirth,
          photo_url: photoUrl,
          address: data.address,
          grade: data.grade,
          board: data.board,
        })
        .select()
        .single();

      if (studentError) throw studentError;
      savedStudentId = student.id;

      // Insert subjects
      const subjects = data.subjects.split(',').map(s => s.trim()).filter(Boolean);
      const subjectsData = subjects.map(subject => ({
        student_id: student.id,
        subject_name: subject,
      }));

      const { error: subjectsError } = await supabase
        .from('student_subjects')
        .insert(subjectsData);

      if (subjectsError) throw subjectsError;

      // Insert parent record
      const { error: parentError } = await supabase
        .from('parents')
        .insert({
          student_id: student.id,
          full_name: data.parentName,
          email: data.parentEmail,
          phone: data.parentPhone,
          whatsapp_number: data.parentWhatsapp,
        });

      if (parentError) throw parentError;

      // Create auth accounts for student and parent
      const accounts = await invokeFunction('register-student', {
        studentEmail: data.email,
        studentFullName: data.fullName,
        parentEmail: data.parentEmail,
        parentFullName: data.parentName,
        studentId: student.id,
      });

      const notEmailed = [
        accounts.studentEmailed === false && data.email,
        accounts.parentEmailed === false && data.parentEmail,
      ].filter(Boolean);
      toast({
        title: "Student registered successfully",
        description: notEmailed.length > 0
          ? `The accounts are ready, but the sign-in email could not be sent to ${notEmailed.join(" or ")}. Ask them to use Forgot password on the sign-in page.`
          : accounts.parentEmailed === null
            ? "Sign-in details were emailed to the student. The parent keeps their existing sign-in."
            : "Sign-in details were emailed to the student and the parent.",
      });

      form.reset();
      removePhoto();
    } catch (error: any) {
      // Leave nothing half-registered, so the form can be corrected and sent again.
      if (savedStudentId) await supabase.from('students').delete().eq('id', savedStudentId).is('user_id', null);
      toast({
        title: "Registration failed",
        description: `${error.message}. Nothing was saved.`.replace("..", "."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Student Registration</CardTitle>
        <CardDescription>Register a new student with parent/guardian information</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Photo Upload */}
            <div className="flex flex-col items-center gap-4">
              <Avatar className="w-24 h-24">
                <AvatarImage src={photoPreview || undefined} />
                <AvatarFallback>Photo</AvatarFallback>
              </Avatar>
              <div className="flex gap-2">
                <Label htmlFor="photo" className="cursor-pointer">
                  <div className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90">
                    <Upload className="w-4 h-4" />
                    Upload Photo
                  </div>
                  <Input
                    id="photo"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                </Label>
                {photoPreview && (
                  <Button aria-label="Remove photo" type="button" variant="outline" size="sm" onClick={removePhoto}>
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>

            {/* Student Information */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Student Information</h3>
              <div className="grid md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="fullName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl>
                        <Input placeholder="John Doe" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="student@example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone</FormLabel>
                      <FormControl>
                        <Input placeholder="+1234567890" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dateOfBirth"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date of Birth</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="grade"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Grade/Class</FormLabel>
                      <FormControl>
                        <Input placeholder="Grade 10" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="board"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Board</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select board" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="CBSE">CBSE</SelectItem>
                          <SelectItem value="ICSE">ICSE</SelectItem>
                          <SelectItem value="IGCSE">IGCSE</SelectItem>
                          <SelectItem value="IB">IB</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="subjects"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subjects (comma-separated)</FormLabel>
                      <FormControl>
                        <Input placeholder="Math, Science, English" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Address</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Full address" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Parent/Guardian Information */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Parent/Guardian Information</h3>
              <div className="grid md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="parentName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Parent Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Jane Doe" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="parentEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Parent Email</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="parent@example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="parentPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Parent Phone</FormLabel>
                      <FormControl>
                        <Input placeholder="+1234567890" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="parentWhatsapp"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>WhatsApp Number</FormLabel>
                      <FormControl>
                        <Input placeholder="+1234567890" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Register Student
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};