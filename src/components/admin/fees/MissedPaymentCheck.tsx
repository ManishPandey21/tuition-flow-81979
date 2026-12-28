import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { invokeFunction } from "@/lib/invokeFunction";
import { Loader2, SearchCheck } from "lucide-react";
import { toast } from "sonner";

interface Finding {
  student: string;
  amount: number;
  paymentId: string;
  outcome: "credited" | "review";
}

interface CheckResult {
  checked: number;
  failed: number;
  more: boolean;
  days: number;
  findings: Finding[];
}

const FindingList = ({ title, findings }: { title: string; findings: Finding[] }) =>
  findings.length === 0 ? null : (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 space-y-1">
        {findings.map((finding) => (
          <li key={finding.paymentId}>
            {finding.student}: ₹{finding.amount.toFixed(2)} <span className="font-mono text-xs">({finding.paymentId})</span>
          </li>
        ))}
      </ul>
    </div>
  );

/** Asks Razorpay about unfinished payments and credits the ones that were paid. */
export const MissedPaymentCheck = ({ onCredited }: { onCredited: () => void }) => {
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  const check = async () => {
    setIsChecking(true);
    try {
      const data: CheckResult = await invokeFunction("reconcile-online-payments");
      setResult(data);
      if (data.findings.some((finding) => finding.outcome === "credited")) onCredited();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The check could not run");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <Card className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">Missed payments</h3>
          <p className="text-sm text-muted-foreground max-w-prose">
            Asks Razorpay about unfinished payments and open payment links, and credits the ones that were paid. No emails are sent.
          </p>
        </div>
        <Button variant="outline" onClick={check} disabled={isChecking}>
          {isChecking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
          {isChecking ? "Checking..." : "Check for missed payments"}
        </Button>
      </div>
      <div role="status" className="space-y-3 text-sm">
        {result && (
          <>
            <p>
              Checked {result.checked} from the last {result.days} days.
              {result.findings.length === 0 && result.failed === 0 && " No missed payments found."}
              {result.failed > 0 && ` ${result.failed} could not be checked, so please try again.`}
              {result.more && " There are older ones that this check did not reach."}
            </p>
            <FindingList title="Credited now" findings={result.findings.filter((finding) => finding.outcome === "credited")} />
            <FindingList
              title="Paid, but not credited: more than the fee still owes. You may have entered it by hand already, so compare it with Payment History."
              findings={result.findings.filter((finding) => finding.outcome === "review")}
            />
          </>
        )}
      </div>
    </Card>
  );
};
