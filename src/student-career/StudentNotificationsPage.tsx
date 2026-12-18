import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { StudentCareerPage, useStudentAccount } from "./StudentCareerShared";

type StudentNotification = Tables<"student_notifications">;

export default function StudentNotificationsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const notificationsQuery = useQuery({
    queryKey: ["student-notifications", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_notifications").select("*").eq("profile_id", account!.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as StudentNotification[];
    },
  });
  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("mark_student_notification_read", { p_notification_id: id });
      if (error) throw error;
      if (!data) throw new Error("That notification is no longer available.");
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-notifications", account?.id] }),
        queryClient.invalidateQueries({ queryKey: ["student-notifications-unread", account?.id] }),
      ]);
      toast.success("Notification marked as read.");
    },
    onError: () => toast.error("The notification could not be updated."),
  });

  const notifications = notificationsQuery.data ?? [];
  const unread = notifications.filter((row) => !row.read_at).length;
  return <StudentCareerPage title="Notifications" description="Application status and interview updates for your student account." account={account}>
    {loading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground">Sign in to view your private notifications.</CardContent></Card> : notificationsQuery.isLoading ? <div className="h-40 animate-pulse rounded-xl border bg-muted/40" /> : notificationsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your notifications could not be loaded. Refresh and try again.</p> : <>
      <div className="flex items-end justify-between gap-3"><div><p className="text-sm text-muted-foreground">{unread} unread · {notifications.length} recent</p></div></div>
      {!notifications.length ? <Card className="border-dashed shadow-none"><CardContent className="p-10 text-center"><Bell className="mx-auto size-7 text-muted-foreground" /><p className="mt-3 font-medium">You’re all caught up</p><p className="mt-1 text-sm text-muted-foreground">Employer application updates will appear here.</p></CardContent></Card> : <div className="space-y-3">{notifications.map((row) => <Card key={row.id} className={`border-border/70 shadow-none ${row.read_at ? "" : "border-primary/40 bg-primary/[.025]"}`}><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><CardTitle className="text-base">{row.title}</CardTitle>{!row.read_at && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}</div><CardDescription className="mt-2">{row.body}</CardDescription><p className="mt-2 text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</p><Link to={row.href} className="mt-3 inline-block text-sm font-medium text-primary underline">View application</Link></div>{!row.read_at && <Button size="sm" variant="outline" disabled={markReadMutation.isPending} onClick={() => markReadMutation.mutate(row.id)}><CheckCheck className="mr-2 size-4" />Mark as read</Button>}</CardContent></Card>)}</div>}
    </>}
  </StudentCareerPage>;
}