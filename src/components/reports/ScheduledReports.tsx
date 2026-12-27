import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Clock, Play, Pause, Trash2, Mail, Calendar } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";

const ScheduledReports = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch scheduled reports
  const { data: scheduledReports = [] } = useQuery({
    queryKey: ['scheduled-reports'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('scheduled_reports')
        .select('*, report_configurations(name, report_type)')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    }
  });

  // Toggle report status
  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from('scheduled_reports')
        .update({ is_active: isActive })
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheduled-reports'] });
      toast({
        title: "Status updated",
        description: "Report schedule has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update report status.",
        variant: "destructive",
      });
    }
  });

  // Delete report
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('scheduled_reports')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheduled-reports'] });
      toast({
        title: "Report deleted",
        description: "Scheduled report has been removed.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete report.",
        variant: "destructive",
      });
    }
  });

  const getScheduleLabel = (scheduleType: string, cronExpression: string | null) => {
    switch (scheduleType) {
      case 'daily':
        return 'Daily at 9:00 AM';
      case 'weekly':
        return 'Every Monday at 9:00 AM';
      case 'monthly':
        return 'First day of each month';
      case 'custom':
        return cronExpression || 'Custom schedule';
      default:
        return 'Unknown';
    }
  };

  const getFormatBadgeColor = (format: string) => {
    switch (format) {
      case 'pdf':
        return 'bg-red-500/10 text-red-700 border-red-500/20';
      case 'excel':
        return 'bg-green-500/10 text-green-700 border-green-500/20';
      case 'csv':
        return 'bg-blue-500/10 text-blue-700 border-blue-500/20';
      default:
        return '';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Scheduled Reports</CardTitle>
              <CardDescription>Manage automated report generation and delivery</CardDescription>
            </div>
            <Button>
              <Clock className="w-4 h-4 mr-2" />
              New Schedule
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {scheduledReports.length === 0 ? (
            <div className="text-center py-12">
              <Clock className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No scheduled reports</h3>
              <p className="text-muted-foreground mb-4">
                Create automated reports to receive regular updates
              </p>
              <Button>Create First Schedule</Button>
            </div>
          ) : (
            <div className="space-y-4">
              {scheduledReports.map((report) => (
                <Card key={report.id}>
                  <CardContent className="pt-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h4 className="font-semibold text-lg">{report.name}</h4>
                          <Badge className={getFormatBadgeColor(report.format)}>
                            {report.format.toUpperCase()}
                          </Badge>
                          <Badge variant={report.is_active ? "default" : "secondary"}>
                            {report.is_active ? "Active" : "Paused"}
                          </Badge>
                        </div>

                        <div className="grid md:grid-cols-2 gap-4 mt-4">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="w-4 h-4" />
                            <span>{getScheduleLabel(report.schedule_type, report.cron_expression)}</span>
                          </div>

                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Mail className="w-4 h-4" />
                            <span>
                              {Array.isArray(report.recipients) && report.recipients.length > 0
                                ? `${report.recipients.length} recipient(s)`
                                : 'No recipients'}
                            </span>
                          </div>
                        </div>

                        {report.last_run_at && (
                          <div className="mt-3 text-sm text-muted-foreground">
                            Last run: {new Date(report.last_run_at).toLocaleString()}
                          </div>
                        )}

                        {report.next_run_at && report.is_active && (
                          <div className="mt-1 text-sm text-muted-foreground">
                            Next run: {new Date(report.next_run_at).toLocaleString()}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Switch
                          checked={report.is_active}
                          aria-label="Report schedule is active"
                          onCheckedChange={(checked) => 
                            toggleMutation.mutate({ id: report.id, isActive: checked })
                          }
                        />
                        <Button aria-label="Run report now"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            toast({
                              title: "Running report",
                              description: "Report is being generated...",
                            });
                          }}
                        >
                          <Play className="w-4 h-4" />
                        </Button>
                        <Button aria-label="Delete scheduled report"
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteMutation.mutate(report.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ScheduledReports;
