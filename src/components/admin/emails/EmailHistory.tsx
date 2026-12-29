import DOMPurify from "dompurify";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, Eye, RefreshCw, Mail, CheckCircle, XCircle, Clock, AlertCircle } from "lucide-react";
import { format } from "date-fns";

export const EmailHistory = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedEmail, setSelectedEmail] = useState<any>(null);

  const { data: sentEmails, isLoading, refetch } = useQuery({
    queryKey: ["email-logs", startDate, endDate],
    queryFn: async () => {
      let query = supabase
        .from("email_logs")
        .select("*")
        .order("sent_at", { ascending: false });

      if (startDate) {
        query = query.gte("sent_at", `${startDate}T00:00:00+05:30`);
      }

      if (endDate) {
        query = query.lte("sent_at", `${endDate}T23:59:59.999+05:30`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const term = searchTerm.trim().toLowerCase();
  const emailLogs = sentEmails?.filter(({ subject, recipients }) =>
    !term || subject.toLowerCase().includes(term) ||
    (Array.isArray(recipients) ? recipients as { name?: string; email?: string }[] : [])
      .some(({ name, email }) => `${name ?? ""} ${email ?? ""}`.toLowerCase().includes(term)));

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'sent':
        return <CheckCircle className="w-4 h-4 text-green-700" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-700" />;
      case 'sending':
        return <Clock className="w-4 h-4 text-blue-700" />;
      case 'partially_sent':
        return <AlertCircle className="w-4 h-4 text-yellow-800" />;
      default:
        return <Mail className="w-4 h-4" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      sent: "default",
      failed: "destructive",
      sending: "secondary",
      partially_sent: "outline",
    };
    return <Badge variant={variants[status] || "secondary"}>{status}</Badge>;
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="space-y-4">
          <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
            <div className="space-y-2 sm:col-span-2 xl:col-span-1">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Subject or recipient" className="pl-9" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="startDate">Sent from</Label>
              <Input id="startDate" type="date" max={endDate || undefined} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">Sent to</Label>
              <Input id="endDate" type="date" min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <Button onClick={() => refetch()} variant="outline" className="justify-self-start">
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {isLoading ? (
          <Card className="p-6 text-center">
            <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          </Card>
        ) : emailLogs && emailLogs.length > 0 ? (
          emailLogs.map((log) => (
            <Card key={log.id} className="p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(log.status)}
                    <h3 className="font-semibold text-lg">{log.subject}</h3>
                    {getStatusBadge(log.status)}
                  </div>

                  <div className="text-sm text-muted-foreground space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Recipients:</span>
                      <span>{log.total_recipients}</span>
                      <Badge variant="outline" className="ml-2">{log.recipient_type}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Sent:</span>
                      <span>{format(new Date(log.sent_at), "PPp")}</span>
                    </div>
                    {log.delivery_stats && typeof log.delivery_stats === 'object' && (
                      <div className="flex items-center gap-4 mt-2">
                        <span className="flex items-center gap-1">
                          <CheckCircle className="w-3 h-3 text-green-700" />
                          Sent: {(log.delivery_stats as any).sent || 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <CheckCircle className="w-3 h-3 text-blue-700" />
                          Delivered: {(log.delivery_stats as any).delivered || 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-primary" />
                          Opened: {(log.delivery_stats as any).opened || 0}
                        </span>
                        {((log.delivery_stats as any).bounced || 0) > 0 && (
                          <span className="flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 text-yellow-800" />
                            Bounced: {(log.delivery_stats as any).bounced}
                          </span>
                        )}
                        {((log.delivery_stats as any).failed || 0) > 0 && (
                          <span className="flex items-center gap-1">
                            <XCircle className="w-3 h-3 text-red-700" />
                            Failed: {(log.delivery_stats as any).failed}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedEmail(log)}
                >
                  <Eye className="w-4 h-4 mr-2" />
                  View Details
                </Button>
              </div>
            </Card>
          ))
        ) : (
          <Card className="p-12 text-center">
            <Mail className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">No email logs found</p>
          </Card>
        )}
      </div>

      {selectedEmail && (
        <Dialog open onOpenChange={() => setSelectedEmail(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle>Email Details</DialogTitle>
            </DialogHeader>

            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-6">
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">Subject</div>
                  <div className="text-lg font-semibold">{selectedEmail.subject}</div>
                </div>

                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">Status</div>
                  {getStatusBadge(selectedEmail.status)}
                </div>

                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">
                    Recipients ({selectedEmail.total_recipients})
                  </div>
                  <div className="max-h-48 overflow-y-auto border rounded p-3 space-y-1">
                    {selectedEmail.recipients.map((recipient: any, index: number) => (
                      <div key={index} className="text-sm flex items-center justify-between">
                        <span>{recipient.name}</span>
                        <span className="text-muted-foreground">{recipient.email}</span>
                        <Badge variant="outline">{recipient.type}</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">Email Body</div>
                  <div
                    className="border rounded p-4 prose prose-sm max-w-none"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(selectedEmail.body, { USE_PROFILES: { html: true } }) }}
                  />
                </div>

                {selectedEmail.attachments && selectedEmail.attachments.length > 0 && (
                  <div>
                    <div className="text-sm font-medium text-muted-foreground mb-2">
                      Attachments ({selectedEmail.attachments.length})
                    </div>
                    <div className="space-y-2">
                      {selectedEmail.attachments.map((att: any, index: number) => (
                        <div key={index} className="flex items-center gap-2 text-sm">
                          <Badge variant="outline">{att.type}</Badge>
                          <span>{att.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};