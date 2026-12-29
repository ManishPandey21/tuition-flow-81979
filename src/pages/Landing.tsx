import { InViewVideo } from "@/components/InViewVideo";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarCheck, ChartNoAxesCombined, Check, Mail, MapPin, Menu, MessageSquare, Phone, ShieldCheck, Wallet, X } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { PublicHeader } from "@/components/PublicHeader";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import classroom from "@/assets/locus-classroom-round.webp";

const features = [
  { icon: BookOpen, title: "Keep homework on track.", text: "Keep lessons moving with assignments, online submissions, and feedback from your teachers." },
  { icon: ChartNoAxesCombined, title: "Track your child’s progress.", text: "Bring test results, subject-wise performance, and report cards together for a clearer picture of learning." },
  { icon: ShieldCheck, title: "Personal access for your family.", text: "Students and linked parents have their own account access after registration is reviewed and approved." },
  { icon: MessageSquare, title: "Stay connected with teachers.", text: "Stay in touch through teacher messages and centre announcements, without losing track of important updates." },
];
const faqs = [
  ["How do I register a student?", "Select Enroll your child and complete the registration form with the student's and parent's details. Your application is reviewed by the centre before account access is enabled."],
  ["When will I receive my login details?", "After admin approval, login credentials will be automatically generated and sent to your registered email address. Please check your inbox and spam folder."],
  ["Can parents follow their child's progress?", "Yes. Linked parent accounts can view attendance, assignments, academic performance, report cards, and fee information. Parents with multiple enrolled children can switch between them."],
  ["Where can I find the tuition fees?", "Fees depend on your student's class and assigned fee structure. Once your account is approved, you can view assigned fees and payment history in your portal. Contact the centre for details before enrolling."],
];

const Landing = () => {
  const { data: branding } = useBrandingSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const name = branding?.instituteName || "Locus Learning Centre";
  const nav = [{ label: "Benefits", href: "#learning" }, { label: "For parents", href: "#parents" }, { label: "How it works", href: "#getting-started" }, { label: "Fees", href: "#fees" }, { label: "Contact", href: "#contact" }];
  return (
    <div className="locus-brand locus-landing bg-background text-foreground">
      <Helmet>
        <title>{name} — Learning with clarity. Progress with confidence.</title>
        <meta name="description" content="Connect learning, assignments, attendance, and academic progress at Locus Learning Centre. A clear, connected experience for students and parents." />
        <link rel="canonical" href="https://locuslearningcentre.com/" />
        <meta property="og:title" content={`${name} — Learning with clarity`} />
        <meta property="og:description" content="A clear, connected learning experience for students and parents. Assignments, progress, attendance, and communication in one place." />
        <meta property="og:url" content="https://locuslearningcentre.com/" />
        <meta property="og:type" content="website" />
      </Helmet>
      <PublicHeader below={menuOpen && (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="landing-container mt-4 flex flex-col gap-1 border-t border-border pb-3 pt-4 lg:hidden">
          {nav.map(item => <a key={item.href} href={item.href} className="brand-nav-link py-3" onClick={() => setMenuOpen(false)}>{item.label}</a>)}
          <Button variant="outline" asChild className="mt-3"><Link to="/auth">Sign in</Link></Button>
          <Button asChild className="mt-2"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
        </nav>
      )}>
        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {nav.map(item => <a key={item.href} href={item.href} className="brand-nav-link">{item.label}</a>)}
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/auth" className="brand-nav-link hidden px-3 py-2 sm:inline-block">Sign in</Link>
          <Button asChild className="hidden sm:inline-flex"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation">{menuOpen ? <X /> : <Menu />}</Button>
        </div>
      </PublicHeader>
      <main>
        <section className="brand-navy landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <h1>Help your child learn with confidence.</h1>
              <p className="landing-hero-description">Follow assignments, track academic progress, and stay connected with teachers — all in one place.</p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Button asChild size="lg"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
                <Button asChild variant="outline" size="lg"><a href="#getting-started">See how it works</a></Button>
              </div>
            </div>
            <div className="landing-ring">
              <img src={classroom} alt="Illustrative classroom scene of a teacher helping two students with their studies" width={900} height={900} fetchPriority="high" />
            </div>
          </div>
        </section>
        <section id="learning" className="landing-section">
          <div className="landing-container landing-split">
            <div className="landing-split-heading"><h2>More clarity. More room to grow.</h2><p className="landing-body-copy mt-5">From the next assignment to the bigger picture, keep the important parts of learning connected.</p></div>
            <ul className="landing-rows">
              {features.map(feature => <li key={feature.title}><feature.icon className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" /><div><h3>{feature.title}</h3><p>{feature.text}</p></div></li>)}
            </ul>
          </div>
        </section>
        <section id="parents" className="landing-parent-section">
          <div className="landing-container grid lg:grid-cols-2 gap-12 lg:gap-24 items-center">
            <div><h2>Stay involved, without the guesswork.</h2><p className="landing-body-copy mt-5">Be part of your child's learning journey with a clear view of the details that matter, all from your parent account.</p><ul className="space-y-4 mt-7">{["Follow attendance and academic performance", "Keep up with homework and report cards", "View assigned fees and payment history", "Switch between your enrolled children"].map(text => <li key={text} className="flex items-start gap-3"><Check className="h-5 w-5 text-primary shrink-0 mt-0.5" />{text}</li>)}</ul><Button asChild variant="link" className="px-0 mt-7"><Link to="/auth?role=parent">Open the parent portal <ArrowRight /></Link></Button></div>
            <div className="landing-parent-visual brand-navy" aria-label="Parent portal overview illustration">
              <div className="flex items-center justify-between border-b pb-5"><div className="flex items-center gap-3"><BrandMark className="h-12 w-12" /><div><strong className="block">Your child's learning</strong><span className="text-sm text-muted-foreground">Connected, in one place</span></div></div></div>
              <div className="landing-portal-row"><ChartNoAxesCombined /><div><strong>Academic progress</strong><p>Subject performance & report cards</p></div></div>
              <div className="landing-portal-row"><CalendarCheck /><div><strong>Attendance</strong><p>A clear view of every school month</p></div></div>
              <div className="landing-portal-row"><BookOpen /><div><strong>Homework</strong><p>Assignments & submission status</p></div></div>
              <div className="landing-portal-row"><Wallet /><div><strong>Fees & payments</strong><p>Assigned fees & payment history</p></div></div>
              <p className="text-xs text-muted-foreground pt-4 border-t">Illustrative overview · Your account shows your child's records.</p>
            </div>
          </div>
        </section>
        <section id="getting-started" className="landing-section">
          <div className="landing-container">
            <div className="landing-section-heading"><div><h2>A thoughtful start. A simple next step.</h2></div><p>Registration is reviewed by the centre, so students and parents start with the right account access.</p></div>
            <ol className="landing-steps">
              {[{ title: "Register your child", text: "Complete the registration form with student, academic, and parent details." }, { title: "Receive your account access", text: "The centre reviews your details before approving and creating your account." }, { title: "Learn and track progress", text: "Sign in to follow assignments, attendance, results, and updates from your teachers." }].map((step, i) => <li key={step.title}><span aria-hidden="true">{i + 1}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}
            </ol>
            <div className="landing-fees" id="fees"><div><h3>The right fee structure for your class.</h3><p>After approval, view your assigned tuition fees and payment history in your account.</p></div><Button asChild variant="outline"><Link to="/student-signup">Start your registration <ArrowRight /></Link></Button></div>
          </div>
        </section>
        {branding?.promoVideoUrl && <section id="centre" className="landing-centre-section"><div className="landing-container grid md:grid-cols-2 gap-10 items-center"><div><h2>A closer look at your learning centre.</h2><p className="landing-body-copy mt-5">Get to know {name} before taking your next step.</p><Button asChild variant="link" className="px-0 mt-5"><Link to="/student-signup">Join the learning community <ArrowRight /></Link></Button></div><div className="w-full max-w-xs mx-auto overflow-hidden rounded-lg"><InViewVideo src={branding.promoVideoUrl} poster={branding.logoDarkUrl} className="w-full" aria-label={`${name} promotional video`} /></div></div></section>}
        <section className="landing-section" id="questions"><div className="landing-container grid lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-20"><div><h2>Your questions, answered.</h2><p className="landing-body-copy mt-4">The essentials before you get started.</p></div><Accordion type="single" collapsible>{faqs.map(([question, answer], i) => <AccordionItem key={question} value={`faq-${i}`}><AccordionTrigger className="text-left text-base py-6 gap-4">{question}</AccordionTrigger><AccordionContent className="text-muted-foreground leading-relaxed">{answer}</AccordionContent></AccordionItem>)}</Accordion></div></section>
        <section id="contact" aria-labelledby="contact-heading" className="landing-section landing-contact">
          <div className="landing-container grid lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-20">
            <div>

              <h2 id="contact-heading" className="mt-3">Get in touch.</h2>
              <p className="landing-body-copy mt-4">Anita Nale</p>
            </div>
            <address className="not-italic min-w-0 space-y-6">
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><Phone aria-hidden="true" className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Phone</h3><Button asChild variant="link" className="px-0 h-auto mt-2 text-base"><a href="tel:+919886024988">+91 98860 24988 <ArrowUpRight className="h-4 w-4" /></a></Button></div>
              </div>
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><Mail aria-hidden="true" className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Email</h3><Button asChild variant="link" className="px-0 h-auto mt-2 text-base max-w-full whitespace-normal break-all text-left"><a href="mailto:Support@locuslearningcentre.com">Support@locuslearningcentre.com</a></Button></div>
              </div>
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><MapPin aria-hidden="true" className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Address</h3><p className="mt-2 leading-relaxed">#805, Block 10, Cluster D,<br />Suncity Appartment, Sarjapura outer ring road,<br />PO Agara, Bangalore 560102</p></div>
              </div>
            </address>
          </div>
        </section>
        <section className="landing-cta brand-navy"><div className="landing-container flex flex-col md:flex-row md:items-center justify-between gap-8"><div><h2>Let's move learning forward.</h2><p>A clearer experience for students. A closer connection for parents.</p></div><Button asChild size="lg" className="self-start shrink-0 md:self-center"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button></div></section>
      </main>
      <footer className="landing-footer brand-navy"><div className="landing-container"><div className="grid md:grid-cols-[2fr_1fr_1fr] gap-10 pb-10"><div><Link to="/" className="flex items-center gap-3"><BrandMark className="h-14 w-14" /><span className="landing-brand">{name}</span></Link><p className="text-muted-foreground text-sm mt-4 max-w-xs leading-relaxed">Learning with clarity.<br />Progress with confidence.</p></div><div><h3 className="text-sm font-semibold mb-4">Explore</h3><div className="flex flex-col items-start gap-2">{[...nav, ...(branding?.promoVideoUrl ? [{ label: "About the centre", href: "#centre" }] : []), { label: "Questions", href: "#questions" }].map(item => <Button asChild variant="link" key={item.href} className="text-muted-foreground p-0 h-auto font-normal"><a href={item.href}>{item.label}</a></Button>)}</div></div><div><h3 className="text-sm font-semibold mb-4">Your portal</h3><div className="flex flex-col items-start gap-2">{["student", "parent", "teacher", "staff", "admin"].map(role => <Button asChild variant="link" className="text-muted-foreground p-0 h-auto font-normal capitalize" key={role}><Link to={`/auth?role=${role}`}>{role} sign in <ArrowUpRight className="h-3 w-3" /></Link></Button>)}</div></div></div><div className="border-t pt-6 flex flex-col sm:flex-row gap-3 justify-between text-xs text-muted-foreground"><p>© {new Date().getFullYear()} {name}. All rights reserved.</p><p>Students. Parents. Teachers. Connected.</p></div></div></footer>
    </div>
  );
};
export default Landing;
