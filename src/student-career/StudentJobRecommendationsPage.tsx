import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, ExternalLink, MapPin, Wifi } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { assessmentEvidenceForSkills, matchCareerSkills, rankCareerRecommendations } from "./matching";
import { chunksOf, loadPagedRows, uniqueBySourceExternalId } from "./job-listings";
import { matchesManualLocations } from "./job-filters";
import { studentApplicationsQueryKey, studentJobSearchApplicationsQueryKey } from "./query-keys";
import { StudentCareerPage, StudentSignInCard, useStudentAccount } from "./StudentCareerShared";

type Job = Tables<"job_listings">;
type Skill = Pick<Tables<"student_skills">, "skill_name" | "self_assessed_percentage">;

function cleanDescription(value: string) {
  return value.replace(/<\s*br\s*\/?\s*>/gi, "\n").replace(/<\/(p|li|h[1-6]|div|section|ul|ol)>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").trim();
}

export default function StudentJobRecommendationsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const dataQuery = useQuery({
    queryKey: ["student-job-recommendations", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const [candidateJobs, skillsResult, assessmentsResult, applicationsResult, profileResult] = await Promise.all([
        loadPagedRows(async (from, to) => {
          const { data, error } = await supabase.from("job_listings").select("id,required_skills")
            .eq("is_active", true).eq("approval_status", "approved").order("id").range(from, to);
          if (error) throw error;
          return data ?? [];
        }),
        supabase.from("student_skills").select("skill_name,self_assessed_percentage").eq("profile_id", account!.id),
        supabase.from("student_skill_assessments").select("id,assessment_type,score_percent,completed_at,strengths,improvement_areas").eq("profile_id", account!.id).order("completed_at", { ascending: false }).limit(1),
        supabase.from("job_applications").select("job_listing_id,status").eq("profile_id", account!.id),
        supabase.from("profiles").select("current_location,preferred_locations,location_recommendations_enabled").eq("id", account!.id).maybeSingle(),
      ]);
      const error = skillsResult.error || assessmentsResult.error || applicationsResult.error || profileResult.error;
      if (error) throw error;
      const skills = (skillsResult.data ?? []) as Skill[];
      const comparableSkills = skills.map((skill) => ({ name: skill.skill_name, level: skill.self_assessed_percentage }));
      const matchingJobIds = candidateJobs
        .filter((job) => job.required_skills.length > 0 && matchCareerSkills(comparableSkills, job.required_skills).matchScore > 0)
        .map((job) => job.id);
      let jobs: Pick<Job, "id" | "source" | "external_id" | "title" | "company_name" | "company_logo" | "location" | "country" | "is_remote" | "job_type" | "required_skills" | "minimum_experience" | "salary_text" | "description" | "source_url" | "application_url" | "published_at" | "is_active">[] = [];
      if (matchingJobIds.length) {
        const batches = await Promise.all(chunksOf(matchingJobIds, 400).map(async (ids) => {
          const { data, error: detailsError } = await supabase.from("job_listings").select("id,source,external_id,title,company_name,company_logo,location,country,is_remote,job_type,required_skills,minimum_experience,salary_text,description,source_url,application_url,published_at,is_active")
            .eq("is_active", true).eq("approval_status", "approved").in("id", ids)
            .order("published_at", { ascending: false, nullsFirst: false }).order("id");
          if (detailsError) throw detailsError;
          return (data ?? []) as typeof jobs;
        }));
        jobs = uniqueBySourceExternalId(batches.flat());
      }
      return { jobs, skills, assessment: assessmentsResult.data?.[0] ?? null, applications: applicationsResult.data ?? [], profile: profileResult.data };
    },
  });
  const answerEvidenceQuery = useQuery({
    queryKey: ["student-recommendation-assessment-answers", account?.id, dataQuery.data?.assessment?.id],
    enabled: !!account && !!dataQuery.data?.assessment?.id,
    queryFn: async () => {
      const assessmentId = dataQuery.data!.assessment!.id;
      const { data, error } = await supabase.from("student_skill_assessment_answers").select("topic,question_prompt,selected_answer,correct_answer,is_correct").eq("profile_id", account!.id).eq("assessment_id", assessmentId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const applicationMutation = useMutation({
    mutationFn: async (jobListingId: string) => {
      if (!account) throw new Error("Sign in again to track an application.");
      const { error } = await supabase.from("job_applications").insert({ profile_id: account.id, job_listing_id: jobListingId, status: "applied", applied_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ["student-job-recommendations", account?.id] }), queryClient.invalidateQueries({ queryKey: studentApplicationsQueryKey(account?.id) }), queryClient.invalidateQueries({ queryKey: studentJobSearchApplicationsQueryKey(account?.id) })]); toast.success("Application added to your tracker."); },
    onError: () => toast.error("This job could not be added. It may already be in your application tracker."),
  });

  const recommendations = useMemo(() => {
    const skills = dataQuery.data?.skills ?? [];
    if (!skills.length) return [];
    const profile = dataQuery.data?.profile;
    const locationPreferences = profile?.location_recommendations_enabled ? [profile.current_location ?? "", ...(profile.preferred_locations ?? [])].filter(Boolean) : [];
    const scored = (dataQuery.data?.jobs ?? []).map((job) => ({ job, locationMatch: matchesManualLocations(job, locationPreferences), match: matchCareerSkills(skills.map((skill) => ({ name: skill.skill_name, level: skill.self_assessed_percentage })), job.required_skills), assessmentEvidence: assessmentEvidenceForSkills(job.required_skills, answerEvidenceQuery.data ?? []) }))
      .filter(({ job, match }) => job.required_skills.length > 0 && match.matchScore > 0);
    return rankCareerRecommendations(scored);
  }, [dataQuery.data, answerEvidenceQuery.data]);

  return <StudentCareerPage title="Job Recommendations" description="Roles are ranked by your saved skill ratings against active job-feed requirements. When you opt in to location recommendations, manually saved locations help break ties before related quiz evidence. These are learning matches, not hiring guarantees." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to view recommendations" description="Recommendations use your private skills and saved assessment results." /> : dataQuery.isLoading ? <div className="h-52 animate-pulse rounded-xl border bg-muted/40" /> : dataQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Job recommendations could not be loaded. Refresh and try again.</p> : <>
      {dataQuery.data?.assessment && <Card className="border-primary/20 bg-primary/[0.03] shadow-none"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="text-sm font-medium">Latest assessment context</p><p className="mt-1 text-sm text-muted-foreground">{dataQuery.data.assessment.assessment_type} · {dataQuery.data.assessment.score_percent}% · topics to review: {(dataQuery.data.assessment.improvement_areas ?? []).join(", ") || "none recorded"}</p></div><Link to="/student/assessment" className="text-sm font-medium text-primary underline">View assessment history</Link></CardContent></Card>}
      {!dataQuery.data?.skills.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">Add your skills to get relevant matches</p><p className="mt-2 text-sm text-muted-foreground">No job recommendations are generated from generic or sample data.</p><Button asChild className="mt-4"><Link to="/student/skills">Add my skills</Link></Button></CardContent></Card> : !recommendations.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center"><p className="font-medium">No current listing matches your saved skill ratings</p><p className="mt-2 text-sm text-muted-foreground">Try broadening your skills or search the verified feed. Stored listings primarily cover Europe, the UK, and remote roles; Find Jobs can request additional country results from Jooble when available.</p><Button asChild className="mt-4" variant="outline"><Link to="/student/jobs">Find jobs</Link></Button></CardContent></Card> : <>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Matched roles</h2><p className="text-sm text-muted-foreground">{recommendations.length} current listing{recommendations.length === 1 ? "" : "s"} with at least one match to your skills.</p></div><Button asChild variant="outline"><Link to="/student/jobs">Browse all verified jobs</Link></Button></div>
      <div className="grid gap-4 lg:grid-cols-2">{recommendations.map(({ job, locationMatch, match, assessmentEvidence }) => { const appliedStatus = dataQuery.data?.applications.find((row) => row.job_listing_id === job.id)?.status; const companyUrl = `/student/companies?company=${encodeURIComponent(job.company_name)}`; return <Card key={job.id} className="min-w-0 border-border/70 shadow-none"><CardHeader><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3">{job.company_logo ? <img src={job.company_logo} alt={`${job.company_name} logo`} className="size-10 rounded-lg border object-contain" /> : <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span>}<div className="min-w-0"><CardTitle className="break-words text-base">{job.title}</CardTitle><CardDescription className="mt-1"><Link className="underline underline-offset-2" to={companyUrl}>{job.company_name}</Link></CardDescription></div></div><div className="flex flex-wrap justify-end gap-1.5"><Badge variant="secondary">{job.source === "recruiter" ? "Administrator reviewed" : "Verified feed"}</Badge>{locationMatch && <Badge variant="outline">Preferred location</Badge>}</div></div></CardHeader><CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">{job.country && <Badge variant="outline">{job.country}</Badge>}{job.is_remote && <Badge variant="outline"><Wifi className="mr-1 size-3" />Remote</Badge>}{job.job_type && <Badge variant="outline" className="capitalize">{job.job_type.replace(/_/g, " ")}</Badge>}</div>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4" />{job.location || "Location not supplied"}{job.minimum_experience ? ` · ${job.minimum_experience}` : ""}</p>
          <div className="space-y-2 rounded-lg bg-muted/25 p-3"><div className="flex justify-between gap-2 text-sm"><span>Skill match · based on your self-ratings</span><span className="font-semibold">{match.matchScore}%</span></div><Progress value={match.matchScore} className="h-2" /><div className="grid gap-3 text-xs sm:grid-cols-2"><div><p className="font-medium">Your matching skills</p><p className="mt-1 text-muted-foreground">{match.matchedSkills.join(", ") || "None at 50% or higher"}</p></div><div><p className="font-medium">Skills to build</p><p className="mt-1 text-muted-foreground">{match.missingSkills.join(", ") || "No listed skill gaps"}</p></div></div></div>
          <div><p className="mb-2 text-xs font-medium">Required skills from listing</p><div className="flex flex-wrap gap-1.5">{job.required_skills.map((skill) => <Badge key={skill} variant="secondary" className="font-normal">{skill}</Badge>)}</div></div>
          {assessmentEvidence.length > 0 && <div className="rounded-lg border p-3"><p className="text-xs font-medium">Related evidence from your latest quiz</p><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{assessmentEvidence.map((answer, index) => <li key={`${answer.topic}-${index}`}>{answer.topic}: {answer.is_correct ? "answered correctly" : `review — correct answer: ${answer.correct_answer}`}</li>)}</ul></div>}
          <p className="line-clamp-4 whitespace-pre-line text-sm leading-6 text-muted-foreground">{cleanDescription(job.description)}</p>
          {job.salary_text && <p className="text-sm">Source-listed pay: {job.salary_text}</p>}
          <div className="flex flex-wrap gap-2 border-t pt-3"><Button asChild><a href={job.application_url} target="_blank" rel="noreferrer">Apply Now <ExternalLink className="ml-2 size-4" /></a></Button>{appliedStatus ? <Button asChild variant="outline"><Link to="/student/applications">{appliedStatus.replace(/_/g, " ")} · Track application</Link></Button> : <Button type="button" variant="outline" disabled={applicationMutation.isPending} onClick={() => applicationMutation.mutate(job.id)}>Add to My Applications</Button>}<Button asChild variant="ghost"><Link to={companyUrl}>Company profile</Link></Button></div>
          <p className="text-xs text-muted-foreground">The skill score compares your self-ratings with the source’s listed requirements; it does not predict hiring or eligibility. Review the original employer listing before applying.</p>
        </CardContent></Card>; })}</div>
      </>}
    </>}
  </StudentCareerPage>;
}