import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { StudentSignupForm } from "@/components/student/StudentSignupForm";
import { PublicHeader } from "@/components/PublicHeader";

const StudentSignupPage = () => {
  return (
    <div className="locus-brand brand-page">
      <Helmet>
        <title>Student Registration — Locus Learning Centre</title>
        <meta name="description" content="Register as a new student at Locus Learning Centre. Submit your details for admin approval and receive login credentials by email." />
        <link rel="canonical" href="https://locuslearningcentre.com/student-signup" />
        <meta property="og:title" content="Student Registration — Locus Learning Centre" />
        <meta property="og:description" content="Register as a new student at Locus Learning Centre — admin reviews and emails login credentials." />
        <meta property="og:url" content="https://locuslearningcentre.com/student-signup" />
        <meta property="og:type" content="website" />
      </Helmet>
      <PublicHeader>
        <Link to="/" className="brand-nav-link inline-flex items-center gap-2 px-2 py-2"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="whitespace-nowrap">Back<span className="hidden sm:inline"> to home</span></span></Link>
      </PublicHeader>

      <main className="container mx-auto px-4 py-10">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="max-w-3xl">
            <p className="text-lg font-semibold">Registration requires admin approval before login is enabled.</p>
            <p className="mt-1 text-muted-foreground">Provide accurate information to avoid delays. You will receive email updates after submission.</p>
          </div>
          <StudentSignupForm />
        </div>
      </main>
    </div>
  );
};

export default StudentSignupPage;
