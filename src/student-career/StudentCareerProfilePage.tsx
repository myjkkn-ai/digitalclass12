import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, Download, FileText, GraduationCap, LogOut, MapPin, Plus, Save, ShieldCheck, Trash2, Upload, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { SkillProgressChart } from "./SkillProgressChart";
import { careerProfileSchema, studentSkillSchema, type CareerProfileFormValues } from "./validation";

type StudentIdentity = { id: string; email: string | null };
type StudentProfile = Tables<"profiles">;
type StudentSkill = Tables<"student_skills">;
type SkillHistory = Tables<"student_skill_progress">;
type StudentDocument = Tables<"student_documents">;
type StudentAssessment = Tables<"student_skill_assessments">;
type SkillCategory = "technical" | "non_technical" | "domain";
const DOCUMENT_BUCKET = "student-career-documents";
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const allowedDocumentTypes = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/jpeg", "image/png", "image/webp"]);

const emptyProfile: CareerProfileFormValues = {
  displayName: "", phoneNumber: "", dateOfBirth: "", gender: "", collegeName: "", degree: "", department: "",
  graduationYear: "", currentAcademicYear: "", currentSemester: "", gpaValue: "", gpaScale: "", percentage: "",
  backlogs: "", currentLocation: "", careerObjective: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "",
  careerInterests: "", preferredLocations: "", locationRecommendationsEnabled: false,
};

const profileColumns = "id,display_name,phone_number,date_of_birth,gender,college_name,degree,department,graduation_year,current_academic_year,current_semester,gpa_value,gpa_scale,percentage,backlogs,current_location,career_objective,linkedin_url,github_url,portfolio_url,career_interests,preferred_locations,location_recommendations_enabled";

function toProfileForm(profile: StudentProfile): CareerProfileFormValues {
  return {
    displayName: profile.display_name ?? "",
    phoneNumber: profile.phone_number ?? "",
    dateOfBirth: profile.date_of_birth ?? "",
    gender: profile.gender ?? "",
    collegeName: profile.college_name ?? "",
    degree: profile.degree ?? "",
    department: profile.department ?? "",
    graduationYear: profile.graduation_year === null ? "" : String(profile.graduation_year),
    currentAcademicYear: profile.current_academic_year === null ? "" : String(profile.current_academic_year),
    currentSemester: profile.current_semester === null ? "" : String(profile.current_semester),
    gpaValue: profile.gpa_value === null ? "" : String(profile.gpa_value),
    gpaScale: profile.gpa_scale === null ? "" : String(profile.gpa_scale),
    percentage: profile.percentage === null ? "" : String(profile.percentage),
    backlogs: profile.backlogs === null ? "" : String(profile.backlogs),
    currentLocation: profile.current_location ?? "",
    careerObjective: profile.career_objective ?? "",
    linkedinUrl: profile.linkedin_url ?? "",
    githubUrl: profile.github_url ?? "",
    portfolioUrl: profile.portfolio_url ?? "",
    careerInterests: profile.career_interests.join(", "),
    preferredLocations: profile.preferred_locations.join(", "),
    locationRecommendationsEnabled: profile.location_recommendations_enabled,
  };
}

function listFromText(value: string) {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 20);
}

function ProfileField({ label, id, error, children }: { label: string; id: string; error?: string; children: React.ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}{error && <p className="text-sm text-destructive">{error}</p>}</div>;
}

export default function StudentCareerProfilePage() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [profileForm, setProfileForm] = useState<CareerProfileFormValues>(emptyProfile);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [skillName, setSkillName] = useState("");
  const [skillCategory, setSkillCategory] = useState<SkillCategory>("technical");
  const [skillScore, setSkillScore] = useState(50);
  const [skillExperience, setSkillExperience] = useState("");
  const [skillError, setSkillError] = useState("");
  const [skillDrafts, setSkillDrafts] = useState<Record<string, number>>({});
  const [documentType, setDocumentType] = useState<"resume" | "certificate">("resume");
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentError, setDocumentError] = useState("");

  useEffect(() => {
    let active = true;
    const syncUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      setUser(!error && data.user ? { id: data.user.id, email: data.user.email ?? null } : null);
      setSessionLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setSessionLoading(false);
      } else {
        queueMicrotask(() => { if (active) void syncUser(); });
      }
    });
    void syncUser();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const profileQuery = useQuery({
    queryKey: ["student-career-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(profileColumns).eq("id", user!.id).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your student profile could not be found. Sign out and register again if this continues.");
      return data;
    },
  });
  const skillsQuery = useQuery({
    queryKey: ["student-career-skills", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skills").select("*").eq("profile_id", user!.id).order("skill_name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const historyQuery = useQuery({
    queryKey: ["student-career-skill-history", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skill_progress").select("*").eq("profile_id", user!.id).order("recorded_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });
  const documentsQuery = useQuery({
    queryKey: ["student-career-documents", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_documents").select("*").eq("profile_id", user!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const assessmentsQuery = useQuery({
    queryKey: ["student-skill-assessment-results", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_skill_assessments").select("id,assessment_type,score_percent,question_count,correct_count,strengths,improvement_areas,completed_at,profile_id,created_at").eq("profile_id", user!.id).order("completed_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as StudentAssessment[];
    },
  });

  useEffect(() => {
    if (profileQuery.data) setProfileForm(toProfileForm(profileQuery.data as StudentProfile));
  }, [profileQuery.data]);
  useEffect(() => {
    if (skillsQuery.data) setSkillDrafts(Object.fromEntries(skillsQuery.data.map((skill) => [skill.id, skill.self_assessed_percentage])));
  }, [skillsQuery.data]);

  const invalidateStudentCareer = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["student-career-profile", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["student-career-skills", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["student-career-skill-history", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["student-career-documents", user?.id] }),
    ]);
  };

  const saveProfileMutation = useMutation({
    mutationFn: async (values: CareerProfileFormValues) => {
      if (!user) throw new Error("Sign in again to save your profile.");
      const { data, error } = await supabase.from("profiles").update({
        display_name: values.displayName.trim(),
        phone_number: values.phoneNumber.trim() || null,
        date_of_birth: values.dateOfBirth || null,
        gender: values.gender.trim() || null,
        college_name: values.collegeName.trim() || null,
        degree: values.degree.trim() || null,
        department: values.department.trim() || null,
        graduation_year: values.graduationYear ? Number(values.graduationYear) : null,
        current_academic_year: values.currentAcademicYear ? Number(values.currentAcademicYear) : null,
        current_semester: values.currentSemester ? Number(values.currentSemester) : null,
        gpa_value: values.gpaValue ? Number(values.gpaValue) : null,
        gpa_scale: values.gpaScale ? Number(values.gpaScale) : null,
        percentage: values.percentage ? Number(values.percentage) : null,
        backlogs: values.backlogs ? Number(values.backlogs) : null,
        current_location: values.currentLocation.trim() || null,
        career_objective: values.careerObjective.trim() || null,
        linkedin_url: values.linkedinUrl.trim() || null,
        github_url: values.githubUrl.trim() || null,
        portfolio_url: values.portfolioUrl.trim() || null,
        career_interests: listFromText(values.careerInterests),
        preferred_locations: listFromText(values.preferredLocations),
        location_recommendations_enabled: values.locationRecommendationsEnabled,
        updated_at: new Date().toISOString(),
      }).eq("id", user.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your profile was not saved. Please try again.");
    },
    onSuccess: async () => { await invalidateStudentCareer(); toast.success("Career profile saved."); },
    onError: () => toast.error("Your profile could not be saved. Please check your connection and try again."),
  });

  const addSkillMutation = useMutation({
    mutationFn: async (values: { skillName: string; category: SkillCategory; selfAssessedPercentage: number; yearsExperience: string }) => {
      if (!user) throw new Error("Sign in again to manage your skills.");
      const parsed = studentSkillSchema.safeParse(values);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the skill details.");
      const { error } = await supabase.from("student_skills").insert({
        profile_id: user.id,
        skill_name: parsed.data.skillName,
        category: parsed.data.category,
        self_assessed_percentage: parsed.data.selfAssessedPercentage,
        years_experience: parsed.data.yearsExperience ? Number(parsed.data.yearsExperience) : null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await invalidateStudentCareer();
      setSkillName(""); setSkillScore(50); setSkillExperience(""); setSkillError("");
      toast.success("Skill added as a self-assessment.");
    },
    onError: (error) => setSkillError(error.message.includes("student_skills_profile_name_unique") ? "That skill is already in your list." : error.message || "The skill could not be added."),
  });

  const updateSkillMutation = useMutation({
    mutationFn: async ({ skill, score }: { skill: StudentSkill; score: number }) => {
      if (!user) throw new Error("Sign in again to manage your skills.");
      const { error } = await supabase.from("student_skills").update({ self_assessed_percentage: score, updated_at: new Date().toISOString() }).eq("id", skill.id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await invalidateStudentCareer(); toast.success("Self-assessed rating saved."); },
    onError: () => toast.error("The skill rating could not be saved."),
  });

  const deleteSkillMutation = useMutation({
    mutationFn: async (skill: StudentSkill) => {
      if (!user) throw new Error("Sign in again to manage your skills.");
      const { error } = await supabase.from("student_skills").delete().eq("id", skill.id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await invalidateStudentCareer(); toast.success("Skill removed from your profile."); },
    onError: () => toast.error("The skill could not be removed."),
  });

  const uploadDocumentMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in again to upload a document.");
      const trimmedTitle = documentTitle.trim();
      if (!trimmedTitle || trimmedTitle.length > 160) throw new Error("Enter a document title between 1 and 160 characters.");
      if (!documentFile) throw new Error("Choose a resume or certificate file first.");
      if (documentFile.size <= 0 || documentFile.size > MAX_DOCUMENT_BYTES) throw new Error("Files must be smaller than 15 MB.");
      if (!allowedDocumentTypes.has(documentFile.type)) throw new Error("Upload a PDF, Word document, JPG, PNG, or WebP file.");
      const safeFilename = documentFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "student-document";
      const storagePath = `${user.id}/${crypto.randomUUID()}-${safeFilename}`;
      const { error: uploadError } = await supabase.storage.from(DOCUMENT_BUCKET).upload(storagePath, documentFile, { contentType: documentFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: recordError } = await supabase.from("student_documents").insert({
        profile_id: user.id,
        document_type: documentType,
        title: trimmedTitle,
        original_filename: safeFilename.slice(0, 255),
        storage_path: storagePath,
        mime_type: documentFile.type,
        file_size_bytes: documentFile.size,
      });
      if (recordError) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);
        throw recordError;
      }
    },
    onSuccess: async () => {
      await invalidateStudentCareer();
      setDocumentTitle(""); setDocumentFile(null); setDocumentError("");
      const input = document.getElementById("career-document-file") as HTMLInputElement | null;
      if (input) input.value = "";
      toast.success("Private document uploaded.");
    },
    onError: (error) => setDocumentError(error.message || "The document could not be uploaded."),
  });

  const deleteDocumentMutation = useMutation({
    mutationFn: async (row: StudentDocument) => {
      if (!user) throw new Error("Sign in again to manage your documents.");
      const { error: fileError } = await supabase.storage.from(DOCUMENT_BUCKET).remove([row.storage_path]);
      if (fileError) throw fileError;
      const { error } = await supabase.from("student_documents").delete().eq("id", row.id).eq("profile_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => { await invalidateStudentCareer(); toast.success("Document removed."); },
    onError: () => toast.error("The document could not be removed. Please try again."),
  });

  const openDocument = async (row: StudentDocument) => {
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(row.storage_path, 60);
    if (error || !data?.signedUrl) { toast.error("This private document could not be opened."); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = careerProfileSchema.safeParse(profileForm);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) if (!errors[String(issue.path[0])]) errors[String(issue.path[0])] = issue.message;
      setProfileErrors(errors);
      return;
    }
    setProfileErrors({});
    saveProfileMutation.mutate(parsed.data);
  };

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true); setSignInError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (error) setSignInError("We couldn’t sign you in. Check your email and password, or create a student account.");
    else setPassword("");
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("You could not be signed out. Please try again.");
    else toast.success("Signed out.");
  };

  const updateForm = (key: keyof CareerProfileFormValues, value: string | boolean) => {
    setProfileForm((current) => ({ ...current, [key]: value }));
    setProfileErrors((current) => ({ ...current, [key]: "" }));
  };

  const skills = skillsQuery.data ?? [];
  const profileCompletion = useMemo(() => {
    const profile = profileQuery.data;
    if (!profile) return 0;
    const fields = [profile.display_name, profile.phone_number, profile.college_name, profile.degree, profile.department, profile.graduation_year, profile.career_objective, profile.current_location];
    return Math.round(fields.filter(Boolean).length / fields.length * 100);
  }, [profileQuery.data]);

  if (sessionLoading) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking your student session…</main>;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness className="size-5" /></span><div><p className="font-semibold">DigiLearn AI</p><p className="text-xs text-muted-foreground">Student career profile</p></div></div>
          {user && <div className="flex items-center gap-3"><span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">{user.email}</span><Button type="button" size="sm" variant="outline" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Logout</Button></div>}
        </div>
        <nav aria-label="Student navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-4 sm:px-6">
          <NavLink to="/student" end className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Student Dashboard</NavLink>
          <NavLink to="/student/profile" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Career Profile</NavLink>
          <NavLink to="/student/assessment" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Skill Assessment</NavLink>
          <NavLink to="/student/career-assistant" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Career AI</NavLink>
          <NavLink to="/student/jobs" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Find Jobs</NavLink>
          <NavLink to="/student/applications" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Applications</NavLink>
          <NavLink to="/student/saved-jobs" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Saved Jobs</NavLink>
          <NavLink to="/student/development" className={({ isActive }) => `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>Career Toolkit</NavLink>
          <NavLink to="/courses" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent">Courses &amp; Lessons</NavLink>
          <NavLink to="/feedback" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent">Feedback</NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-primary">Your next opportunity starts with your profile</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Career Profile</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Add your education, interests, and skills to personalize future career guidance. Your skill percentages are self-reported unless you complete a verified assessment.</p></div>{user && <div className="rounded-xl border bg-card px-4 py-3 text-sm"><p className="text-muted-foreground">Profile completion</p><p className="mt-1 text-xl font-semibold">{profileCompletion}%</p></div>}</div>

        {!user ? (
          <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Your career profile and skills are private to your account.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="career-signin-email">Email address</Label><Input id="career-signin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="career-signin-password">Password</Label><Input id="career-signin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form><p className="text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline-offset-4">Create a student account</Link></p><p className="text-center text-xs text-muted-foreground">Google sign-in is available from Student Registration.</p></CardContent></Card>
        ) : profileQuery.isLoading || skillsQuery.isLoading || historyQuery.isLoading || documentsQuery.isLoading || assessmentsQuery.isLoading ? <div className="h-48 animate-pulse rounded-2xl border bg-muted/40" /> : profileQuery.error || skillsQuery.error || historyQuery.error || documentsQuery.error || assessmentsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your career profile could not be loaded. Refresh the page and try again.</p> : (
          <>
            <section className="grid gap-4 sm:grid-cols-3" aria-label="Career profile summary">
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><UserRound className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Skills added</p><p className="font-semibold">{skills.length}</p></div></CardContent></Card>
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><ShieldCheck className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Server-scored assessments</p><p className="font-semibold">{assessmentsQuery.data?.length ? `${assessmentsQuery.data.length} · latest ${assessmentsQuery.data[0].score_percent}%` : "None yet"}</p></div></CardContent></Card>
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><MapPin className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Preferred locations</p><p className="max-w-56 truncate font-semibold">{profileForm.preferredLocations || "Not set"}</p></div></CardContent></Card>
            </section>

            <form onSubmit={saveProfile} className="space-y-6" noValidate>
              <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Personal and academic details</CardTitle><CardDescription>These details are editable and visible only to you and authorized administrators.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField label="Full name" id="career-profile-name" error={profileErrors.displayName}><Input id="career-profile-name" autoComplete="name" value={profileForm.displayName} onChange={(event) => updateForm("displayName", event.target.value)} /></ProfileField>
                <ProfileField label="Email address" id="career-profile-email"><Input id="career-profile-email" type="email" value={user.email ?? ""} readOnly disabled /></ProfileField>
                <ProfileField label="Phone number" id="career-profile-phone" error={profileErrors.phoneNumber}><Input id="career-profile-phone" type="tel" autoComplete="tel" value={profileForm.phoneNumber} onChange={(event) => updateForm("phoneNumber", event.target.value)} /></ProfileField>
                <ProfileField label="Date of birth" id="career-profile-dob" error={profileErrors.dateOfBirth}><Input id="career-profile-dob" type="date" value={profileForm.dateOfBirth} onChange={(event) => updateForm("dateOfBirth", event.target.value)} /></ProfileField>
                <ProfileField label="Gender (optional)" id="career-profile-gender" error={profileErrors.gender}><select id="career-profile-gender" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profileForm.gender} onChange={(event) => updateForm("gender", event.target.value)}><option value="">Prefer not to say</option><option value="woman">Woman</option><option value="man">Man</option><option value="non-binary">Non-binary</option><option value="self-describe">Self-describe</option></select></ProfileField>
                <ProfileField label="College / university" id="career-profile-college" error={profileErrors.collegeName}><Input id="career-profile-college" autoComplete="organization" value={profileForm.collegeName} onChange={(event) => updateForm("collegeName", event.target.value)} /></ProfileField>
                <ProfileField label="Degree" id="career-profile-degree" error={profileErrors.degree}><Input id="career-profile-degree" placeholder="B.Sc, BCA, B.Tech…" value={profileForm.degree} onChange={(event) => updateForm("degree", event.target.value)} /></ProfileField>
                <ProfileField label="Department" id="career-profile-department" error={profileErrors.department}><Input id="career-profile-department" value={profileForm.department} onChange={(event) => updateForm("department", event.target.value)} /></ProfileField>
                <ProfileField label="Graduation year" id="career-profile-graduation" error={profileErrors.graduationYear}><Input id="career-profile-graduation" type="number" min="1970" max="2200" inputMode="numeric" value={profileForm.graduationYear} onChange={(event) => updateForm("graduationYear", event.target.value)} /></ProfileField>
                <ProfileField label="Current academic year" id="career-profile-year" error={profileErrors.currentAcademicYear}><Input id="career-profile-year" type="number" min="1" max="12" value={profileForm.currentAcademicYear} onChange={(event) => updateForm("currentAcademicYear", event.target.value)} /></ProfileField>
                <ProfileField label="Current semester" id="career-profile-semester" error={profileErrors.currentSemester}><Input id="career-profile-semester" type="number" min="1" max="20" value={profileForm.currentSemester} onChange={(event) => updateForm("currentSemester", event.target.value)} /></ProfileField>
                <div className="grid grid-cols-2 gap-3"><ProfileField label="GPA / CGPA" id="career-profile-gpa" error={profileErrors.gpaValue}><Input id="career-profile-gpa" type="number" min="0" step="0.01" value={profileForm.gpaValue} onChange={(event) => updateForm("gpaValue", event.target.value)} /></ProfileField><ProfileField label="Scale" id="career-profile-gpa-scale" error={profileErrors.gpaScale}><Input id="career-profile-gpa-scale" type="number" min="0.01" step="0.01" placeholder="4 or 10" value={profileForm.gpaScale} onChange={(event) => updateForm("gpaScale", event.target.value)} /></ProfileField></div>
                <ProfileField label="Percentage (optional)" id="career-profile-percentage" error={profileErrors.percentage}><Input id="career-profile-percentage" type="number" min="0" max="100" step="0.01" value={profileForm.percentage} onChange={(event) => updateForm("percentage", event.target.value)} /></ProfileField>
                <ProfileField label="Backlogs (optional)" id="career-profile-backlogs" error={profileErrors.backlogs}><Input id="career-profile-backlogs" type="number" min="0" step="1" value={profileForm.backlogs} onChange={(event) => updateForm("backlogs", event.target.value)} /></ProfileField>
              </CardContent></Card>

              <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><BriefcaseBusiness className="size-5 text-primary" />Career preferences</CardTitle><CardDescription>Location is optional; job search will remain available if you leave it blank.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
                <ProfileField label="Current location" id="career-profile-location" error={profileErrors.currentLocation}><Input id="career-profile-location" placeholder="City, state, country" value={profileForm.currentLocation} onChange={(event) => updateForm("currentLocation", event.target.value)} /></ProfileField>
                <ProfileField label="Preferred job locations (comma-separated)" id="career-profile-preferred-locations" error={profileErrors.preferredLocations}><Input id="career-profile-preferred-locations" placeholder="Chennai, Bengaluru, Remote" value={profileForm.preferredLocations} onChange={(event) => updateForm("preferredLocations", event.target.value)} /></ProfileField>
                <ProfileField label="Career interests (comma-separated)" id="career-profile-interests" error={profileErrors.careerInterests}><Input id="career-profile-interests" placeholder="Software development, Data analytics" value={profileForm.careerInterests} onChange={(event) => updateForm("careerInterests", event.target.value)} /></ProfileField>
                <div className="flex items-center gap-3 rounded-lg border p-3"><input id="career-location-recommendations" type="checkbox" checked={profileForm.locationRecommendationsEnabled} onChange={(event) => updateForm("locationRecommendationsEnabled", event.target.checked)} className="size-4 accent-primary" /><Label htmlFor="career-location-recommendations" className="cursor-pointer leading-5">Use my saved location for nearby recommendations</Label></div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="career-profile-objective">Career objective</Label><Textarea id="career-profile-objective" rows={3} value={profileForm.careerObjective} onChange={(event) => updateForm("careerObjective", event.target.value)} placeholder="What kind of work are you aiming for?" />{profileErrors.careerObjective && <p className="text-sm text-destructive">{profileErrors.careerObjective}</p>}</div>
                <ProfileField label="LinkedIn profile" id="career-profile-linkedin" error={profileErrors.linkedinUrl}><Input id="career-profile-linkedin" type="url" placeholder="https://…" value={profileForm.linkedinUrl} onChange={(event) => updateForm("linkedinUrl", event.target.value)} /></ProfileField>
                <ProfileField label="GitHub profile" id="career-profile-github" error={profileErrors.githubUrl}><Input id="career-profile-github" type="url" placeholder="https://…" value={profileForm.githubUrl} onChange={(event) => updateForm("githubUrl", event.target.value)} /></ProfileField>
                <ProfileField label="Portfolio website" id="career-profile-portfolio" error={profileErrors.portfolioUrl}><Input id="career-profile-portfolio" type="url" placeholder="https://…" value={profileForm.portfolioUrl} onChange={(event) => updateForm("portfolioUrl", event.target.value)} /></ProfileField>
                <div className="flex items-end"><Button type="submit" disabled={saveProfileMutation.isPending} className="w-full sm:w-auto">{saveProfileMutation.isPending ? "Saving profile…" : <><Save className="mr-2 size-4" />Save profile</>}</Button></div>
              </CardContent></Card>
            </form>

            <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><GraduationCap className="size-5 text-primary" />My skills</CardTitle><CardDescription>Add as many skills as you need. Every percentage below is a student self-assessment, not a verified test score.</CardDescription></CardHeader><CardContent className="space-y-5">
              <form onSubmit={(event) => { event.preventDefault(); setSkillError(""); const parsed = studentSkillSchema.safeParse({ skillName, category: skillCategory, selfAssessedPercentage: skillScore, yearsExperience: skillExperience }); if (!parsed.success) { setSkillError(parsed.error.issues[0]?.message ?? "Check the skill details."); return; } addSkillMutation.mutate(parsed.data); }} className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-2 lg:col-span-2"><Label htmlFor="new-career-skill">Skill name</Label><Input id="new-career-skill" value={skillName} onChange={(event) => setSkillName(event.target.value)} placeholder="e.g. Python" maxLength={100} /></div>
                <div className="space-y-2"><Label htmlFor="new-career-skill-category">Category</Label><select id="new-career-skill-category" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={skillCategory} onChange={(event) => setSkillCategory(event.target.value as SkillCategory)}><option value="technical">Technical</option><option value="non_technical">Non-technical</option><option value="domain">Domain</option></select></div>
                <div className="space-y-2"><Label htmlFor="new-career-skill-experience">Years’ experience</Label><Input id="new-career-skill-experience" type="number" min="0" max="80" step="0.1" value={skillExperience} onChange={(event) => setSkillExperience(event.target.value)} placeholder="Optional" /></div>
                <div className="space-y-2"><Label htmlFor="new-career-skill-score">Self-rating: {skillScore}%</Label><input id="new-career-skill-score" aria-label="New skill self-assessment percentage" type="range" min="0" max="100" step="1" value={skillScore} onChange={(event) => setSkillScore(Number(event.target.value))} className="mt-3 w-full accent-primary" /></div>
                <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-5">{skillError && <p role="alert" className="text-sm text-destructive">{skillError}</p>}<Button type="submit" disabled={addSkillMutation.isPending} className="ml-auto"><Plus className="mr-2 size-4" />{addSkillMutation.isPending ? "Adding…" : "Add skill"}</Button></div>
              </form>
              {skillsQuery.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-muted/40" /> : !skills.length ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No skills yet. Add the skills you use or want to develop.</p> : <div className="space-y-3">{skills.map((skill) => <div key={skill.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{skill.skill_name}</h3><p className="mt-1 text-xs capitalize text-muted-foreground">{skill.category.replace("_", " ")} · Self-assessed</p></div><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${skill.skill_name}`} disabled={deleteSkillMutation.isPending} onClick={() => { if (window.confirm(`Remove ${skill.skill_name} from your profile?`)) deleteSkillMutation.mutate(skill); }}><Trash2 className="size-4" /></Button></div><div className="mt-3 flex items-center gap-3"><input aria-label={`Self-assessed ${skill.skill_name} percentage`} type="range" min="0" max="100" step="1" value={skillDrafts[skill.id] ?? skill.self_assessed_percentage} onChange={(event) => setSkillDrafts((current) => ({ ...current, [skill.id]: Number(event.target.value) }))} className="w-full accent-primary" /><span className="w-12 text-right text-sm tabular-nums">{skillDrafts[skill.id] ?? skill.self_assessed_percentage}%</span><Button type="button" size="sm" variant="outline" disabled={updateSkillMutation.isPending || (skillDrafts[skill.id] ?? skill.self_assessed_percentage) === skill.self_assessed_percentage} onClick={() => updateSkillMutation.mutate({ skill, score: skillDrafts[skill.id] ?? skill.self_assessed_percentage })}>Save</Button></div></div>)}</div>}
            </CardContent></Card>

            <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5 text-primary" />Resumes and certificates</CardTitle><CardDescription>Files are private to your account and authorized administrators. PDF, Word, JPG, PNG, and WebP · up to 15 MB each.</CardDescription></CardHeader><CardContent className="space-y-4">
              <form onSubmit={(event) => { event.preventDefault(); setDocumentError(""); uploadDocumentMutation.mutate(); }} className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2"><Label htmlFor="career-document-type">Document type</Label><select id="career-document-type" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={documentType} onChange={(event) => setDocumentType(event.target.value as "resume" | "certificate")}><option value="resume">Resume</option><option value="certificate">Certificate</option></select></div>
                <div className="space-y-2"><Label htmlFor="career-document-title">Title</Label><Input id="career-document-title" maxLength={160} value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} placeholder="e.g. Internship certificate" /></div>
                <div className="space-y-2 lg:col-span-2"><Label htmlFor="career-document-file">Choose file</Label><Input id="career-document-file" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp" onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} /></div>
                <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">{documentError && <p role="alert" className="text-sm text-destructive">{documentError}</p>}<Button type="submit" disabled={uploadDocumentMutation.isPending} className="ml-auto"><Upload className="mr-2 size-4" />{uploadDocumentMutation.isPending ? "Uploading…" : "Upload privately"}</Button></div>
              </form>
              {documentsQuery.isLoading ? <div className="h-20 animate-pulse rounded-xl bg-muted/40" /> : !documentsQuery.data?.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No resumes or certificates uploaded yet.</p> : <div className="divide-y rounded-xl border">{documentsQuery.data.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{row.title}</p><p className="mt-1 text-xs capitalize text-muted-foreground">{row.document_type} · {row.original_filename} · {new Date(row.created_at).toLocaleDateString()}</p></div><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void openDocument(row)}><Download className="mr-2 size-4" />Open</Button><Button type="button" size="icon" variant="ghost" aria-label={`Delete ${row.title}`} disabled={deleteDocumentMutation.isPending} onClick={() => { if (window.confirm(`Delete ${row.title}?`)) deleteDocumentMutation.mutate(row); }}><Trash2 className="size-4" /></Button></div></div>)}</div>}
              <p className="text-xs text-muted-foreground">Resume text extraction and AI resume analysis are not enabled yet; files are stored securely and can be opened by you.</p>
            </CardContent></Card>

            <SkillProgressChart history={(historyQuery.data ?? []) as SkillHistory[]} skills={skills as StudentSkill[]} />
            <p className="text-xs text-muted-foreground">Your profile details and skill ratings are available only to your signed-in account and authorized administrators.</p>
          </>
        )}
      </main>
    </div>
  );
}