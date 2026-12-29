import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, Upload, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { invokeFunction } from "@/lib/invokeFunction";

const teacherSchema = z.object({
  fullName: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address").max(255),
  phone: z.string().min(10, "Phone number must be at least 10 digits").max(20),
  subjects: z.string().min(2, "At least one subject specialization is required").max(500),
});

type TeacherFormData = z.infer<typeof teacherSchema>;

export const TeacherRegistrationForm = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const form = useForm<TeacherFormData>({
    resolver: zodResolver(teacherSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      subjects: "",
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

  const onSubmit = async (data: TeacherFormData) => {
    setIsSubmitting(true);
    let savedTeacherId: string | undefined;
    try {
      let photoUrl = null;

      // Upload photo if provided
      if (photoFile) {
        const fileExt = photoFile.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const filePath = `teachers/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('profile-photos')
          .upload(filePath, photoFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('profile-photos')
          .getPublicUrl(filePath);

        photoUrl = publicUrl;
      }

      // Insert teacher record
      const { data: teacher, error: teacherError } = await supabase
        .from('teachers')
        .insert({
          full_name: data.fullName,
          email: data.email,
          phone: data.phone,
          photo_url: photoUrl,
        })
        .select()
        .single();

      if (teacherError) throw teacherError;
      savedTeacherId = teacher.id;

      // Insert subjects
      const subjects = data.subjects.split(',').map(s => s.trim()).filter(Boolean);
      const subjectsData = subjects.map(subject => ({
        teacher_id: teacher.id,
        subject_name: subject,
      }));

      const { error: subjectsError } = await supabase
        .from('teacher_subjects')
        .insert(subjectsData);

      if (subjectsError) throw subjectsError;

      // Create auth account for teacher
      const { emailed } = await invokeFunction('register-teacher', {
        email: data.email,
        fullName: data.fullName,
        teacherId: teacher.id,
      });

      toast({
        title: "Teacher registered successfully",
        description: emailed
          ? `Sign-in details were emailed to ${data.email}.`
          : `The account is ready, but the sign-in email could not be sent to ${data.email}. Ask them to use Forgot password on the sign-in page.`,
      });

      form.reset();
      removePhoto();
    } catch (error: any) {
      // Leave nothing half-registered, so the form can be corrected and sent again.
      if (savedTeacherId) await supabase.from('teachers').delete().eq('id', savedTeacherId).is('user_id', null);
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
        <CardTitle>Teacher Registration</CardTitle>
        <CardDescription>Register a new teacher with subject specialization</CardDescription>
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

            {/* Teacher Information */}
            <div className="grid md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input placeholder="John Smith" {...field} />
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
                      <Input type="email" placeholder="teacher@example.com" {...field} />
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
                name="subjects"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Subject Specializations (comma-separated)</FormLabel>
                    <FormControl>
                      <Input placeholder="Mathematics, Physics, Chemistry" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Register Teacher
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};