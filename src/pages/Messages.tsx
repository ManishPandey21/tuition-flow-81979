import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import ConversationList from "@/components/messages/ConversationList";
import ChatInterface from "@/components/messages/ChatInterface";
import NewConversationDialog from "@/components/messages/NewConversationDialog";
import { Button } from "@/components/ui/button";
import { MessageSquarePlus } from "lucide-react";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";

const Messages = () => {
  const user = useCurrentUser();
  const userRole = usePortalRole();
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [showNewConversation, setShowNewConversation] = useState(false);

  return (
    <DashboardLayout role={userRole} user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Messages</h1>
            <p className="text-muted-foreground mt-2">
              Communicate with teachers, students, and parents
            </p>
          </div>
          <Button onClick={() => setShowNewConversation(true)}>
            <MessageSquarePlus className="h-4 w-4 mr-2" />
            New Message
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-250px)]">
          <div className="lg:col-span-1">
            <ConversationList
              selectedId={selectedConversationId}
              onSelect={setSelectedConversationId}
            />
          </div>
          <div className="lg:col-span-2">
            {selectedConversationId ? (
              <ChatInterface conversationId={selectedConversationId} />
            ) : (
              <div className="flex items-center justify-center h-full border-2 border-dashed rounded-lg">
                <div className="text-center">
                  <MessageSquarePlus className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    Select a conversation to start messaging
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <NewConversationDialog
          open={showNewConversation}
          onOpenChange={setShowNewConversation}
          onSuccess={(conversationId) => {
            setSelectedConversationId(conversationId);
            setShowNewConversation(false);
          }}
        />
      </div>
    </DashboardLayout>
  );
};

export default Messages;