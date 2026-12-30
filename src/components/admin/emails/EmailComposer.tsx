import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecipientSelector } from "./RecipientSelector";
import { EmailForm } from "./EmailForm";
import { EmailPreview } from "./EmailPreview";
import { Button } from "@/components/ui/button";
import { Send, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

export interface EmailRecipient {
  email: string;
  name: string;
  type: 'parent' | 'student';
}

export interface EmailData {
  subject: string;
  body: string;
  cc: string[];
  bcc: string[];
  attachments: Array<{
    name: string;
    url: string;
    type: 'storage' | 'direct';
    content?: string;
  }>;
  template?: string;
}

export const EmailComposer = () => {
  const { toast } = useToast();
  const [recipientType, setRecipientType] = useState<'parents' | 'students'>('parents');
  const [selectedRecipients, setSelectedRecipients] = useState<EmailRecipient[]>([]);
  const [recipientFilter, setRecipientFilter] = useState<any>(null);
  const [emailData, setEmailData] = useState<EmailData>({
    subject: "",
    body: "",
    cc: [],
    bcc: [],
    attachments: [],
  });
  const [showPreview, setShowPreview] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!emailData.subject?.trim() || !emailData.body?.trim()) {
      toast({
        title: "Validation Error",
        description: "Subject and body are required",
        variant: "destructive",
      });
      return;
    }

    if (selectedRecipients.length === 0) {
      toast({
        title: "No Recipients",
        description: "Please select at least one recipient",
        variant: "destructive",
      });
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-bulk-email", {
        body: {
          recipientType: recipientFilter?.type || 'single',
          recipientFilter,
          recipientAudience: recipientType,
          recipients: selectedRecipients,
          subject: emailData.subject,
          body: emailData.body,
          cc: emailData.cc,
          bcc: emailData.bcc,
          attachments: emailData.attachments,
          template: emailData.template,
        },
      });

      if (error) throw error;

      toast({
        title: "Email Sent Successfully",
        description: `Email sent to ${data.sent} recipients. ${data.failed > 0 ? `${data.failed} failed.` : ''}`,
      });

      // Reset form
      setEmailData({
        subject: "",
        body: "",
        cc: [],
        bcc: [],
        attachments: [],
      });
      setSelectedRecipients([]);
      setRecipientFilter(null);
    } catch (error: any) {
      console.error("Error sending email:", error);
      toast({
        title: "Error Sending Email",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs value={recipientType} onValueChange={(v) => setRecipientType(v as 'parents' | 'students')}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="parents">Parents</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
        </TabsList>
        
        <TabsContent value="parents" className="mt-6">
          <RecipientSelector
            type="parents"
            onRecipientsChange={(recipients, filter) => {
              setSelectedRecipients(recipients);
              setRecipientFilter(filter);
            }}
          />
        </TabsContent>
        
        <TabsContent value="students" className="mt-6">
          <RecipientSelector
            type="students"
            onRecipientsChange={(recipients, filter) => {
              setSelectedRecipients(recipients);
              setRecipientFilter(filter);
            }}
          />
        </TabsContent>
      </Tabs>

      <EmailForm
        emailData={emailData}
        onChange={setEmailData}
      />

      <div className="flex gap-4">
        <Button
          onClick={() => setShowPreview(true)}
          variant="outline"
          disabled={!emailData.subject?.trim() || !emailData.body?.trim()}
        >
          <Eye className="w-4 h-4 mr-2" />
          Preview
        </Button>
        
        <Button
          onClick={handleSend}
          disabled={sending || selectedRecipients.length === 0 || !emailData.subject?.trim() || !emailData.body?.trim()}
        >
          <Send className="w-4 h-4 mr-2" />
          {sending ? "Sending..." : `Send to ${selectedRecipients.length} recipient${selectedRecipients.length !== 1 ? 's' : ''}`}
        </Button>
      </div>

      {showPreview && (
        <EmailPreview
          emailData={emailData}
          recipients={selectedRecipients}
          onClose={() => setShowPreview(false)}
          onSend={handleSend}
          sending={sending}
        />
      )}
    </div>
  );
};