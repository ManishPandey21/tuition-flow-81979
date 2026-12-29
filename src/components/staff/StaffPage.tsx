import type { ReactNode } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { PageLoading } from "@/components/PageLoading";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useStaffAccount, type StaffAccount, type StaffArea } from "@/lib/staffAccess";

/** Frame for every staff page. Shows the page only if the account is on and has the area; the database rules protect the data. */
export const StaffPage = ({ title, about, area, children }: {
  title: string; about: string; area?: StaffArea; children: ReactNode | ((account: StaffAccount) => ReactNode);
}) => {
  const user = useCurrentUser();
  const { data: account, isPending, isError, refetch } = useStaffAccount();
  if (isPending) return <PageLoading />;

  const problem = isError ? "Your account could not be checked. Check your connection and try again."
    : !account?.is_active ? "Your staff account is switched off. Please speak to the centre's administrator."
    : area && !account.permissions.includes(area) ? "Your account does not include this area. The centre's administrator can add it."
    : null;

  return (
    <DashboardLayout role="staff" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{title}</h1>
          <p className="mt-1 text-muted-foreground">{about}</p>
        </div>
        {problem ? (
          <div role="alert" className="space-y-3 rounded-lg border bg-card p-6">
            <p>{problem}</p>
            {isError && <Button variant="outline" onClick={() => refetch()}>Try again</Button>}
          </div>
        ) : typeof children === "function" ? children(account!) : children}
      </div>
    </DashboardLayout>
  );
};
