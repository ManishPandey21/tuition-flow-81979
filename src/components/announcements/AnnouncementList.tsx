import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Megaphone, Search, Download, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const AnnouncementList = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");

  const { data: announcements, isLoading, error: queryError } = useQuery({
    queryKey: ["announcements"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("announcements")
        .select(`
          *,
          profiles!created_by(full_name),
          classes(name),
          announcement_attachments(*),
          announcement_reads(user_id)
        `)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Announcements query error:", error);
        toast({
          title: "Error loading announcements",
          description: error.message,
          variant: "destructive",
        });
        throw error;
      }
      return data;
    },
  });

  // Real-time subscription
  useEffect(() => {
    const channel = supabase
      .channel("announcements-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "announcements",
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["announcements"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const markAsReadMutation = useMutation({
    mutationFn: async (announcementId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("announcement_reads")
        .upsert({
          announcement_id: announcementId,
          user_id: user.id,
        }, { onConflict: "announcement_id,user_id" });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["announcements"] });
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

  const filteredAnnouncements = announcements?.filter(a =>
    a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.content.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent": return "bg-red-700";
      case "high": return "bg-orange-700";
      default: return "bg-blue-700";
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <p className="text-muted-foreground">Loading announcements...</p>
        </CardContent>
      </Card>
    );
  }

  if (queryError) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <AlertCircle className="h-12 w-12 mx-auto mb-4 text-destructive" />
          <p className="text-muted-foreground">Failed to load announcements</p>
          <p className="text-sm text-muted-foreground mt-2">{queryError.message}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search announcements..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {!filteredAnnouncements || filteredAnnouncements.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <Megaphone className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">No announcements found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredAnnouncements.map((announcement: any) => {
            const isRead = announcement.announcement_reads?.length > 0;
            
            return (
              <Card
                key={announcement.id}
                className={!isRead ? "border-primary" : ""}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="space-y-2 flex-1">
                      <CardTitle className="flex items-center gap-2">
                        {!isRead && (
                          <span className="h-2 w-2 bg-primary rounded-full" />
                        )}
                        {announcement.title}
                      </CardTitle>
                      <div className="flex flex-wrap gap-2">
                        <Badge className={getPriorityColor(announcement.priority)}>
                          {announcement.priority}
                        </Badge>
                        <Badge variant="outline">{announcement.audience}</Badge>
                        {announcement.classes && (
                          <Badge variant="secondary">
                            {announcement.classes.name}
                          </Badge>
                        )}
                      </div>
                    </div>
                    {!isRead && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => markAsReadMutation.mutate(announcement.id)}
                      >
                        Mark as Read
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="whitespace-pre-wrap">{announcement.content}</p>

                  {announcement.announcement_attachments &&
                   announcement.announcement_attachments.length > 0 && (
                    <div>
                      <div className="text-sm font-medium mb-2">Attachments</div>
                      <div className="space-y-2">
                        {announcement.announcement_attachments.map((file: any) => (
                          <Button aria-label={`Download ${file.file_name}`}
                            key={file.id}
                            variant="outline"
                            size="sm"
                            className="w-full justify-between"
                            onClick={() => downloadFile(file.file_path, file.file_name)}
                          >
                            <span className="truncate">{file.file_name}</span>
                            <Download className="h-4 w-4 ml-2" />
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm text-muted-foreground pt-4 border-t">
                    <div>
                      Posted by {announcement.profiles?.full_name || "Unknown"} on{" "}
                      {format(new Date(announcement.created_at), "PPP")}
                    </div>
                    {announcement.expires_at && (
                      <div className="flex items-center gap-1">
                        <AlertCircle className="h-4 w-4" />
                        Expires {format(new Date(announcement.expires_at), "PPP")}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AnnouncementList;