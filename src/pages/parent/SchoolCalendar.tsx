import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ParentSidebar } from "@/components/parent/ParentSidebar";
import { useToast } from "@/hooks/use-toast";
import { format, isSameDay } from "date-fns";
import { Bell, Calendar as CalendarIcon } from "lucide-react";

export default function SchoolCalendar() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedEvent, setSelectedEvent] = useState<any>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    await fetchEvents();
  };

  const fetchEvents = async () => {
    const { data, error } = await supabase
      .from("school_events")
      .select("*")
      .order("event_date", { ascending: true });

    if (error) {
      toast({ title: "Error fetching events", variant: "destructive" });
      setLoading(false);
      return;
    }

    setEvents(data || []);
    setLoading(false);
  };

  const eventsOnSelectedDate = events.filter((event) =>
    isSameDay(new Date(event.event_date), selectedDate)
  );

  const upcomingEvents = events.filter(
    (event) => new Date(event.event_date) >= new Date()
  ).slice(0, 5);

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case "holiday": return "bg-blue-100 text-blue-800";
      case "exam": return "bg-red-100 text-red-800";
      case "ptm": return "bg-purple-100 text-purple-800";
      case "sports": return "bg-green-100 text-green-800";
      case "cultural": return "bg-yellow-100 text-yellow-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  if (loading) {
    return (
      <SidebarProvider>
        <div className="flex min-h-screen w-full">
          <ParentSidebar />
          <main className="flex-1 p-6">
            <Skeleton className="h-10 w-48 mb-6" />
            <Skeleton className="h-96 w-full" />
          </main>
        </div>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <ParentSidebar />
        <main className="flex-1 p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">School Calendar</h1>
              <p className="text-muted-foreground">View all school events and important dates</p>
            </div>
            <SidebarTrigger />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Event Calendar</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(date) => date && setSelectedDate(date)}
                  className="rounded-md border"
                  modifiers={{
                    event: events.map(e => new Date(e.event_date))
                  }}
                  modifiersStyles={{
                    event: { backgroundColor: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))", fontWeight: "bold" }
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {eventsOnSelectedDate.length > 0
                    ? `Events on ${format(selectedDate, "PPP")}`
                    : "Upcoming Events"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {(eventsOnSelectedDate.length > 0 ? eventsOnSelectedDate : upcomingEvents).map((event) => (
                    <div key={event.id} className="p-4 border rounded-lg hover:bg-accent cursor-pointer" onClick={() => setSelectedEvent(event)}>
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <h3 className="font-semibold">{event.title}</h3>
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                            <CalendarIcon className="h-3 w-3" />
                            {format(new Date(event.event_date), "PPP")}
                          </p>
                        </div>
                        <Badge className={getEventTypeColor(event.event_type)}>
                          {event.event_type}
                        </Badge>
                      </div>
                      {event.description && (
                        <p className="text-sm text-muted-foreground mt-2">{event.description}</p>
                      )}
                    </div>
                  ))}
                  {eventsOnSelectedDate.length === 0 && upcomingEvents.length === 0 && (
                    <p className="text-muted-foreground text-center py-8">No events scheduled</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle>All Events</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {events.map((event) => (
                  <div key={event.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent">
                    <div className="flex-1">
                      <p className="font-medium">{event.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(event.event_date), "PPP")}
                      </p>
                    </div>
                    <Badge className={getEventTypeColor(event.event_type)}>
                      {event.event_type}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    </SidebarProvider>
  );
}
