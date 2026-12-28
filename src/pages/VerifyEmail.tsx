import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Clock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Where the link in a verification email ends up. It only reports what the server already did. */
const VerifyEmail = () => {
  const [params] = useSearchParams();
  const other = params.get("type") === "parent" ? "student" : "parent";

  const results = {
    verified: { icon: CheckCircle, tone: "text-green-700", title: "Email verified", text: "Both email addresses are verified. The centre will review the registration and email you once it is approved." },
    waiting: { icon: Clock, tone: "text-yellow-800", title: "Email verified", text: `Thank you. We are still waiting for the ${other}'s email address. Please ask them to open the link we sent them.` },
    expired: { icon: Clock, tone: "text-yellow-800", title: "This link has expired", text: "Verification links work for 7 days. Contact the centre and ask them to send you a new one." },
    invalid: { icon: XCircle, tone: "text-destructive", title: "This link doesn't work", text: "It may be incomplete, or a newer email may have replaced it. Open the link in the latest email from us, or contact the centre." },
    error: { icon: XCircle, tone: "text-destructive", title: "Something went wrong", text: "We couldn't verify your email just now. Please open the link again in a few minutes." },
  };
  const status = params.get("status");
  const { icon: Icon, tone, title, text } = results[status && Object.keys(results).includes(status) ? (status as keyof typeof results) : "invalid"];

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <Icon className={`mx-auto h-12 w-12 ${tone}`} aria-hidden="true" />
          <CardTitle><h1>{title}</h1></CardTitle>
          <CardDescription>{text}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild><Link to="/">Go to the home page</Link></Button>
        </CardContent>
      </Card>
    </main>
  );
};

export default VerifyEmail;
