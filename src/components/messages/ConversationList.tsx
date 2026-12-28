import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConversationListProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const ConversationList = ({ selectedId, onSelect }: ConversationListProps) => {
  const { data: conversations, isLoading } = useQuery({
    queryKey: ["conversations"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("conversation_participants")
        .select(`
          conversation_id,
          last_read_at,
          conversations(
            id,
            subject,
            is_group,
            updated_at,
            messages(
              id,
              content,
              created_at,
              sender_id
            ),
            conversation_participants(count)
          )
        `)
        .eq("user_id", user.id)
        .order("conversations(updated_at)", { ascending: false })
        .order("created_at", { referencedTable: "conversations.messages", ascending: false })
        .limit(1, { referencedTable: "conversations.messages" });

      if (error) throw error;

      // Get unread count and participant count for each conversation
      const conversationsWithUnread = await Promise.all(
        data.map(async (conv: any) => {
          const conversation = conv.conversations;
          const lastMessage = conversation.messages?.[0];
          const participantCount = conversation.conversation_participants?.[0]?.count || 0;
          
          const { count } = await supabase
            .from("messages")
            .select("id", { count: "exact", head: true })
            .eq("conversation_id", conversation.id)
            .neq("sender_id", user.id)
            .gt("created_at", conv.last_read_at || "1970-01-01");

          return {
            ...conversation,
            lastMessage,
            unreadCount: count || 0,
            participantCount,
          };
        })
      );

      return conversationsWithUnread;
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <p className="text-muted-foreground">Loading conversations...</p>
        </CardContent>
      </Card>
    );
  }

  if (!conversations || conversations.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <MessageCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">No conversations yet</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      <ScrollArea className="h-full">
        <div className="p-2 space-y-2">
          {conversations.map((conversation: any) => (
            <button
              type="button"
              key={conversation.id}
              onClick={() => onSelect(conversation.id)}
              aria-current={selectedId === conversation.id ? "true" : undefined}
              className={cn(
                "block w-full text-left p-4 rounded-lg transition-colors hover:bg-secondary",
                selectedId === conversation.id && "bg-secondary"
              )}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="font-semibold truncate flex-1 flex items-center gap-2">
                  {conversation.subject}
                  {conversation.is_group && conversation.participantCount > 2 && (
                    <Badge variant="outline" className="text-xs">
                      {conversation.participantCount} participants
                    </Badge>
                  )}
                </div>
                {conversation.unreadCount > 0 && (
                  <Badge className="bg-primary">{conversation.unreadCount}</Badge>
                )}
              </div>
              {conversation.lastMessage && (
                <>
                  <p className="text-sm text-muted-foreground truncate">
                    {conversation.lastMessage.content}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date(conversation.lastMessage.created_at), "PPp")}
                  </p>
                </>
              )}
            </button>
          ))}
        </div>
      </ScrollArea>
    </Card>
  );
};

export default ConversationList;