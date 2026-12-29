import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PublicHeader } from "@/components/PublicHeader";
import { BrandMark } from "@/components/BrandMark";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { clearUserData } from "@/lib/auth/clearUserSession";
import { MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE } from "@/lib/auth/passwordRules";
import { z } from "zod";
import PhoneSignIn from "@/components/auth/PhoneSignIn";

const authSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Enter your password"),
  fullName: z.string().min(2, "Name must be at least 2 characters").optional(),
});

const signUpSchema = authSchema.extend({
  password: z.string().min(MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE),
});

const ROLES = ["student", "parent", "teacher", "staff", "admin"];

const Auth = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requestedRole = searchParams.get("role") ?? "";
  const role = ROLES.includes(requestedRole) ? requestedRole : "student";
  const isFamily = role === "student" || role === "parent";

  // Stays hidden until the centre has set up SMS.
  const { data: phoneEnabled = false } = useQuery({
    queryKey: ["phone-sign-in-enabled"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("phone-login", { body: { action: "status" } });
      if (error) throw error;
      return Boolean(data?.enabled);
    },
    enabled: isFamily,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const redirectAuthorizedUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
      const selected = roles?.find(entry => entry.role === role)?.role || roles?.[0]?.role;
      if (selected) navigate(`/dashboard/${selected}`);
    };
    void redirectAuthorizedUser();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && event === "SIGNED_IN") {
        setTimeout(() => { void redirectAuthorizedUser(); }, 0);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, role]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFormError("");

    try {
      const validated = authSchema.parse({ email, password });
      
      // Clear any existing session and cached data before new login
      await supabase.auth.signOut();
      queryClient.clear();
      clearUserData();
      
      const { data: signInData, error } = await supabase.auth.signInWithPassword({
        email: validated.email,
        password: validated.password,
      });

      if (error) {
        if (error.message.includes("Invalid login credentials")) {
          setFormError("Invalid email or password. Please try again.");
        } else {
          setFormError(error.message);
        }
      } else {
        const approvalStatus = signInData.session?.user.user_metadata?.approval_status as string | undefined;
        const rejectionReason = signInData.session?.user.user_metadata?.rejection_reason as string | undefined;

        if (approvalStatus === "pending") {
          await supabase.auth.signOut();
          setFormError("Your account is pending admin approval.");
          return;
        }

        if (approvalStatus === "rejected") {
          await supabase.auth.signOut();
          setFormError(`Your account registration was rejected. Reason: ${rejectionReason || "No reason provided"}`);
          return;
        }

        toast({
          title: "Success",
          description: "Signed in successfully!",
        });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        setFormError(error.issues[0].message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFormError("");

    try {
      const validated = signUpSchema.parse({ email, password, fullName });
      
      const redirectUrl = window.location.origin;
      
      const { error } = await supabase.auth.signUp({
        email: validated.email,
        password: validated.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: validated.fullName,
            role: role,
          },
        },
      });

      if (error) {
        if (error.message.includes("already registered")) {
          setFormError("This email is already registered. Please sign in instead.");
        } else {
          setFormError(error.message);
        }
      } else {
        toast({
          title: "Success",
          description: "Check your email to confirm your account before signing in.",
        });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        setFormError(error.issues[0].message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const getRoleTitle = () => {
    return role.charAt(0).toUpperCase() + role.slice(1);
  };

  // Redirect students to self-registration page when they try to sign up
  const handleTabChange = (value: string) => {
    setFormError("");
    if (value === "signup" && role === "student") {
      navigate("/student-signup");
    }
  };

  return (
    <div className="locus-brand brand-page">
      <Helmet>
        <title>Sign In — Locus Learning Centre</title>
        <meta name="description" content="Sign in to Locus Learning Centre — secure portal for students, parents, teachers, and administrators to manage classes, fees, and reports." />
        <link rel="canonical" href="https://locuslearningcentre.com/auth" />
        <meta property="og:title" content="Sign In — Locus Learning Centre" />
        <meta property="og:description" content="Sign in to the Locus Learning Centre tuition management portal." />
        <meta property="og:url" content="https://locuslearningcentre.com/auth" />
        <meta property="og:type" content="website" />
      </Helmet>
      <PublicHeader>
        <Link to="/" className="brand-nav-link inline-flex items-center gap-2 px-2 py-2"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="whitespace-nowrap">Back<span className="hidden sm:inline"> to home</span></span></Link>
      </PublicHeader>

      {/* Main Content */}
      <div className="brand-auth">
        <div className="brand-navy brand-auth-aside" aria-hidden="true"><BrandMark /></div>
      <main className="brand-auth-main">
        <div className="w-full max-w-md">
          <Card className="shadow-large rounded-2xl">
          <CardHeader className="space-y-1">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">
              {getRoleTitle()} Portal
            </h1>
            <CardDescription className="text-base">
              {role === "parent"
                ? "Sign in or create your account to continue"
                : "Sign in to access your account"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs key={role} defaultValue="signin" className="w-full" onValueChange={handleTabChange}>
              {/* The centre sets up staff accounts, so staff can only sign in here. */}
              {isFamily && <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup">
                  {role === "student" ? "Register" : "Sign Up"}
                </TabsTrigger>
              </TabsList>}
              
              <TabsContent value="signin">
                <Tabs defaultValue="email">
                  {isFamily && phoneEnabled && <TabsList className="grid w-full grid-cols-2 mt-2"><TabsTrigger value="email">Email</TabsTrigger><TabsTrigger value="phone">Phone OTP</TabsTrigger></TabsList>}
                  <TabsContent value="email">
                <form onSubmit={handleSignIn} className="space-y-4">
                  {formError && (
                    <Alert variant="destructive">
                      <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="signin-email">Email</Label>
                    <Input
                      id="signin-email"
                      autoComplete="username"
                      type="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="signin-password">Password</Label>
                      <Link to="/reset-password" className="text-sm text-primary underline-offset-4 hover:underline">Forgot password?</Link>
                    </div>
                    <Input
                      id="signin-password"
                      autoComplete="current-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoading}
                  >
                    {isLoading ? "Signing in..." : "Sign In"}
                  </Button>
                </form>
                  </TabsContent>
                  <TabsContent value="phone"><PhoneSignIn onSignedIn={selectedRole => navigate(`/dashboard/${selectedRole}`)} /></TabsContent>
                </Tabs>
              </TabsContent>
              
              {isFamily && <TabsContent value="signup">
                <form onSubmit={handleSignUp} className="space-y-4">
                  {formError && (
                    <Alert variant="destructive">
                      <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Full Name</Label>
                    <Input
                      id="signup-name"
                      autoComplete="name"
                      type="text"
                      placeholder="John Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      autoComplete="email"
                      type="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password</Label>
                    <Input
                      id="signup-password"
                      autoComplete="new-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-describedby="signup-password-rule"
                      required
                    />
                    <p id="signup-password-rule" className="text-sm text-muted-foreground">{PASSWORD_LENGTH_MESSAGE}</p>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoading}
                  >
                    {isLoading ? "Creating account..." : "Create Account"}
                  </Button>
                </form>
              </TabsContent>}
            </Tabs>
          </CardContent>
        </Card>
        </div>
      </main>
      </div>
    </div>
  );
};

export default Auth;
