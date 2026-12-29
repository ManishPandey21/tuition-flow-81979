import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { AlertChoices } from "@/components/alerts/AlertChoices";
import { PhoneAlerts } from "@/components/alerts/PhoneAlerts";
import { AlertList } from "@/components/alerts/AlertList";
import { usePortalRole } from "@/components/RequireRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAlerts } from "@/hooks/useAlerts";
import { useCurrentUser } from "@/hooks/useCurrentUser";

const Notifications = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { alerts, unread, isPending, isError, refetch, markRead } = useAlerts();

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Alerts</h1>
          <p className="mt-2 text-muted-foreground">What is new for you, in one place</p>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>{unread ? `${unread} unread` : "All read"}</CardTitle>
              <Button variant="outline" size="sm" disabled={!unread} onClick={() => markRead({})}>Mark all as read</Button>
            </CardHeader>
            <CardContent className="px-2">
              {isError ? (
                <div role="alert" className="px-4 pb-4 text-sm">
                  <p className="mb-3 text-destructive">Your alerts could not be loaded.</p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
                </div>
              )
                : isPending ? <p className="px-4 pb-4 text-sm text-muted-foreground">Loading…</p>
                : alerts.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground">Nothing yet. New alerts will show here.</p>
                : <AlertList alerts={alerts} onOpen={(alert) => { if (!alert.is_read) markRead({ ids: [alert.id] }); }} />}
            </CardContent>
          </Card>
          <div className="space-y-6">
            {role === "parent" && <PhoneAlerts />}
            <AlertChoices />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Notifications;
