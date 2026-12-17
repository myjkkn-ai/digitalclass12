import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Activity, BookOpen, Bot, Check, Clock3, Eye, GraduationCap, MessageSquareText, NotebookTabs, Star, UserRoundCheck, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminAction, messageForError, type AdminStats } from "./api";

const numberFormatter = new Intl.NumberFormat("en-US");

const chartTooltip = {
  contentStyle: { borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))", color: "hsl(var(--foreground))" },
  labelStyle: { color: "hsl(var(--muted-foreground))" },
};

function MetricCard({ label, value, detail, icon: Icon }: { label: string; value: number | string; detail: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card className="border-border/70 shadow-none">
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{typeof value === "number" ? numberFormatter.format(value) : value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
      </CardContent>
    </Card>
  );
}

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
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Eye className="size-4 text-primary" />Most viewed lessons</CardTitle>
        <CardDescription>Opens from signed-in students during the last 12 months.</CardDescription>
      </CardHeader>
      <CardContent>
        {lessons.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No lesson views have been recorded yet.</p>
        ) : (
          <div className="space-y-4">
            {lessons.map((lesson) => (
              <div key={lesson.id} className="space-y-2">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0"><p className="truncate font-medium">{lesson.title}</p><p className="mt-1 text-xs text-muted-foreground">{lesson.courseName}</p></div>
                  <span className="shrink-0 text-xs text-muted-foreground">{lesson.views} {lesson.views === 1 ? "view" : "views"}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(lesson.views / maxViews) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-dashboard-stats"],
    queryFn: () => adminAction<AdminStats>("stats"),
    refetchInterval: 60_000,
  });
  const { data: feedback, isLoading: feedbackLoading, error: feedbackError } = useQuery({
    queryKey: ["student-feedback-metrics"],
    queryFn: () => adminAction<{ totalFeedback: number; averageRating: number; pending: number; reviewed: number; resolved: number }>("student-feedback-metrics"),
    refetchInterval: 60_000,
  });

  if (error) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">Dashboard data could not be loaded: {messageForError(error)}</div>;
  if (feedbackError) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">Student feedback metrics could not be loaded: {messageForError(feedbackError)}</div>;
  if (isLoading || !data || feedbackLoading || !feedback) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 12 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border bg-muted/50" />)}</div>;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-muted-foreground">A live view of the learning platform</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Dashboard overview</h1></div>
        <p className="text-xs text-muted-foreground">Refreshes every minute · no sample data</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Registered students" value={data.totalStudents} detail="Confirmed student accounts" icon={GraduationCap} />
        <MetricCard label="Registered users" value={data.totalUsers} detail="All authenticated accounts" icon={Users} />
        <MetricCard label="Courses" value={data.totalSubjects} detail="Existing subject records" icon={BookOpen} />
        <MetricCard label="Lessons" value={data.totalMaterials} detail="Existing study material records" icon={NotebookTabs} />
        <MetricCard label="Student questions" value={data.totalQuestions} detail="Archived student messages" icon={MessageSquareText} />
        <MetricCard label="Chat conversations" value={data.totalConversations} detail="Admin-reviewable conversation records" icon={Bot} />
        <MetricCard label="Active students" value={data.activeStudents} detail="Student accounts active in the last 30 days" icon={UserRoundCheck} />
      </div>
      <section className="space-y-4" aria-labelledby="feedback-summary-title">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="feedback-summary-title" className="text-lg font-semibold">Student feedback</h2><p className="text-sm text-muted-foreground">Live counts and average rating from student submissions.</p></div><div className="flex gap-2"><Link to="/admin/student-feedback" className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-accent">Manage feedback</Link><Link to="/admin/evidence" className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-accent">View evidence</Link></div></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Total feedback" value={feedback.totalFeedback} detail="All student submissions" icon={MessageSquareText} />
          <MetricCard label="Average rating" value={`${Number(feedback.averageRating).toFixed(2)} / 5`} detail="Across all student ratings" icon={Star} />
          <MetricCard label="Pending" value={feedback.pending} detail="Awaiting review" icon={Clock3} />
          <MetricCard label="Reviewed" value={feedback.reviewed} detail="Reviewed by administrators" icon={Check} />
          <MetricCard label="Resolved" value={feedback.resolved} detail="Marked as resolved" icon={Check} />
        </div>
      </section>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Student registrations" description="New authenticated accounts by month" data={data.registrationsByMonth} />
        <ChartCard title="Daily active students" description="Unique signed-in students with recorded activity" data={data.activeByDay} />
        <ChartCard title="Monthly active students" description="Unique signed-in students with recorded activity" data={data.activeByMonth} />
        <ChartCard title="Course-wise student activity" description="Authenticated student learning events grouped by course over the past year" data={data.subjectActivity} type="bar" />
        <div className="xl:col-span-2"><ChartCard title="DigiLearn AI usage" description="Student questions sent to the assistant each day" data={data.chatbotUsageByDay} /></div>
      </div>
      <MostViewedLessons lessons={data.mostViewedLessons} />
      <Card className="border-border/70 shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Activity className="size-4 text-primary" />Recent student activities</CardTitle>
          <CardDescription>Latest recorded learning events from signed-in students.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentActivities.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No student activity has been recorded yet.</p>
          ) : (
            <div className="divide-y rounded-xl border">
              {data.recentActivities.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{item.studentName}</p>
                    <p className="mt-1 text-xs capitalize text-muted-foreground">{item.activityType.replace(/_/g, " ")}{item.subjectName ? ` · ${item.subjectName}` : ""}</p>
                  </div>
                  <time className="text-xs text-muted-foreground" dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString()}</time>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/25 p-4 text-sm text-muted-foreground">
        <Activity className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>Activity charts use recorded sign-in, subject, and chatbot events. They stay empty until real student activity is recorded.</p>
      </div>
    </div>
  );
}