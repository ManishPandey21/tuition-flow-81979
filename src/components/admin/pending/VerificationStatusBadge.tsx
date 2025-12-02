import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Mail } from "lucide-react";

interface VerificationStatusBadgeProps {
  studentVerified: boolean;
  parentVerified: boolean;
}

export const VerificationStatusBadge = ({ studentVerified, parentVerified }: VerificationStatusBadgeProps) => {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        {studentVerified ? (
          <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Student
          </Badge>
        ) : (
          <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">
            <XCircle className="h-3 w-3 mr-1" />
            Student
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-1">
        {parentVerified ? (
          <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Parent
          </Badge>
        ) : (
          <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">
            <XCircle className="h-3 w-3 mr-1" />
            Parent
          </Badge>
        )}
      </div>
    </div>
  );
};
