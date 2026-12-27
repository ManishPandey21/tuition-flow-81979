import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Send, Paperclip, Download, AlertCircle, Check, CheckCheck, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";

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
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");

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

  // Fetch read receipts for messages
  const { data: readReceipts } = useQuery({
    queryKey: ["readReceipts", conversationId],
    queryFn: async () => {
      if (!messages || messages.length === 0) return [];
      
      const messageIds = messages.map(m => m.id);
      const { data, error } = await supabase
        .from("message_read_receipts")
        .select(`
          *,
          profiles!message_read_receipts_user_id_fkey(full_name)
        `)
        .in("message_id", messageIds);

      if (error) throw error;
      return data;
    },
    enabled: !!conversationId && !!messages && messages.length > 0,
  });

  // Fetch conversation participants for delivery status
  const { data: participants } = useQuery({
    queryKey: ["participants", conversationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversation_participants")
        .select(`
          user_id,
          profiles!conversation_participants_user_id_fkey(full_name)
        `)
        .eq("conversation_id", conversationId);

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
          event: "*",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          refetch();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_read_receipts",
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["readReceipts"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, refetch, queryClient]);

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

  const editMutation = useMutation({
    mutationFn: async ({ messageId, content }: { messageId: string; content: string }) => {
      const { error } = await supabase
        .from("messages")
        .update({ 
          content: content.trim(),
          edited_at: new Date().toISOString()
        })
        .eq("id", messageId);

      if (error) throw error;
    },
    onSuccess: () => {
      setEditingMessageId(null);
      setEditingContent("");
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      toast({
        title: "Success",
        description: "Message updated",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const { error } = await supabase
        .from("messages")
        .delete()
        .eq("id", messageId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      toast({
        title: "Success",
        description: "Message deleted",
      });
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

  const canEditOrDelete = (messageCreatedAt: string) => {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    return new Date(messageCreatedAt) > fifteenMinutesAgo;
  };

  const getMessageStatus = (msg: any) => {
    if (!readReceipts || !participants) return null;
    
    const messageReceipts = readReceipts.filter((r: any) => r.message_id === msg.id);
    const otherParticipants = participants.filter((p: any) => p.user_id !== msg.sender_id);
    
    if (messageReceipts.length === 0) {
      return { status: "delivered", count: 0 };
    }
    
    const readCount = messageReceipts.length;
    if (readCount >= otherParticipants.length) {
      return { status: "read", count: readCount, readers: messageReceipts };
    }
    
    return { status: "read", count: readCount, readers: messageReceipts };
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
              const messageStatus = isOwn ? getMessageStatus(msg) : null;
              const canEdit = isOwn && canEditOrDelete(msg.created_at);
              const isEditing = editingMessageId === msg.id;
              
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex group",
                    isOwn ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[70%] rounded-lg p-3 space-y-2 relative",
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
                          msg.priority === "urgent" && "bg-red-700",
                          msg.priority === "high" && "bg-orange-700"
                        )}
                      >
                        {msg.priority}
                      </Badge>
                    )}
                    
                    {isEditing ? (
                      <div className="space-y-2">
                        <Input
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="text-sm"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => editMutation.mutate({ messageId: msg.id, content: editingContent })}
                            disabled={!editingContent.trim()}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingMessageId(null);
                              setEditingContent("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        {msg.edited_at && (
                          <span className="text-xs italic">(edited)</span>
                        )}
                      </>
                    )}
                    
                    {msg.message_attachments && msg.message_attachments.length > 0 && (
                      <div className="space-y-1">
                        {msg.message_attachments.map((file: any) => (
                          <Button aria-label={`Download ${file.file_name}`}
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
                    
                    <div className="flex items-center gap-2 text-xs">
                      <span>{format(new Date(msg.created_at), "p")}</span>
                      {isOwn && messageStatus && (
                        <div className="flex items-center gap-1">
                          {messageStatus.status === "delivered" ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <CheckCheck className="h-3 w-3" />
                          )}
                          {messageStatus.count > 0 && (
                            <span className="text-xs">({messageStatus.count})</span>
                          )}
                        </div>
                      )}
                    </div>

                    {canEdit && !isEditing && (
                      <div className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button aria-label="Message options"
                              variant="secondary"
                              size="icon"
                              className="h-6 w-6 rounded-full"
                            >
                              <MoreVertical className="h-3 w-3" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingMessageId(msg.id);
                                setEditingContent(msg.content);
                              }}
                            >
                              <Pencil className="h-4 w-4 mr-2" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                if (confirm("Are you sure you want to delete this message?")) {
                                  deleteMutation.mutate(msg.id);
                                }
                              }}
                              className="text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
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
              <Button aria-label="Remove attachment"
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
            <Button aria-label="Attach a file"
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
            <Button aria-label="Send message"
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