import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Send, Paperclip, Download, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface ChatInterfaceProps {
  conversationId: string;
}

const ChatInterface = ({ conversationId }: ChatInterfaceProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    const getUserId = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);
    };
    getUserId();
  }, []);

  const { data: conversation } = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("id", conversationId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!conversationId,
  });

  const { data: messages, refetch } = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select(`
          *,
          message_attachments(*),
          profiles!messages_sender_id_fkey(full_name)
        `)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data;
    },
    enabled: !!conversationId,
  });

  // Real-time subscription
  useEffect(() => {
    if (!conversationId) return;

    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          refetch();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, refetch]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Mark messages as read
  useEffect(() => {
    if (!conversationId || !currentUserId || !messages) return;

    const markAsRead = async () => {
      // Update last_read_at
      await supabase
        .from("conversation_participants")
        .update({ last_read_at: new Date().toISOString() })
        .eq("conversation_id", conversationId)
        .eq("user_id", currentUserId);

      // Create read receipts
      for (const msg of messages) {
        if (msg.sender_id !== currentUserId) {
          await supabase
            .from("message_read_receipts")
            .upsert({
              message_id: msg.id,
              user_id: currentUserId,
            }, { onConflict: "message_id,user_id" });
        }
      }
    };

    markAsRead();
  }, [conversationId, currentUserId, messages]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!message.trim() && !uploadedFile) return;

      const { data: messageData, error: messageError } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: currentUserId,
          content: message.trim(),
        })
        .select()
        .single();

      if (messageError) throw messageError;

      // Upload file if exists
      if (uploadedFile && messageData) {
        const fileExt = uploadedFile.name.split('.').pop();
        const fileName = `${messageData.id}/${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('message-files')
          .upload(fileName, uploadedFile);

        if (uploadError) throw uploadError;

        await supabase.from('message_attachments').insert({
          message_id: messageData.id,
          file_name: uploadedFile.name,
          file_path: fileName,
          file_size: uploadedFile.size,
          file_type: uploadedFile.type,
        });
      }

      // Update conversation updated_at
      await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId);
    },
    onSuccess: () => {
      setMessage("");
      setUploadedFile(null);
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const downloadFile = async (filePath: string, fileName: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('message-files')
        .download(filePath);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to download file",
        variant: "destructive",
      });
    }
  };

  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <CardTitle>{conversation?.subject}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col p-0">
        <ScrollArea className="flex-1 p-4" ref={scrollRef}>
          <div className="space-y-4">
            {messages?.map((msg: any) => {
              const isOwn = msg.sender_id === currentUserId;
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex",
                    isOwn ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[70%] rounded-lg p-3 space-y-2",
                      isOwn
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                    )}
                  >
                    {!isOwn && (
                      <div className="text-xs font-semibold">
                        {msg.profiles?.full_name || "Unknown"}
                      </div>
                    )}
                    {msg.priority !== "normal" && (
                      <Badge
                        className={cn(
                          msg.priority === "urgent" && "bg-red-500",
                          msg.priority === "high" && "bg-orange-500"
                        )}
                      >
                        {msg.priority}
                      </Badge>
                    )}
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    {msg.message_attachments && msg.message_attachments.length > 0 && (
                      <div className="space-y-1">
                        {msg.message_attachments.map((file: any) => (
                          <Button
                            key={file.id}
                            variant="outline"
                            size="sm"
                            className="w-full justify-between"
                            onClick={() => downloadFile(file.file_path, file.file_name)}
                          >
                            <span className="truncate">{file.file_name}</span>
                            <Download className="h-3 w-3 ml-2" />
                          </Button>
                        ))}
                      </div>
                    )}
                    <div className="text-xs opacity-70">
                      {format(new Date(msg.created_at), "p")}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <div className="p-4 border-t space-y-2">
          {uploadedFile && (
            <div className="flex items-center gap-2 p-2 bg-muted rounded">
              <Paperclip className="h-4 w-4" />
              <span className="text-sm flex-1 truncate">{uploadedFile.name}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setUploadedFile(null)}
              >
                ×
              </Button>
            </div>
          )}
          <div className="flex gap-2">
            <Input
              type="file"
              className="hidden"
              id="message-file"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  setUploadedFile(e.target.files[0]);
                }
              }}
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => document.getElementById("message-file")?.click()}
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type a message..."
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMutation.mutate();
                }
              }}
            />
            <Button
              onClick={() => sendMutation.mutate()}
              disabled={!message.trim() && !uploadedFile}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ChatInterface;