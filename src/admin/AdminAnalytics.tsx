import { useQuery } from "@tanstack/react-query";
import { Activity, Eye } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminAction, messageForError, type AdminStats } from "./api";

const chartTooltip = {
  contentStyle: { borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))", color: "hsl(var(--foreground))" },
  labelStyle: { color: "hsl(var(--muted-foreground))" },
};

function ChartCard({ title, description, data, type = "line" }: { title: string; description: string; data: Array<{ label: string; value: number }>; type?: "line" | "bar" }) {
  return (
    <Card className="border-border/70 shadow-none">
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
      <CardContent className="h-64 pt-4">
        {data.length === 0 || data.every((point) => point.value === 0) ? (
          <div className="grid h-full place-items-center rounded-xl bg-muted/30 text-center text-sm text-muted-foreground">No activity has been recorded yet.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {type === "bar" ? (
              <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...chartTooltip} /><Bar dataKey="value" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...chartTooltip} /><Line type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3, fill: "hsl(var(--primary))" }} activeDot={{ r: 5 }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function MostViewedLessons({ lessons }: { lessons: AdminStats["mostViewedLessons"] }) {
  const maxViews = lessons[0]?.views ?? 0;
  return (
    <Card className="border-border/70 shadow-none">
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Eye className="size-4 text-primary" />Most viewed lessons</CardTitle><CardDescription>Opens from signed-in students during the last 12 months.</CardDescription></CardHeader>
      <CardContent>
        {lessons.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No lesson views have been recorded yet.</p>
        ) : (
          <div className="space-y-4">{lessons.map((lesson) => (
            <div key={lesson.id} className="space-y-2">
              <div className="flex items-start justify-between gap-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{lesson.title}</p><p className="mt-1 text-xs text-muted-foreground">{lesson.courseName}</p></div><span className="shrink-0 text-xs text-muted-foreground">{lesson.views} {lesson.views === 1 ? "view" : "views"}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(lesson.views / maxViews) * 100}%` }} /></div>
            </div>
          ))}</div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminAnalytics() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-dashboard-stats"],
    queryFn: () => adminAction<AdminStats>("stats"),
    refetchInterval: 60_000,
  });
  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-72 animate-pulse rounded-xl border bg-muted/50" />)}</div>;
  if (error || !data) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Reports could not be loaded: {messageForError(error)}</p>;

  return (
    <div className="space-y-6">
      <div><p className="text-sm text-muted-foreground">Live student and learning activity · refreshes every minute</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Reports &amp; analytics</h2></div>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Student registrations" description="Confirmed student accounts registered each month" data={data.registrationsByMonth} />
        <ChartCard title="Daily active students" description="Unique students active each day over the past month" data={data.activeByDay} />
        <ChartCard title="Monthly active students" description="Unique students active by month over the past year" data={data.activeByMonth} />
        <ChartCard title="Course-wise student activity" description="Authenticated student learning events by course over the past year" data={data.subjectActivity} type="bar" />
        <div className="xl:col-span-2"><ChartCard title="DigiLearn AI usage" description="Student questions sent to the assistant each day" data={data.chatbotUsageByDay} /></div>
      </div>
      <MostViewedLessons lessons={data.mostViewedLessons} />
      <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/25 p-4 text-sm text-muted-foreground"><Activity className="mt-0.5 size-4 shrink-0 text-primary" /><p>Reports use real registered-student activity. Empty charts mean the related activity has not been recorded yet.</p></div>
    </div>
  );
}