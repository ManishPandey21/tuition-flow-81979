import { useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarCheck, ChartNoAxesCombined, Check, CheckCircle2, GraduationCap, Mail, MapPin, Menu, MessageSquare, Phone, ShieldCheck, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import classroom from "@/assets/locus-classroom.webp";

const features = [
  { icon: BookOpen, label: "LEARN WITH DIRECTION", title: "Keep homework on track.", text: "Keep lessons moving with assignments, online submissions, and feedback from your teachers.", tag: "Learning & assignments" },
  { icon: ChartNoAxesCombined, label: "SEE YOUR PROGRESS", title: "Track your child’s progress.", text: "Bring test results, subject-wise performance, and report cards together for a clearer picture of learning.", tag: "Tests & performance" },
  { icon: ShieldCheck, label: "SECURE PORTAL", title: "Personal access for your family.", text: "Students and linked parents have their own account access after registration is reviewed and approved.", tag: "Student & parent accounts" },
  { icon: MessageSquare, label: "STAY CONNECTED", title: "Stay connected with teachers.", text: "Stay in touch through teacher messages and centre announcements, without losing track of important updates.", tag: "Communication & updates" },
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
  const [reduceMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const name = branding?.instituteName || "Locus Learning Centre";
  const nav = [{ label: "Benefits", href: "#learning" }, { label: "For parents", href: "#parents" }, { label: "How it works", href: "#getting-started" }, { label: "Fees", href: "#fees" }, { label: "Contact", href: "#contact" }];
  return (
    <div className="locus-landing bg-background text-foreground">
      <Helmet>
        <title>{name} — Learning with clarity. Progress with confidence.</title>
        <meta name="description" content="Connect learning, assignments, attendance, and academic progress at Locus Learning Centre. A clear, connected experience for students and parents." />
        <link rel="canonical" href="https://locuslearningcentre.com/" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Outfit:wght@400;500;600;700&display=swap" />
        <meta property="og:title" content={`${name} — Learning with clarity`} />
        <meta property="og:description" content="A clear, connected learning experience for students and parents. Assignments, progress, attendance, and communication in one place." />
        <meta property="og:url" content="https://locuslearningcentre.com/" />
        <meta property="og:type" content="website" />
      </Helmet>
      <header className="landing-header">
        <div className="landing-container flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} alt="" width={44} height={44} className="h-11 w-11 rounded-md object-contain shrink-0" />
            <span className="landing-brand">{name}<span>LEARNING. CONNECTED.</span><span className="sr-only">home page</span></span>
          </Link>
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-5">
            {nav.map(item => <Button key={item.href} variant="link" asChild className="px-0 text-foreground text-sm"><a href={item.href}>{item.label}</a></Button>)}
          </nav>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild className="hidden sm:inline-flex"><Link to="/auth">Sign in <ArrowUpRight /></Link></Button>
            <Button asChild className="hidden sm:inline-flex"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation">{menuOpen ? <X /> : <Menu />}</Button>
          </div>
        </div>
        {menuOpen && <nav id="mobile-navigation" aria-label="Mobile navigation" className="landing-container flex flex-col gap-2 py-5 border-t lg:hidden">
          {nav.map(item => <Button key={item.href} variant="ghost" asChild className="justify-start" onClick={() => setMenuOpen(false)}><a href={item.href}>{item.label}</a></Button>)}
          <Button variant="outline" asChild><Link to="/auth">Sign in <ArrowUpRight /></Link></Button>
          <Button asChild><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
        </nav>}
      </header>
      <main>
        <section className="landing-hero">
          <img src={classroom} alt="Illustrative classroom scene of a teacher helping two students with their studies" width={1920} height={1024} className="landing-hero-image" fetchPriority="high" />
          <div className="landing-container relative">
            <div className="landing-hero-copy">
              <p className="landing-eyebrow"><span /> WHERE STUDENTS THRIVE, PARENTS STAY INFORMED</p>
              <h1>{name}</h1>
              <p className="landing-hero-promise">Help your child learn<br /><span>with confidence.</span></p>
              <p className="landing-hero-description">Follow assignments, track academic progress, and stay connected with teachers — all in one place.</p>
              <div className="flex flex-wrap gap-3 mt-7">
                <Button asChild size="lg"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button>
                <Button asChild variant="outline" size="lg"><a href="#getting-started">See how it works <ArrowUpRight /></a></Button>
              </div>
              <ul className="landing-trust" aria-label="Enrollment benefits">{["Secure registration", "Parent portal access", "Progress tracking"].map(benefit => <li key={benefit}><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />{benefit}</li>)}</ul>
            </div>
          </div>
          <div className="landing-photo-caption"><BookOpen className="h-4 w-4" /><span>Focus on learning.<br /><strong>Stay connected to progress.</strong></span></div>
        </section>
        <section className="landing-proof border-b" aria-label="Connected learning benefits">
          <div className="landing-container grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[{ icon: GraduationCap, title: "Student-focused learning", text: "Assignments, tests, and feedback" }, { icon: ChartNoAxesCombined, title: "Progress you can follow", text: "Subject insights and report cards" }, { icon: ShieldCheck, title: "Parents in the picture", text: "Attendance, fees, and updates" }].map(item => <div className="flex items-center gap-4" key={item.title}><item.icon className="h-6 w-6 text-primary shrink-0" strokeWidth={1.6} /><div><h2 className="text-base font-semibold">{item.title}</h2><p className="text-sm text-muted-foreground mt-1">{item.text}</p></div></div>)}
          </div>
        </section>
        <section id="learning" className="landing-section">
          <div className="landing-container">
            <div className="landing-section-heading"><div><p className="landing-eyebrow">THE LEARNING EXPERIENCE</p><h2>More clarity.<br />More room to grow.</h2></div><p>From the next assignment to the bigger picture, keep the important parts of learning connected.</p></div>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
              {features.map((feature, i) => <article className="landing-feature" key={feature.title}><div className="flex items-center justify-between"><div className="landing-feature-icon"><feature.icon className="h-6 w-6" strokeWidth={1.6} /></div><span className="text-sm text-muted-foreground">0{i + 1}</span></div><p className="landing-eyebrow mt-9">{feature.label}</p><h3>{feature.title}</h3><p className="landing-feature-description">{feature.text}</p><div className="landing-feature-tag"><CheckCircle2 className="h-4 w-4 text-primary" />{feature.tag}</div></article>)}
            </div>
          </div>
        </section>
        <section id="parents" className="landing-parent-section">
          <div className="landing-container grid lg:grid-cols-2 gap-12 lg:gap-24 items-center">
            <div><p className="landing-eyebrow">FOR PARENTS</p><h2>Stay involved.<br />Without the guesswork.</h2><p className="landing-body-copy mt-5">Be part of your child's learning journey with a clear view of the details that matter, all from your parent account.</p><ul className="space-y-4 mt-7">{["Follow attendance and academic performance", "Keep up with homework and report cards", "View assigned fees and payment history", "Switch between your enrolled children"].map(text => <li key={text} className="flex items-start gap-3"><Check className="h-5 w-5 text-primary shrink-0 mt-0.5" />{text}</li>)}</ul><Button asChild variant="link" className="px-0 mt-7"><Link to="/auth?role=parent">Open the parent portal <ArrowRight /></Link></Button></div>
            <div className="landing-parent-visual" aria-label="Parent portal overview illustration">
              <div className="flex items-center justify-between border-b pb-5"><div className="flex items-center gap-3"><span className="landing-feature-icon"><GraduationCap className="h-5 w-5" /></span><div><strong className="block">Your child's learning</strong><span className="text-sm text-muted-foreground">Connected, in one place</span></div></div><ShieldCheck className="h-5 w-5 text-primary" /></div>
              <div className="landing-portal-row"><ChartNoAxesCombined /><div><strong>Academic progress</strong><p>Subject performance & report cards</p></div><ArrowUpRight /></div>
              <div className="landing-portal-row"><CalendarCheck /><div><strong>Attendance</strong><p>A clear view of every school month</p></div><ArrowUpRight /></div>
              <div className="landing-portal-row"><BookOpen /><div><strong>Homework</strong><p>Assignments & submission status</p></div><ArrowUpRight /></div>
              <div className="landing-portal-row"><Wallet /><div><strong>Fees & payments</strong><p>Assigned fees & payment history</p></div><ArrowUpRight /></div>
              <p className="text-xs text-muted-foreground pt-4 border-t">Illustrative overview · Your account shows your child's records.</p>
            </div>
          </div>
        </section>
        <section id="getting-started" className="landing-section">
          <div className="landing-container">
            <div className="landing-section-heading"><div><p className="landing-eyebrow">GETTING STARTED</p><h2>A thoughtful start.<br />A simple next step.</h2></div><p>Registration is reviewed by the centre, so students and parents start with the right account access.</p></div>
            <div className="grid md:grid-cols-3 gap-8 mt-12">
              {[{ title: "Register your child", text: "Complete the registration form with student, academic, and parent details." }, { title: "Receive your account access", text: "The centre reviews your details before approving and creating your account." }, { title: "Learn and track progress", text: "Sign in to follow assignments, attendance, results, and updates from your teachers." }].map((step, i) => <div key={step.title} className="landing-step"><span>0{i + 1}</span><h3>{step.title}</h3><p>{step.text}</p></div>)}
            </div>
            <div className="landing-fees" id="fees"><div><p className="landing-eyebrow">FEES, WITH CLARITY</p><h3>The right fee structure for your class.</h3><p>After approval, view your assigned tuition fees and payment history in your account.</p></div><Button asChild variant="outline"><Link to="/student-signup">Start your registration <ArrowRight /></Link></Button></div>
          </div>
        </section>
        {branding?.promoVideoUrl && <section id="centre" className="landing-centre-section"><div className="landing-container grid md:grid-cols-2 gap-10 items-center"><div><p className="landing-eyebrow">MEET LOCUS</p><h2>A closer look at<br />your learning centre.</h2><p className="landing-body-copy mt-5">Get to know {name} before taking your next step.</p><Button asChild variant="link" className="px-0 mt-5"><Link to="/student-signup">Join the learning community <ArrowRight /></Link></Button></div><div className="w-full max-w-xs mx-auto overflow-hidden rounded-lg"><video src={branding.promoVideoUrl} autoPlay={!reduceMotion} muted loop playsInline controls preload="metadata" className="w-full" aria-label={`${name} promotional video`} /></div></div></section>}
        <section className="landing-section" id="questions"><div className="landing-container grid lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-20"><div><p className="landing-eyebrow">A LITTLE MORE CLARITY</p><h2>Your questions,<br />answered.</h2><p className="landing-body-copy mt-4">The essentials before you get started.</p></div><Accordion type="single" collapsible>{faqs.map(([question, answer], i) => <AccordionItem key={question} value={`faq-${i}`}><AccordionTrigger className="text-left text-base py-6 gap-4">{question}</AccordionTrigger><AccordionContent className="text-muted-foreground leading-relaxed">{answer}</AccordionContent></AccordionItem>)}</Accordion></div></section>
        <section id="contact" aria-labelledby="contact-heading" className="landing-section border-t bg-muted/30">
          <div className="landing-container grid lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-20">
            <div>
              <p className="landing-eyebrow">CONTACT</p>
              <h2 id="contact-heading" className="mt-3">Get in touch.</h2>
              <p className="landing-body-copy mt-4">Anita Nale</p>
            </div>
            <address className="not-italic min-w-0 space-y-6">
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><Phone className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Phone</h3><Button asChild variant="link" className="px-0 h-auto mt-2 text-base"><a href="tel:+919886024988">+91 98860 24988 <ArrowUpRight className="h-4 w-4" /></a></Button></div>
              </div>
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><Mail className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Email</h3><Button asChild variant="link" className="px-0 h-auto mt-2 text-base max-w-full whitespace-normal break-all text-left"><a href="mailto:Support@locuslearningcentre.com">Support@locuslearningcentre.com</a></Button></div>
              </div>
              <div className="flex items-start gap-4">
                <span className="landing-feature-icon"><MapPin className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-semibold text-muted-foreground">Address</h3><p className="mt-2 leading-relaxed">#805, Block 10, Cluster D,<br />Suncity Appartment, Sarjapura outer ring road,<br />PO Agara, Bangalore 560102</p></div>
              </div>
            </address>
          </div>
        </section>
        <section className="landing-cta"><div className="landing-container flex flex-col md:flex-row md:items-center justify-between gap-8"><div><p className="landing-eyebrow">YOUR NEXT CHAPTER</p><h2>Let's move learning forward.</h2><p>A clearer experience for students. A closer connection for parents.</p></div><Button asChild variant="secondary" size="lg" className="self-start shrink-0 md:self-center"><Link to="/student-signup">Enroll your child <ArrowRight /></Link></Button></div></section>
      </main>
      <footer className="landing-footer"><div className="landing-container"><div className="grid md:grid-cols-[2fr_1fr_1fr] gap-10 pb-10"><div><Link to="/" className="flex items-center gap-3"><img src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} alt="" width={40} height={40} className="h-10 w-10 rounded-md object-contain" /><span className="landing-brand">{name}</span></Link><p className="text-muted-foreground text-sm mt-4 max-w-xs leading-relaxed">Learning with clarity.<br />Progress with confidence.</p></div><div><h3 className="text-sm font-semibold mb-4">Explore</h3><div className="flex flex-col items-start gap-2">{[...nav, ...(branding?.promoVideoUrl ? [{ label: "About the centre", href: "#centre" }] : []), { label: "Questions", href: "#questions" }].map(item => <Button asChild variant="link" key={item.href} className="text-muted-foreground p-0 h-auto font-normal"><a href={item.href}>{item.label}</a></Button>)}</div></div><div><h3 className="text-sm font-semibold mb-4">Your portal</h3><div className="flex flex-col items-start gap-2">{["student", "parent", "teacher", "admin"].map(role => <Button asChild variant="link" className="text-muted-foreground p-0 h-auto font-normal capitalize" key={role}><Link to={`/auth?role=${role}`}>{role} sign in <ArrowUpRight className="h-3 w-3" /></Link></Button>)}</div></div></div><div className="border-t pt-6 flex flex-col sm:flex-row gap-3 justify-between text-xs text-muted-foreground"><p>© {new Date().getFullYear()} {name}. All rights reserved.</p><p>Students. Parents. Teachers. Connected.</p></div></div></footer>
    </div>
  );
};
export default Landing;
