import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, GraduationCap, LogOut, MapPin, Plus, Save, ShieldCheck, Trash2, UserRound } from "lucide-react";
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
import { degreeSuggestions, departmentOptionsForDegree, genderOptions, normalizeGender, normalizeSemester, semesterOptions } from "./profile-options";
import { CollegeDirectoryPicker } from "./CollegeDirectoryPicker";
import { StudentCareerNavigation } from "./StudentCareerShared";
import { StarRatingInput } from "./StarRatingInput";
import { percentageToStarRating, starRatingToPercentage } from "./rating";
import { useAuthSignOut } from "@/hooks/use-auth-sign-out";
import { addPreferredLocation, normalizePreferredLocations, removePreferredLocation, updatePreferredLocation } from "./preferred-locations";

type StudentIdentity = { id: string; email: string | null };
type StudentProfile = Tables<"profiles">;
type StudentSkill = Tables<"student_skills">;
type SkillHistory = Tables<"student_skill_progress">;
type StudentAssessment = Tables<"student_skill_assessments">;
type SkillCategory = "technical" | "non_technical" | "domain";

const emptyProfile: CareerProfileFormValues = {
  displayName: "", phoneNumber: "", dateOfBirth: "", gender: "", collegeName: "", degree: "", department: "",
  graduationYear: "", currentSemester: "", gpaValue: "", currentLocation: "", careerObjective: "", linkedinUrl: "",
  careerInterests: "", preferredLocations: "", locationRecommendationsEnabled: false,
};

const profileColumns = "id,display_name,phone_number,date_of_birth,gender,college_name,college_id,degree,department,graduation_year,current_semester_label,gpa_value,current_location,current_location_details,career_objective,linkedin_url,career_interests,preferred_locations,preferred_location_details,location_recommendations_enabled,recruiter_discoverable,recruiter_resume_discoverable";

function toProfileForm(profile: StudentProfile): CareerProfileFormValues {
  return {
    displayName: profile.display_name ?? "",
    phoneNumber: profile.phone_number ?? "",
    dateOfBirth: profile.date_of_birth ?? "",
    gender: normalizeGender(profile.gender),
    collegeName: profile.college_name ?? "",
    degree: profile.degree ?? "",
    department: profile.department ?? "",
    graduationYear: profile.graduation_year === null ? "" : String(profile.graduation_year),
    currentSemester: normalizeSemester(profile.current_semester_label),
    gpaValue: profile.gpa_value === null ? "" : String(profile.gpa_value),
    currentLocation: profile.current_location ?? "",
    careerObjective: profile.career_objective ?? "",
    linkedinUrl: profile.linkedin_url ?? "",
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
  const signOut = useAuthSignOut("/student/login");
  const [user, setUser] = useState<StudentIdentity | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [profileForm, setProfileForm] = useState<CareerProfileFormValues>(emptyProfile);
  const [recruiterDiscoverable, setRecruiterDiscoverable] = useState(false);
  const [recruiterResumeDiscoverable, setRecruiterResumeDiscoverable] = useState(false);
  const [selectedCollegeId, setSelectedCollegeId] = useState<string | null>(null);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [preferredLocationInput, setPreferredLocationInput] = useState("");
  const [preferredLocationsDirty, setPreferredLocationsDirty] = useState(false);
  const [preferredLocations, setPreferredLocations] = useState<string[]>([]);
  const [editingPreferredLocation, setEditingPreferredLocation] = useState<string | null>(null);
  const [skillName, setSkillName] = useState("");
  const [skillCategory, setSkillCategory] = useState<SkillCategory>("technical");
  const [skillRating, setSkillRating] = useState(3);
  const [skillExperience, setSkillExperience] = useState("");
  const [skillError, setSkillError] = useState("");
  const [skillRatingDrafts, setSkillRatingDrafts] = useState<Record<string, number>>({});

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
    if (profileQuery.data) {
      setProfileForm(toProfileForm(profileQuery.data as StudentProfile));
      setRecruiterDiscoverable(Boolean(profileQuery.data.recruiter_discoverable));
      setRecruiterResumeDiscoverable(Boolean(profileQuery.data.recruiter_resume_discoverable));
      setSelectedCollegeId(profileQuery.data.college_id ?? null);
      const locations = normalizePreferredLocations(profileQuery.data.preferred_locations ?? []);
      setPreferredLocations(locations);
      setPreferredLocationInput("");
      setEditingPreferredLocation(null);
      setPreferredLocationsDirty(false);
    }
  }, [profileQuery.data]);
  useEffect(() => {
    if (skillsQuery.data) setSkillRatingDrafts(Object.fromEntries(skillsQuery.data.map((skill) => [skill.id, skill.self_rating ?? percentageToStarRating(skill.self_assessed_percentage)])));
  }, [skillsQuery.data]);

  const invalidateStudentCareer = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["student-career-profile", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["student-career-skills", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["student-career-skill-history", user?.id] }),
    ]);
  };

  const saveProfileMutation = useMutation({
    mutationFn: async (values: CareerProfileFormValues) => {
      if (!user) throw new Error("Sign in again to save your profile.");
      const selectedPreferredLocations = preferredLocationsDirty
        ? normalizePreferredLocations(preferredLocations)
        : listFromText(values.preferredLocations);
      const currentLocation = values.currentLocation.trim();
      const savedPreferredLocations = profileQuery.data?.preferred_locations ?? [];
      const preferredLocationsChanged = JSON.stringify(selectedPreferredLocations) !== JSON.stringify(savedPreferredLocations);
      const { data, error } = await supabase.from("profiles").update({
        display_name: values.displayName.trim(),
        phone_number: values.phoneNumber.trim() || null,
        date_of_birth: values.dateOfBirth || null,
        gender: values.gender.trim() || null,
        college_name: values.collegeName.trim() || null,
        college_id: selectedCollegeId,
        degree: values.degree.trim() || null,
        department: values.department.trim() || null,
        graduation_year: values.graduationYear ? Number(values.graduationYear) : null,
        current_semester_label: values.currentSemester || null,
        gpa_value: values.gpaValue ? Number(values.gpaValue) : null,
        current_location: currentLocation || null,
        current_location_details: currentLocation !== (profileQuery.data?.current_location ?? "") ? null : profileQuery.data?.current_location_details ?? null,
        career_objective: values.careerObjective.trim() || null,
        linkedin_url: values.linkedinUrl.trim() || null,
        career_interests: listFromText(values.careerInterests),
        preferred_locations: selectedPreferredLocations,
        preferred_location_details: preferredLocationsChanged ? null : profileQuery.data?.preferred_location_details ?? null,
        location_recommendations_enabled: values.locationRecommendationsEnabled,
        recruiter_discoverable: recruiterDiscoverable,
        recruiter_resume_discoverable: recruiterDiscoverable && recruiterResumeDiscoverable,
        updated_at: new Date().toISOString(),
      }).eq("id", user.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your profile was not saved. Please try again.");
    },
    onSuccess: async () => { await invalidateStudentCareer(); toast.success("Career profile saved."); },
    onError: () => toast.error("Your profile could not be saved. Please check your connection and try again."),
  });

  const addSkillMutation = useMutation({
    mutationFn: async (values: { skillName: string; category: SkillCategory; selfRating: number; yearsExperience: string }) => {
      if (!user) throw new Error("Sign in again to manage your skills.");
      const parsed = studentSkillSchema.safeParse({ ...values, selfAssessedPercentage: starRatingToPercentage(values.selfRating) });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the skill details.");
      const { error } = await supabase.from("student_skills").insert({
        profile_id: user.id,
        skill_name: parsed.data.skillName,
        category: parsed.data.category,
        self_assessed_percentage: parsed.data.selfAssessedPercentage,
        self_rating: values.selfRating,
        years_experience: parsed.data.yearsExperience ? Number(parsed.data.yearsExperience) : null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await invalidateStudentCareer();
      setSkillName(""); setSkillRating(3); setSkillExperience(""); setSkillError("");
      toast.success("Skill added as a self-assessment.");
    },
    onError: (error) => setSkillError(error.message.includes("student_skills_profile_name_unique") ? "That skill is already in your list." : error.message || "The skill could not be added."),
  });

  const updateSkillMutation = useMutation({
    mutationFn: async ({ skill, rating }: { skill: StudentSkill; rating: number }) => {
      if (!user) throw new Error("Sign in again to manage your skills.");
      const { error } = await supabase.from("student_skills").update({ self_rating: rating, self_assessed_percentage: starRatingToPercentage(rating), updated_at: new Date().toISOString() }).eq("id", skill.id).eq("profile_id", user.id);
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

  const updateForm = (key: keyof CareerProfileFormValues, value: string | boolean) => {
    setProfileForm((current) => ({ ...current, [key]: value }));
    setProfileErrors((current) => ({ ...current, [key]: "" }));
  };

  const savePreferredLocation = () => {
    const value = preferredLocationInput.trim();
    if (!value) return;
    const next = editingPreferredLocation
      ? updatePreferredLocation(preferredLocations, editingPreferredLocation, value)
      : addPreferredLocation(preferredLocations, value);
    setPreferredLocations(next);
    setPreferredLocationInput("");
    setEditingPreferredLocation(null);
    setPreferredLocationsDirty(true);
    updateForm("preferredLocations", next.join(", "));
  };

  const editPreferredLocation = (value: string) => {
    setEditingPreferredLocation(value);
    setPreferredLocationInput(value);
  };

  const deletePreferredLocation = (value: string) => {
    const next = removePreferredLocation(preferredLocations, value);
    setPreferredLocations(next);
    setPreferredLocationsDirty(true);
    updateForm("preferredLocations", next.join(", "));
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
        <StudentCareerNavigation />
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-primary">Your next opportunity starts with your profile</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Career Profile</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Add your education, interests, and skills to personalize future career guidance. Your skill percentages are self-reported unless you complete a verified assessment.</p></div>{user && <div className="rounded-xl border bg-card px-4 py-3 text-sm"><p className="text-muted-foreground">Profile completion</p><p className="mt-1 text-xl font-semibold">{profileCompletion}%</p></div>}</div>

        {!user ? (
          <Card className="mx-auto max-w-xl border-border/70 shadow-none"><CardHeader><CardTitle>Sign in to your student account</CardTitle><CardDescription>Your career profile and skills are private to your account.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => void signIn(event)} className="space-y-4"><div className="space-y-2"><Label htmlFor="career-signin-email">Email address</Label><Input id="career-signin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="career-signin-password">Password</Label><Input id="career-signin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{signInError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{signInError}</p>}<Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button></form><p className="text-center text-sm text-muted-foreground">New to DigiLearn? <Link to="/student/register" className="font-medium text-primary underline-offset-4">Create a student account</Link></p><p className="text-center text-xs text-muted-foreground">Google sign-in is available from Student Registration.</p></CardContent></Card>
        ) : profileQuery.isLoading || skillsQuery.isLoading || historyQuery.isLoading || assessmentsQuery.isLoading ? <div className="h-48 animate-pulse rounded-2xl border bg-muted/40" /> : profileQuery.error || skillsQuery.error || historyQuery.error || assessmentsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your career profile could not be loaded. Refresh the page and try again.</p> : (
          <>
            <section className="grid gap-4 sm:grid-cols-3" aria-label="Career profile summary">
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><UserRound className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Skills added</p><p className="font-semibold">{skills.length}</p></div></CardContent></Card>
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><ShieldCheck className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Server-scored assessments</p><p className="font-semibold">{assessmentsQuery.data?.length ? `${assessmentsQuery.data.length} · latest ${assessmentsQuery.data[0].score_percent}%` : "None yet"}</p></div></CardContent></Card>
              <Card className="shadow-none"><CardContent className="flex items-center gap-3 p-4"><MapPin className="size-5 text-primary" /><div><p className="text-xs text-muted-foreground">Preferred locations</p><p className="max-w-56 truncate font-semibold">{profileForm.preferredLocations || "Not set"}</p></div></CardContent></Card>
            </section>

            <form onSubmit={saveProfile} className="space-y-6" noValidate>
              <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Personal and academic details</CardTitle><CardDescription>These details are private by default. Recruiter access follows the separate discovery choices below.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField label="Full name" id="career-profile-name" error={profileErrors.displayName}><Input id="career-profile-name" autoComplete="name" value={profileForm.displayName} onChange={(event) => updateForm("displayName", event.target.value)} /></ProfileField>
                <ProfileField label="Email address" id="career-profile-email"><Input id="career-profile-email" type="email" value={user.email ?? ""} readOnly disabled /></ProfileField>
                <ProfileField label="Phone number" id="career-profile-phone" error={profileErrors.phoneNumber}><Input id="career-profile-phone" type="tel" autoComplete="tel" value={profileForm.phoneNumber} onChange={(event) => updateForm("phoneNumber", event.target.value)} /></ProfileField>
                <ProfileField label="Date of birth" id="career-profile-dob" error={profileErrors.dateOfBirth}><Input id="career-profile-dob" type="date" value={profileForm.dateOfBirth} onChange={(event) => updateForm("dateOfBirth", event.target.value)} /></ProfileField>
                <ProfileField label="Gender (optional)" id="career-profile-gender" error={profileErrors.gender}><select id="career-profile-gender" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profileForm.gender} onChange={(event) => updateForm("gender", event.target.value)}><option value="">Select gender</option>{genderOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select></ProfileField>
                <ProfileField label="College / university" id="career-profile-college" error={profileErrors.collegeName}><CollegeDirectoryPicker id="career-profile-college" value={profileForm.collegeName} selectedCollegeId={selectedCollegeId} requesterId={user.id} onChange={(name, collegeId) => { updateForm("collegeName", name); setSelectedCollegeId(collegeId); }} /></ProfileField>
                <ProfileField label="Degree" id="career-profile-degree" error={profileErrors.degree}><Input id="career-profile-degree" list="career-degree-suggestions" placeholder="B.Sc, BCA, B.Tech…" value={profileForm.degree} onChange={(event) => updateForm("degree", event.target.value)} /><datalist id="career-degree-suggestions">{degreeSuggestions.map((degree) => <option key={degree} value={degree} />)}</datalist></ProfileField>
                <ProfileField label="Department" id="career-profile-department" error={profileErrors.department}><Input id="career-profile-department" list="career-department-suggestions" value={profileForm.department} onChange={(event) => updateForm("department", event.target.value)} /><datalist id="career-department-suggestions">{departmentOptionsForDegree(profileForm.degree).map((department) => <option key={department} value={department} />)}</datalist></ProfileField>
                <ProfileField label="Graduation year" id="career-profile-graduation" error={profileErrors.graduationYear}><Input id="career-profile-graduation" type="number" min="1970" max="2200" inputMode="numeric" value={profileForm.graduationYear} onChange={(event) => updateForm("graduationYear", event.target.value)} /></ProfileField>
                <ProfileField label="Current semester" id="career-profile-semester" error={profileErrors.currentSemester}><select id="career-profile-semester" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={profileForm.currentSemester} onChange={(event) => updateForm("currentSemester", event.target.value)}><option value="">Select a semester</option>{semesterOptions.map((semester) => <option key={semester} value={semester}>{semester}</option>)}</select></ProfileField>
                <ProfileField label="CGPA" id="career-profile-gpa" error={profileErrors.gpaValue}><Input id="career-profile-gpa" type="number" min="0" max="10" step="0.01" value={profileForm.gpaValue} onChange={(event) => updateForm("gpaValue", event.target.value)} /><p className="text-xs text-muted-foreground">Enter your CGPA on a 10-point scale.</p></ProfileField>
              </CardContent></Card>

              <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><BriefcaseBusiness className="size-5 text-primary" />Career preferences</CardTitle><CardDescription>Location is optional; job search will remain available if you leave it blank.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
                  <ProfileField label="Current location" id="career-profile-location" error={profileErrors.currentLocation}><Input id="career-profile-location" value={profileForm.currentLocation} onChange={(event) => updateForm("currentLocation", event.target.value)} placeholder="Type your city, district, or state" /><p className="text-xs text-muted-foreground">Enter this manually; the app does not request or detect your device location.</p></ProfileField>
                <div className="space-y-2">
                  <Label htmlFor="career-profile-preferred-locations">Preferred job locations</Label>
                  <div className="flex gap-2"><Input id="career-profile-preferred-locations" value={preferredLocationInput} onChange={(event) => setPreferredLocationInput(event.target.value)} placeholder="Type any city, district, or state" onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); savePreferredLocation(); } }} /><Button type="button" variant="outline" onClick={savePreferredLocation}>{editingPreferredLocation ? "Update" : "Add"}</Button>{editingPreferredLocation && <Button type="button" variant="ghost" onClick={() => { setEditingPreferredLocation(null); setPreferredLocationInput(""); }}>Cancel</Button>}</div>
                  <p className="text-xs text-muted-foreground">Type locations manually. Add, edit, or remove any city, district, or state; changes save with your profile.</p>
                  {!!preferredLocations.length && <div className="flex flex-wrap gap-2" aria-label="Selected preferred locations">
                    {preferredLocations.map((location) => <span key={location.toLocaleLowerCase()} className="inline-flex items-center gap-1 rounded-full border bg-primary/5 px-3 py-1 text-xs"><span>{location}</span><button type="button" aria-label={`Edit ${location}`} onClick={() => editPreferredLocation(location)} className="ml-1 rounded-md px-1 underline">Edit</button><button type="button" aria-label={`Delete ${location}`} onClick={() => deletePreferredLocation(location)} className="rounded-full px-1 font-semibold hover:bg-accent">×</button></span>)}
                  </div>}
                  {profileErrors.preferredLocations && <p className="text-sm text-destructive">{profileErrors.preferredLocations}</p>}
                </div>
                <ProfileField label="Career interests (comma-separated)" id="career-profile-interests" error={profileErrors.careerInterests}><Input id="career-profile-interests" placeholder="Software development, Data analytics" value={profileForm.careerInterests} onChange={(event) => updateForm("careerInterests", event.target.value)} /></ProfileField>
                <div className="flex items-center gap-3 rounded-lg border p-3"><input id="career-location-recommendations" type="checkbox" checked={profileForm.locationRecommendationsEnabled} onChange={(event) => updateForm("locationRecommendationsEnabled", event.target.checked)} className="size-4 accent-primary" /><Label htmlFor="career-location-recommendations" className="cursor-pointer leading-5">Use my manually saved locations when filtering recommendations</Label></div>
                <div className="space-y-3 rounded-xl border bg-muted/15 p-4 sm:col-span-2">
                  <div><h3 className="font-semibold">Recruiter visibility (optional)</h3><p className="mt-1 text-sm text-muted-foreground">Both choices are off by default. You can turn them off at any time; private application notes are never shared.</p></div>
                  <label className="flex items-start gap-3 text-sm"><input id="career-recruiter-discovery" type="checkbox" checked={recruiterDiscoverable} onChange={(event) => { setRecruiterDiscoverable(event.target.checked); if (!event.target.checked) setRecruiterResumeDiscoverable(false); }} className="mt-0.5 size-4 accent-primary" /><span><span className="font-medium">Let approved recruiters find my profile</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Shares your name, email, education, location, career objective, interests, and listed skills with approved recruiters while enabled.</span></span></label>
                  <label className={`flex items-start gap-3 text-sm ${recruiterDiscoverable ? "" : "opacity-60"}`}><input id="career-recruiter-resume" type="checkbox" checked={recruiterResumeDiscoverable} disabled={!recruiterDiscoverable} onChange={(event) => setRecruiterResumeDiscoverable(event.target.checked)} className="mt-0.5 size-4 accent-primary" /><span><span className="font-medium">Also share my newest saved resume with recruiters</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Resume sharing is separate. When off, recruiters cannot open your saved resumes through profile search.</span></span></label>
                </div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="career-profile-objective">Career objective</Label><Textarea id="career-profile-objective" rows={3} value={profileForm.careerObjective} onChange={(event) => updateForm("careerObjective", event.target.value)} placeholder="What kind of work are you aiming for?" />{profileErrors.careerObjective && <p className="text-sm text-destructive">{profileErrors.careerObjective}</p>}</div>
                <ProfileField label="LinkedIn profile" id="career-profile-linkedin" error={profileErrors.linkedinUrl}><Input id="career-profile-linkedin" type="url" placeholder="https://…" value={profileForm.linkedinUrl} onChange={(event) => updateForm("linkedinUrl", event.target.value)} /></ProfileField>
                <div className="flex items-end"><Button type="submit" disabled={saveProfileMutation.isPending} className="w-full sm:w-auto">{saveProfileMutation.isPending ? "Saving profile…" : <><Save className="mr-2 size-4" />Save profile</>}</Button></div>
              </CardContent></Card>
            </form>

            <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><GraduationCap className="size-5 text-primary" />My skills</CardTitle><CardDescription>Add as many skills as you need. Every star rating is a student self-assessment, not a verified test score.</CardDescription></CardHeader><CardContent className="space-y-5">
              <form onSubmit={(event) => { event.preventDefault(); setSkillError(""); const parsed = studentSkillSchema.safeParse({ skillName, category: skillCategory, selfAssessedPercentage: starRatingToPercentage(skillRating), yearsExperience: skillExperience }); if (!parsed.success) { setSkillError(parsed.error.issues[0]?.message ?? "Check the skill details."); return; } addSkillMutation.mutate({ skillName: parsed.data.skillName, category: parsed.data.category, selfRating: skillRating, yearsExperience: parsed.data.yearsExperience }); }} className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-2 lg:col-span-2"><Label htmlFor="new-career-skill">Skill name</Label><Input id="new-career-skill" value={skillName} onChange={(event) => setSkillName(event.target.value)} placeholder="e.g. Python" maxLength={100} /></div>
                <div className="space-y-2"><Label htmlFor="new-career-skill-category">Category</Label><select id="new-career-skill-category" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={skillCategory} onChange={(event) => setSkillCategory(event.target.value as SkillCategory)}><option value="technical">Technical</option><option value="non_technical">Non-technical</option><option value="domain">Domain</option></select></div>
                <div className="space-y-2"><Label htmlFor="new-career-skill-experience">Years’ experience</Label><Input id="new-career-skill-experience" type="number" min="0" max="80" step="0.1" value={skillExperience} onChange={(event) => setSkillExperience(event.target.value)} placeholder="Optional" /></div>
                <div className="space-y-2"><Label>Self-rating</Label><StarRatingInput label="New skill self-rating" value={skillRating} onChange={setSkillRating} /></div>
                <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-5">{skillError && <p role="alert" className="text-sm text-destructive">{skillError}</p>}<Button type="submit" disabled={addSkillMutation.isPending} className="ml-auto"><Plus className="mr-2 size-4" />{addSkillMutation.isPending ? "Adding…" : "Add skill"}</Button></div>
              </form>
              {skillsQuery.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-muted/40" /> : !skills.length ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No skills yet. Add the skills you use or want to develop.</p> : <div className="space-y-3">{skills.map((skill) => { const rating = skillRatingDrafts[skill.id] ?? skill.self_rating ?? percentageToStarRating(skill.self_assessed_percentage); return <div key={skill.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{skill.skill_name}</h3><p className="mt-1 text-xs capitalize text-muted-foreground">{skill.category.replace("_", " ")} · Self-assessed</p></div><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${skill.skill_name}`} disabled={deleteSkillMutation.isPending} onClick={() => { if (window.confirm(`Remove ${skill.skill_name} from your profile?`)) deleteSkillMutation.mutate(skill); }}><Trash2 className="size-4" /></Button></div><div className="mt-3 flex flex-wrap items-end justify-between gap-3"><div><Label>Self-rating</Label><StarRatingInput label={`Self-rating for ${skill.skill_name}`} value={rating} onChange={(value) => setSkillRatingDrafts((current) => ({ ...current, [skill.id]: value }))} /></div><Button type="button" size="sm" variant="outline" disabled={updateSkillMutation.isPending || rating === skill.self_rating} onClick={() => updateSkillMutation.mutate({ skill, rating })}>Save</Button></div></div>; })}</div>}
            </CardContent></Card>

            <SkillProgressChart history={(historyQuery.data ?? []) as SkillHistory[]} skills={skills as StudentSkill[]} />
            <p className="text-xs text-muted-foreground">Your profile and skill ratings stay private unless you enable recruiter discovery. Resume sharing is a separate optional choice; private application notes are not shared.</p>
          </>
        )}
      </main>
    </div>
  );
}