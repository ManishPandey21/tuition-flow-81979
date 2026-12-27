import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Paperclip, X, Upload, Link as LinkIcon } from "lucide-react";
import { useState, useRef } from "react";
import type { EmailData } from "./EmailComposer";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface EmailFormProps {
  emailData: EmailData;
  onChange: (data: EmailData) => void;
}

export const EmailForm = ({ emailData, onChange }: EmailFormProps) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachmentMode, setAttachmentMode] = useState<'storage' | 'direct'>('storage');
  const [uploading, setUploading] = useState(false);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const newAttachments: typeof emailData.attachments = [];

      for (const file of Array.from(files)) {
        if (attachmentMode === 'storage') {
          // Upload to Supabase storage
          const fileExt = file.name.split('.').pop();
          const fileName = `${Math.random()}.${fileExt}`;
          const filePath = `email-attachments/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from('institute-assets')
            .upload(filePath, file);

          if (uploadError) throw uploadError;

          const { data: { publicUrl } } = supabase.storage
            .from('institute-assets')
            .getPublicUrl(filePath);

          newAttachments.push({
            name: file.name,
            url: publicUrl,
            type: 'storage',
          });
        } else {
          // Convert to base64 for direct attachment
          const reader = new FileReader();
          const base64Promise = new Promise<string>((resolve) => {
            reader.onload = () => {
              const base64 = reader.result?.toString().split(',')[1] || '';
              resolve(base64);
            };
          });
          reader.readAsDataURL(file);
          const base64 = await base64Promise;

          newAttachments.push({
            name: file.name,
            url: '', // Not used for direct attachments
            type: 'direct',
            content: base64,
          });
        }
      }

      onChange({
        ...emailData,
        attachments: [...emailData.attachments, ...newAttachments],
      });

      toast({
        title: "Files Added",
        description: `${newAttachments.length} file(s) added successfully`,
      });
    } catch (error: any) {
      console.error("Error handling files:", error);
      toast({
        title: "Error",
        description: "Failed to add files",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const removeAttachment = (index: number) => {
    const newAttachments = [...emailData.attachments];
    newAttachments.splice(index, 1);
    onChange({ ...emailData, attachments: newAttachments });
  };

  return (
    <Card className="p-6 space-y-6">
      <div className="space-y-4">
        <div>
          <Label htmlFor="template">Email Template (Optional)</Label>
          <Select
            value={emailData.template || "none"}
            onValueChange={(v) => onChange({ ...emailData, template: v === 'none' ? undefined : v })}
          >
            <SelectTrigger id="template">
              <SelectValue placeholder="Select template" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              <SelectItem value="academic_report">Academic Report</SelectItem>
              <SelectItem value="fee_reminder">Fee Reminder</SelectItem>
              <SelectItem value="event_announcement">Event Announcement</SelectItem>
              <SelectItem value="general_announcement">General Announcement</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="subject">Subject *</Label>
          <Input
            id="subject"
            value={emailData.subject}
            onChange={(e) => onChange({ ...emailData, subject: e.target.value })}
            placeholder="Enter email subject"
          />
        </div>

        <div>
          <Label htmlFor="body">Body *</Label>
          <Textarea
            id="body"
            value={emailData.body}
            onChange={(e) => onChange({ ...emailData, body: e.target.value })}
            placeholder="Enter email body (HTML supported)"
            className="min-h-[300px] font-mono text-sm"
          />
          <p className="text-xs text-muted-foreground mt-1">
            You can use basic HTML tags like &lt;b&gt;, &lt;i&gt;, &lt;u&gt;, &lt;br&gt;, &lt;p&gt;, &lt;h1&gt;, etc.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="cc">CC (Optional)</Label>
            <Input
              id="cc"
              value={emailData.cc.join(', ')}
              onChange={(e) => onChange({ ...emailData, cc: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
              placeholder="email1@example.com, email2@example.com"
            />
          </div>

          <div>
            <Label htmlFor="bcc">BCC (Optional)</Label>
            <Input
              id="bcc"
              value={emailData.bcc.join(', ')}
              onChange={(e) => onChange({ ...emailData, bcc: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
              placeholder="email1@example.com, email2@example.com"
            />
          </div>
        </div>

        <div>
          <Label>Attachments (Optional, max 3 files)</Label>
          <div className="mt-2 space-y-3">
            <RadioGroup value={attachmentMode} onValueChange={(v: any) => setAttachmentMode(v)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="storage" id="storage" />
                <Label htmlFor="storage" className="font-normal">
                  <div className="flex items-center gap-2">
                    <LinkIcon className="w-4 h-4" />
                    <span>Upload to storage (include links in email)</span>
                  </div>
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="direct" id="direct" />
                <Label htmlFor="direct" className="font-normal">
                  <div className="flex items-center gap-2">
                    <Paperclip className="w-4 h-4" />
                    <span>Direct attachment (may have size limits)</span>
                  </div>
                </Label>
              </div>
            </RadioGroup>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileUpload}
              className="hidden"
              disabled={emailData.attachments.length >= 3}
            />

            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || emailData.attachments.length >= 3}
            >
              <Upload className="w-4 h-4 mr-2" />
              {uploading ? 'Adding...' : 'Add Files'}
            </Button>

            {emailData.attachments.length > 0 && (
              <div className="space-y-2">
                {emailData.attachments.map((att, index) => (
                  <div key={index} className="flex items-center justify-between p-2 border rounded">
                    <div className="flex items-center gap-2">
                      {att.type === 'storage' ? <LinkIcon className="w-4 h-4" /> : <Paperclip className="w-4 h-4" />}
                      <span className="text-sm">{att.name}</span>
                      <span className="text-xs text-muted-foreground">({att.type})</span>
                    </div>
                    <Button aria-label="Remove attachment"
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeAttachment(index)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
};