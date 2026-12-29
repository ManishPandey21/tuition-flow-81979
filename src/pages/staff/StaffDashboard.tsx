import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { StaffPage } from "@/components/staff/StaffPage";
import { STAFF_AREAS } from "@/lib/staffAccess";

const StaffDashboard = () => (
  <StaffPage title="Staff Dashboard" about="The parts of the centre you look after">
    {(account) => {
      const areas = STAFF_AREAS.filter(({ area }) => account.permissions.includes(area));
      if (!areas.length) return <p className="rounded-lg border bg-card p-6">No areas have been added to your account yet. The centre's administrator can add them.</p>;
      return (
        <ul className="grid gap-4 md:grid-cols-2">
          {areas.map(({ area, label, about, path, icon: Icon }) => (
            <li key={area}>
              <Link to={path} className="flex h-full items-center gap-4 rounded-lg border bg-card p-6 shadow-soft transition-smooth hover:bg-secondary">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary"><Icon className="h-5 w-5 text-primary-foreground" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{label}</span><span className="block text-sm text-muted-foreground">{about}</span></span>
                <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      );
    }}
  </StaffPage>
);

export default StaffDashboard;
