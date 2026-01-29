import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Download, TrendingUp, TrendingDown, Award } from "lucide-react";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

interface ReportData {
  studentName: string;
  studentId: string;
  grade: string;
  academicYear: string;
  overallAverage: number;
  overallGrade: string;
  subjects: {
    subject: string;
    average: number;
    grade: string;
    testsCompleted: number;
    trend: number;
  }[];
  attendance: {
    percentage: number;
    present: number;
    total: number;
  };
  remarks: string;
  strengths: string[];
  improvements: string[];
}

interface PerformanceReportCardProps {
  data: ReportData;
}

export function PerformanceReportCard({ data }: PerformanceReportCardProps) {
  const { data: branding } = useBrandingSettings();
  
  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    // In a real app, this would generate a PDF
    handlePrint();
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex justify-end gap-2 mb-4 print:hidden">
        <Button onClick={handlePrint} variant="outline">
          Print Report
        </Button>
        <Button onClick={handleDownload}>
          <Download className="h-4 w-4 mr-2" />
          Download PDF
        </Button>
      </div>

      <Card className="print:shadow-none">
        <CardHeader className="text-center border-b">
          <div className="mb-4">
            <h1 className="text-3xl font-bold">{branding?.instituteName || "Locus Learning Centre"}</h1>
            <p className="text-muted-foreground">Academic Performance Report</p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-left">
            <div>
              <p className="text-sm text-muted-foreground">Student Name</p>
              <p className="font-semibold">{data.studentName}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Student ID</p>
              <p className="font-semibold">{data.studentId}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Grade</p>
              <p className="font-semibold">{data.grade}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Academic Year</p>
              <p className="font-semibold">{data.academicYear}</p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {/* Overall Performance */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-muted rounded-lg">
            <div>
              <p className="text-sm text-muted-foreground mb-1">Overall Average</p>
              <p className="text-3xl font-bold">{data.overallAverage.toFixed(1)}%</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Overall Grade</p>
              <Badge className="text-xl px-4 py-2">{data.overallGrade}</Badge>
            </div>
          </div>

          {/* Subject-wise Performance */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Subject-wise Performance</h3>
            <div className="space-y-3">
              {data.subjects.map((subject) => (
                <div
                  key={subject.subject}
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div className="flex-1">
                    <p className="font-medium">{subject.subject}</p>
                    <p className="text-sm text-muted-foreground">
                      {subject.testsCompleted} tests completed
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-lg font-semibold">{subject.average.toFixed(1)}%</p>
                      <Badge variant="outline">{subject.grade}</Badge>
                    </div>
                    {subject.trend !== 0 && (
                      <div className="flex items-center gap-1">
                        {subject.trend > 0 ? (
                          <TrendingUp className="h-4 w-4 text-green-500" />
                        ) : (
                          <TrendingDown className="h-4 w-4 text-red-500" />
                        )}
                        <span
                          className={`text-sm ${
                            subject.trend > 0 ? "text-green-500" : "text-red-500"
                          }`}
                        >
                          {subject.trend > 0 ? "+" : ""}
                          {subject.trend.toFixed(1)}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attendance */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Attendance</h3>
            <div className="p-4 border rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Attendance Rate</p>
                  <p className="text-2xl font-bold">{data.attendance.percentage.toFixed(1)}%</p>
                  <p className="text-sm text-muted-foreground">
                    {data.attendance.present} / {data.attendance.total} days
                  </p>
                </div>
                <Badge
                  variant={
                    data.attendance.percentage >= 90
                      ? "default"
                      : data.attendance.percentage >= 75
                      ? "secondary"
                      : "destructive"
                  }
                  className="text-lg px-4 py-2"
                >
                  {data.attendance.percentage >= 90
                    ? "Excellent"
                    : data.attendance.percentage >= 75
                    ? "Good"
                    : "Needs Improvement"}
                </Badge>
              </div>
            </div>
          </div>

          {/* Strengths */}
          {data.strengths.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Award className="h-5 w-5 text-green-500" />
                Strengths
              </h3>
              <ul className="list-disc list-inside space-y-2 p-4 bg-green-50 dark:bg-green-950/20 rounded-lg">
                {data.strengths.map((strength, index) => (
                  <li key={index} className="text-sm">
                    {strength}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Areas for Improvement */}
          {data.improvements.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-4">Areas for Improvement</h3>
              <ul className="list-disc list-inside space-y-2 p-4 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
                {data.improvements.map((improvement, index) => (
                  <li key={index} className="text-sm">
                    {improvement}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Remarks */}
          {data.remarks && (
            <div>
              <h3 className="text-lg font-semibold mb-4">Teacher's Remarks</h3>
              <div className="p-4 border rounded-lg">
                <p className="text-sm">{data.remarks}</p>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="pt-6 border-t text-center text-sm text-muted-foreground">
            <p>Generated on {new Date().toLocaleDateString()}</p>
            <p className="mt-2">This is a computer-generated report</p>
          </div>
        </CardContent>
      </Card>

      {/* Print Styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .max-w-4xl, .max-w-4xl * {
            visibility: visible;
          }
          .max-w-4xl {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
