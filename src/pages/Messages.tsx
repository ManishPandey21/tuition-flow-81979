import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ParentSidebar } from "@/components/parent/ParentSidebar";
import ConversationList from "@/components/messages/ConversationList";
import ChatInterface from "@/components/messages/ChatInterface";
import NewConversationDialog from "@/components/messages/NewConversationDialog";
import { Button } from "@/components/ui/button";
import { MessageSquarePlus } from "lucide-react";

const Messages = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [userRole, setUserRole] = useState<string>("student");
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [showNewConversation, setShowNewConversation] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      setUser(session.user);
      
      // Get user's actual role
      const role = session.user.user_metadata?.role || "student";
      setUserRole(role);
    };
    checkAuth();
  }, [navigate]);

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <ParentSidebar />
        <main className="flex-1">
          <header className="h-14 border-b flex items-center px-6 sticky top-0 bg-background z-10">
            <SidebarTrigger />
          </header>
          <div className="p-6 space-y-6">
            <div className="flex items-center justify-between">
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
        </main>
      </div>
    </SidebarProvider>
  );
};

export default Messages;