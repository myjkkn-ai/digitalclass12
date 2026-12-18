import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Activity, BookOpen, BriefcaseBusiness, Building2, Check, ClipboardCheck, Clock3, GraduationCap, MessageSquareText, NotebookTabs, Star, UserRoundCheck, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminAction, messageForError, type AdminStats } from "./api";

const numberFormatter = new Intl.NumberFormat("en-US");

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
        <MetricCard label="Approved recruiters" value={data.totalRecruiters} detail="Accounts with recruiter access" icon={Building2} />
        <MetricCard label="Recruiter approvals" value={data.pendingRecruiters} detail="Company accounts awaiting review" icon={Clock3} />
        <MetricCard label="Job approvals" value={data.pendingRecruiterJobs} detail="Recruiter listings awaiting review" icon={BriefcaseBusiness} />
        <MetricCard label="Selected applicants" value={data.selectedApplications} detail="Employer-updated applications" icon={Check} />
        <MetricCard label="Courses" value={data.totalSubjects} detail="Existing subject records" icon={BookOpen} />
        <MetricCard label="Lessons" value={data.totalMaterials} detail="Existing study material records" icon={NotebookTabs} />
        <MetricCard label="Active students" value={data.activeStudents} detail="Student accounts active in the last 30 days" icon={UserRoundCheck} />
        <MetricCard label="Active job listings" value={data.activeJobListings} detail="Current listings from verified feeds" icon={BriefcaseBusiness} />
        <MetricCard label="Tracked applications" value={data.totalApplications} detail="Student-owned application records" icon={ClipboardCheck} />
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
      <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/25 p-4 text-sm text-muted-foreground"><Activity className="mt-0.5 size-4 shrink-0 text-primary" /><p>All figures reflect real accounts, content, feedback, and recorded student activity.</p></div>
    </div>
  );
}