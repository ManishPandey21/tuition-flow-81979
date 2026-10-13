import DOMPurify from "dompurify";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Send, X } from "lucide-react";
import type { EmailData, EmailRecipient } from "./EmailComposer";

interface EmailPreviewProps {
  emailData: EmailData;
  recipients: EmailRecipient[];
  onClose: () => void;
  onSend: () => void;
  sending: boolean;
}

export const EmailPreview = ({ emailData, recipients, onClose, onSend, sending }: EmailPreviewProps) => {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Email Preview</DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground">Recipients ({recipients.length})</div>
              <div className="flex flex-wrap gap-2">
                {recipients.slice(0, 5).map((recipient, index) => (
                  <Badge key={index} variant="secondary">
                    {recipient.name}
                  </Badge>
                ))}
                {recipients.length > 5 && (
                  <Badge variant="secondary">+{recipients.length - 5} more</Badge>
                )}
              </div>
            </div>

            {emailData.cc.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium text-muted-foreground">CC</div>
                <div className="flex flex-wrap gap-2">
                  {emailData.cc.map((email, index) => (
                    <Badge key={index} variant="outline">{email}</Badge>
                  ))}
                </div>
              </div>
            )}

            {emailData.bcc.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium text-muted-foreground">BCC</div>
                <div className="flex flex-wrap gap-2">
                  {emailData.bcc.map((email, index) => (
                    <Badge key={index} variant="outline">{email}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t pt-4">
              <div className="text-xl font-semibold mb-4">{emailData.subject}</div>
              <div
                className="prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(emailData.body, { USE_PROFILES: { html: true } }) }}
              />
            </div>

            {emailData.attachments.length > 0 && (
              <div className="border-t pt-4">
                <div className="text-sm font-medium text-muted-foreground mb-2">
                  Attachments ({emailData.attachments.length})
                </div>
                <div className="space-y-2">
                  {emailData.attachments.map((att, index) => (
                    <div key={index} className="text-sm flex items-center gap-2">
                      <Badge variant="outline">{att.type}</Badge>
                      <span>{att.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            <X className="w-4 h-4 mr-2" />
            Close
          </Button>
          <Button onClick={onSend} disabled={sending}>
            <Send className="w-4 h-4 mr-2" />
            {sending ? "Sending..." : "Send Email"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};