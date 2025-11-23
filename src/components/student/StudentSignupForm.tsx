import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, Upload, X } from "lucide-react";
import { format } from "date-fns";
import { ApprovalStatus } from "@/types/studentRegistration";

const phoneRegex = /^\+91-\d{10}$/;
const passwordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-={}\[\]:";'<>?,./]).{8,}$/;

const studentSignupSchema = z
  .object({
    firstName: z.string().min(1, "First name is required"),
    middleName: z.string().optional(),
    lastName: z.string().min(1, "Last name is required"),
    dateOfBirth: z.string().refine((value) => {
      const dob = new Date(value);
      if (Number.isNaN(dob.getTime())) return false;
      const today = new Date();
      const age = today.getFullYear() - dob.getFullYear() - (today < new Date(today.getFullYear(), dob.getMonth(), dob.getDate()) ? 1 : 0);
      return age >= 5 && age <= 25;
    }, "Student must be between 5 and 25 years old"),
    gender: z.string().optional(),
    profilePhoto: z.instanceof(File).optional(),
    email: z.string().email("Invalid email address"),
    phoneNumber: z.string().regex(phoneRegex, "Use format +91-XXXXXXXXXX"),
    alternatePhoneNumber: z.string().regex(phoneRegex, "Use format +91-XXXXXXXXXX").optional().or(z.literal("")),
    addressLine1: z.string().min(3, "Address is required"),
    city: z.string().min(2, "City is required"),
    state: z.string().min(2, "State/Province is required"),
    postalCode: z.string().min(4, "Postal code is required"),
    country: z.string().min(2, "Country is required"),
    schoolName: z.string().min(2, "School/Institution is required"),
    grade: z.string().min(1, "Grade/Class is required"),
    board: z.string().min(1, "Board is required"),
    academicYear: z.string().min(4, "Academic year is required"),
    rollNumber: z.string().optional(),
    previousSchool: z.string().optional(),
    parentName: z.string().min(2, "Parent/Guardian name is required"),
    parentRelationship: z.string().min(2, "Relationship is required"),
    parentEmail: z.string().email("Invalid parent email"),
    parentPhone: z.string().regex(phoneRegex, "Use format +91-XXXXXXXXXX"),
    occupation: z.string().optional(),
    username: z.string().min(4, "Username must be at least 4 characters"),
    password: z.string().regex(passwordRegex, "Password must have 8 chars, uppercase, number, special"),
    confirmPassword: z.string(),
    securityQuestion: z.string().min(5, "Security question is required"),
    securityAnswer: z.string().min(2, "Security answer is required"),
    emergencyContactName: z.string().min(2, "Emergency contact is required"),
    emergencyContactNumber: z.string().regex(phoneRegex, "Use format +91-XXXXXXXXXX"),
    bloodGroup: z.string().optional(),
    medicalConditions: z.string().optional(),
    specialRequirements: z.string().optional(),
    terms: z.boolean().refine((val) => val === true, "You must accept terms"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type StudentSignupFormData = z.infer<typeof studentSignupSchema>;

export const StudentSignupForm = () => {
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const form = useForm<StudentSignupFormData>({
    resolver: zodResolver(studentSignupSchema),
    defaultValues: {
      firstName: "",
      middleName: "",
      lastName: "",
      dateOfBirth: "",
      gender: "",
      email: "",
      phoneNumber: "",
      alternatePhoneNumber: "",
      addressLine1: "",
      city: "",
      state: "",
      postalCode: "",
      country: "India",
      schoolName: "",
      grade: "",
      board: "",
      academicYear: "",
      rollNumber: "",
      previousSchool: "",
      parentName: "",
      parentRelationship: "",
      parentEmail: "",
      parentPhone: "",
      occupation: "",
      username: "",
      password: "",
      confirmPassword: "",
      securityQuestion: "",
      securityAnswer: "",
      emergencyContactName: "",
      emergencyContactNumber: "",
      bloodGroup: "",
      medicalConditions: "",
      specialRequirements: "",
      terms: false,
    },
  });

  const steps = useMemo(
    () => [
      { title: "Personal", description: "Basic student info" },
      { title: "Contact", description: "Addresses and numbers" },
      { title: "Academic", description: "School details" },
      { title: "Parent", description: "Guardian contacts" },
      { title: "Security", description: "Login & consent" },
    ],
    []
  );

  const handlePhotoChange = (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Photo too large",
        description: "Profile photo must be under 5MB",
        variant: "destructive",
      });
      return;
    }
    form.setValue("profilePhoto", file);
    const reader = new FileReader();
    reader.onloadend = () => setPhotoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const subscription = form.watch((value, info) => {
      if (info.name === "profilePhoto" && value.profilePhoto instanceof File) {
        handlePhotoChange(value.profilePhoto);
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const goNext = () => setStep((prev) => Math.min(prev + 1, steps.length - 1));
  const goBack = () => setStep((prev) => Math.max(prev - 1, 0));

  const onSubmit = async (values: StudentSignupFormData) => {
    setIsSubmitting(true);
    try {
      const { data: duplicate } = await supabase
        .from("student_registrations")
        .select("id,email,username")
        .or(`email.eq.${values.email},username.eq.${values.username}`)
        .maybeSingle();

      if (duplicate) {
        toast({
          title: "Already registered",
          description: "A student with this email or username already exists.",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      let uploadedPhotoUrl: string | null = null;
      if (values.profilePhoto) {
        const ext = values.profilePhoto.name.split(".").pop();
        const fileName = `${values.username || values.email}-${Date.now()}.${ext}`;
        const path = `student-self/${fileName}`;
        const { error: uploadError } = await supabase.storage
          .from("profile-photos")
          .upload(path, values.profilePhoto);
        if (uploadError) {
          throw uploadError;
        }
        const { data: urlData } = supabase.storage
          .from("profile-photos")
          .getPublicUrl(path);
        uploadedPhotoUrl = urlData.publicUrl;
      }

      const payload = {
        first_name: values.firstName,
        middle_name: values.middleName || null,
        last_name: values.lastName,
        date_of_birth: values.dateOfBirth,
        gender: values.gender || null,
        profile_photo_url: uploadedPhotoUrl,
        email: values.email,
        phone_number: values.phoneNumber,
        alternate_phone_number: values.alternatePhoneNumber || null,
        address_line1: values.addressLine1,
        city: values.city,
        state: values.state,
        postal_code: values.postalCode,
        country: values.country,
        school_name: values.schoolName,
        grade: values.grade,
        board: values.board,
        academic_year: values.academicYear,
        roll_number: values.rollNumber || null,
        previous_school: values.previousSchool || null,
        parent_name: values.parentName,
        parent_relationship: values.parentRelationship,
        parent_email: values.parentEmail,
        parent_phone: values.parentPhone,
        occupation: values.occupation || null,
        username: values.username,
        password: values.password,
        security_question: values.securityQuestion,
        security_answer: values.securityAnswer,
        emergency_contact_name: values.emergencyContactName,
        emergency_contact_number: values.emergencyContactNumber,
        blood_group: values.bloodGroup || null,
        medical_conditions: values.medicalConditions || null,
        special_requirements: values.specialRequirements || null,
        approval_status: "pending" as ApprovalStatus,
        registration_source: "self_signup",
        registration_date: format(new Date(), "yyyy-MM-dd'T'HH:mm:ssxxx"),
      };

      const { error } = await supabase.from("student_registrations").insert(payload);
      if (error) throw error;

      await supabase.functions.invoke("notify-student-registration", {
        body: { email: values.email, fullName: `${values.firstName} ${values.lastName}` },
      });
      await supabase.functions.invoke("notify-admin-new-student", {
        body: { email: values.email, fullName: `${values.firstName} ${values.lastName}` },
      });

      toast({
        title: "Registration submitted",
        description: "Registration submitted. Awaiting admin approval.",
      });
      form.reset();
      setPhotoPreview(null);
      setStep(0);
    } catch (err: any) {
      toast({
        title: "Submission failed",
        description: err?.message || "Could not submit registration",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepFields = () => {
    switch (step) {
      case 0:
        return (
          <div className="grid md:grid-cols-2 gap-4">
            <FormField control={form.control} name="firstName" render={({ field }) => (
              <FormItem>
                <FormLabel>First Name</FormLabel>
                <FormControl><Input {...field} placeholder="First name" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="middleName" render={({ field }) => (
              <FormItem>
                <FormLabel>Middle Name</FormLabel>
                <FormControl><Input {...field} placeholder="Middle name" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="lastName" render={({ field }) => (
              <FormItem>
                <FormLabel>Last Name</FormLabel>
                <FormControl><Input {...field} placeholder="Last name" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="dateOfBirth" render={({ field }) => (
              <FormItem>
                <FormLabel>Date of Birth</FormLabel>
                <FormControl><Input type="date" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="gender" render={({ field }) => (
              <FormItem>
                <FormLabel>Gender</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />
            <div className="space-y-2">
              <FormLabel>Profile Photo (optional)</FormLabel>
              <div className="flex items-center gap-3">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={photoPreview || undefined} />
                  <AvatarFallback>Photo</AvatarFallback>
                </Avatar>
                <div className="flex gap-2">
                  <LabelledFileInput onFile={(file) => handlePhotoChange(file)} />
                  {photoPreview && (
                    <Button variant="ghost" size="icon" onClick={() => { form.setValue("profilePhoto", undefined); setPhotoPreview(null); }}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      case 1:
        return (
          <div className="grid md:grid-cols-2 gap-4">
            <FormField control={form.control} name="email" render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl><Input type="email" placeholder="student@example.com" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="phoneNumber" render={({ field }) => (
              <FormItem>
                <FormLabel>Phone Number</FormLabel>
                <FormControl><Input placeholder="+91-XXXXXXXXXX" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="alternatePhoneNumber" render={({ field }) => (
              <FormItem>
                <FormLabel>Alternate Phone</FormLabel>
                <FormControl><Input placeholder="+91-XXXXXXXXXX" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="addressLine1" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Address</FormLabel>
                <FormControl><Textarea placeholder="Street address" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="city" render={({ field }) => (
              <FormItem>
                <FormLabel>City</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="state" render={({ field }) => (
              <FormItem>
                <FormLabel>State/Province</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="postalCode" render={({ field }) => (
              <FormItem>
                <FormLabel>Postal Code</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="country" render={({ field }) => (
              <FormItem>
                <FormLabel>Country</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
        );
      case 2:
        return (
          <div className="grid md:grid-cols-2 gap-4">
            <FormField control={form.control} name="schoolName" render={({ field }) => (
              <FormItem>
                <FormLabel>Current School/Institution</FormLabel>
                <FormControl><Input {...field} placeholder="School name" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="grade" render={({ field }) => (
              <FormItem>
                <FormLabel>Grade/Class/Standard</FormLabel>
                <FormControl><Input {...field} placeholder="10" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="board" render={({ field }) => (
              <FormItem>
                <FormLabel>Board</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl><SelectTrigger><SelectValue placeholder="Select board" /></SelectTrigger></FormControl>
                  <SelectContent>
                    <SelectItem value="ICSE">ICSE</SelectItem>
                    <SelectItem value="CBSE">CBSE</SelectItem>
                    <SelectItem value="IGCSE">IGCSE</SelectItem>
                    <SelectItem value="IB">IB</SelectItem>
                    <SelectItem value="State Board">State Board</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="academicYear" render={({ field }) => (
              <FormItem>
                <FormLabel>Academic Year</FormLabel>
                <FormControl><Input {...field} placeholder="2024-2025" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="rollNumber" render={({ field }) => (
              <FormItem>
                <FormLabel>Roll Number (optional)</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="previousSchool" render={({ field }) => (
              <FormItem>
                <FormLabel>Previous School Details</FormLabel>
                <FormControl><Textarea {...field} placeholder="Add any previous school information" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
        );
      case 3:
        return (
          <div className="grid md:grid-cols-2 gap-4">
            <FormField control={form.control} name="parentName" render={({ field }) => (
              <FormItem>
                <FormLabel>Parent/Guardian Name</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="parentRelationship" render={({ field }) => (
              <FormItem>
                <FormLabel>Relationship</FormLabel>
                <FormControl><Input {...field} placeholder="Father/Mother/Guardian" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="parentEmail" render={({ field }) => (
              <FormItem>
                <FormLabel>Parent Email</FormLabel>
                <FormControl><Input type="email" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="parentPhone" render={({ field }) => (
              <FormItem>
                <FormLabel>Parent Phone</FormLabel>
                <FormControl><Input placeholder="+91-XXXXXXXXXX" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="occupation" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Occupation (optional)</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="emergencyContactName" render={({ field }) => (
              <FormItem>
                <FormLabel>Emergency Contact Name</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="emergencyContactNumber" render={({ field }) => (
              <FormItem>
                <FormLabel>Emergency Contact Number</FormLabel>
                <FormControl><Input placeholder="+91-XXXXXXXXXX" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="bloodGroup" render={({ field }) => (
              <FormItem>
                <FormLabel>Blood Group</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="medicalConditions" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Medical Conditions/Allergies</FormLabel>
                <FormControl><Textarea {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="specialRequirements" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Special Requirements</FormLabel>
                <FormControl><Textarea {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
        );
      case 4:
      default:
        return (
          <div className="grid md:grid-cols-2 gap-4">
            <FormField control={form.control} name="username" render={({ field }) => (
              <FormItem>
                <FormLabel>Desired Username</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="password" render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl><Input type="password" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="confirmPassword" render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm Password</FormLabel>
                <FormControl><Input type="password" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="securityQuestion" render={({ field }) => (
              <FormItem>
                <FormLabel>Security Question</FormLabel>
                <FormControl><Input {...field} placeholder="Your first school?" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="securityAnswer" render={({ field }) => (
              <FormItem>
                <FormLabel>Security Answer</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="terms" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <div className="flex items-start space-x-3 rounded-md border p-4">
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <div className="space-y-1">
                    <FormLabel>Accept Terms & Conditions</FormLabel>
                    <p className="text-sm text-muted-foreground">I agree to the platform policies and confirm the information provided is accurate.</p>
                  </div>
                </div>
                <FormMessage />
              </FormItem>
            )} />
          </div>
        );
    }
  };

  return (
    <Card className="shadow-large">
      <CardHeader>
        <CardTitle>Student Self Registration</CardTitle>
        <CardDescription>Submit your details to request access. An admin will approve your account.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
          {steps.map((item, index) => (
            <div key={item.title} className={`p-3 rounded-lg border ${index === step ? "border-primary bg-primary/5" : "border-border"}`}>
              <div className="text-sm font-semibold text-foreground">Step {index + 1}</div>
              <div className="text-base font-bold">{item.title}</div>
              <div className="text-xs text-muted-foreground">{item.description}</div>
            </div>
          ))}
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {renderStepFields()}
            <div className="flex items-center justify-between pt-4">
              <Button type="button" variant="outline" onClick={goBack} disabled={step === 0 || isSubmitting}>
                Back
              </Button>
              {step < steps.length - 1 ? (
                <Button
                  type="button"
                  onClick={async () => {
                    const valid = await form.trigger();
                    if (valid) goNext();
                  }}
                >
                  Next
                </Button>
              ) : (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit Registration
                </Button>
              )}
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};

const LabelledFileInput = ({ onFile }: { onFile: (file?: File) => void }) => (
  <Label className="cursor-pointer">
    <div className="flex items-center gap-2 px-3 py-2 bg-primary text-primary-foreground rounded-md text-sm">
      <Upload className="h-4 w-4" /> Upload Photo
    </div>
    <Input type="file" className="hidden" accept="image/*" onChange={(event) => onFile(event.target.files?.[0])} />
  </Label>
);

export default StudentSignupForm;
