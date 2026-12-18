import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, FileCheck2, LogOut, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAuthSignOut } from "@/hooks/use-auth-sign-out";

type RecruiterAccount = Tables<"recruiter_accounts">;
const DOCUMENT_BUCKET = "recruiter-verification-documents";
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

function documentError(file: File | null) {
  if (!file) return "Choose a PDF, JPG, or PNG company verification document.";
  if (!(["application/pdf", "image/jpeg", "image/png"].includes(file.type))) return "Only PDF, JPG, and PNG documents are accepted.";
  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) return "The document must be smaller than 10 MB.";
  return "";
}

export default function RecruiterPendingPage() {
  const queryClient = useQueryClient();
  const signOut = useAuthSignOut("/recruiter/login");
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyDescription, setCompanyDescription] = useState("");
  const [companyLocation, setCompanyLocation] = useState("");
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (active) {
        setUserId(error ? null : data.user?.id ?? null);
        setSessionChecked(true);
      }
    });
    return () => { active = false; };
  }, []);

  const accountQuery = useQuery({
    queryKey: ["recruiter-account", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("recruiter_accounts").select("*").eq("id", userId!).maybeSingle();
      if (error) throw error;
      return data as RecruiterAccount | null;
    },
  });

  useEffect(() => {
    if (!accountQuery.data) return;
    setCompanyName(accountQuery.data.company_name);
    setPhoneNumber(accountQuery.data.phone_number);
    setCompanyWebsite(accountQuery.data.company_website ?? "");
    setCompanyDescription(accountQuery.data.company_description);
    setCompanyLocation(accountQuery.data.company_location);
  }, [accountQuery.data]);

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      if (!userId || !accountQuery.data) throw new Error("Sign in to update your company details.");
      if (companyName.trim().length < 2 || companyName.trim().length > 200) throw new Error("Company name must contain 2–200 characters.");
      if (!/^\+?[0-9][0-9 ()-]*$/.test(phoneNumber.trim()) || phoneNumber.replace(/\D/g, "").length < 7) throw new Error("Enter a valid contact number.");
      if (companyWebsite.trim() && !/^https:\/\//i.test(companyWebsite.trim())) throw new Error("Use a secure https:// website address.");
      const { data, error } = await supabase.from("recruiter_accounts").update({
        company_name: companyName.trim(),
        phone_number: phoneNumber.trim(),
        company_website: companyWebsite.trim() || null,
        company_description: companyDescription.trim(),
        company_location: companyLocation.trim(),
      }).eq("id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The company details could not be saved.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recruiter-account", userId] });
      setProfileError("");
      toast.success("Company details saved. Upload a new verification document if those details changed.");
    },
    onError: (error) => setProfileError(error instanceof Error ? error.message : "The company details could not be saved."),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!userId || !accountQuery.data) throw new Error("Sign in to upload a company document.");
      const invalid = documentError(file);
      if (invalid) throw new Error(invalid);
      if (accountQuery.data.status === "approved" || accountQuery.data.status === "suspended") throw new Error("Contact an administrator to update a verified or suspended account.");
      const safeName = file!.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-150) || "verification-document";
      const path = `${userId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, file!, { contentType: file!.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data, error: updateError } = await supabase.from("recruiter_accounts")
        .update({ verification_document_path: path })
        .eq("id", userId)
        .select("id")
        .maybeSingle();
      if (updateError || !data) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
        throw updateError ?? new Error("The document record could not be saved.");
      }
      const oldPath = accountQuery.data.verification_document_path;
      if (oldPath && oldPath !== path) await supabase.storage.from(DOCUMENT_BUCKET).remove([oldPath]);
      return path;
    },
    onSuccess: async () => {
      setFile(null);
      setFormError("");
      const input = document.getElementById("recruiter-verification-file") as HTMLInputElement | null;
      if (input) input.value = "";
      await queryClient.invalidateQueries({ queryKey: ["recruiter-account", userId] });
      toast.success("Company verification document uploaded privately.");
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "The document could not be uploaded."),
  });

  const downloadDocument = async () => {
    const path = accountQuery.data?.verification_document_path;
    if (!path) return;
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).download(path);
    if (error || !data) { toast.error("The private verification file could not be opened."); return; }
    const url = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = url;
    link.download = path.split("/").pop() || "company-verification-document";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!sessionChecked) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Checking your recruiter session…</main>;
  if (!userId) return <Navigate to="/recruiter/login" replace />;
  if (accountQuery.isLoading) return <main className="grid min-h-screen place-items-center bg-background p-6 text-sm text-muted-foreground">Loading recruiter review status…</main>;
  if (accountQuery.error) return <main className="mx-auto max-w-xl p-6"><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your recruiter registration could not be loaded. Sign in again and try once more.</p></main>;
  if (!accountQuery.data) return <Navigate to="/recruiter/access" replace />;
  if (accountQuery.data.status === "approved") return <Navigate to="/recruiter/dashboard" replace />;

  const suspended = accountQuery.data.status === "suspended";
  const rejected = accountQuery.data.status === "rejected";
  const documentNeedsRefresh = Boolean(accountQuery.data.verification_document_path && (
    !accountQuery.data.verification_document_submitted_at
    || new Date(accountQuery.data.verification_document_submitted_at).getTime() < new Date(accountQuery.data.identity_updated_at).getTime()
  ));
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3"><Link to="/" className="inline-flex items-center gap-3 font-semibold"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" /></span>DigiLearn AI <span className="font-normal text-muted-foreground">/ Recruiter</span></Link><div className="flex items-center gap-2"><ThemeModeToggle /><Button variant="outline" size="sm" onClick={() => void signOut()}><LogOut className="mr-2 size-4" />Sign out</Button></div></header>
        <Card className="border-border/70 shadow-sm">
          <CardHeader>
            <p className="text-sm font-semibold uppercase tracking-[.16em] text-primary">Company verification</p>
            <CardTitle className="text-2xl">{suspended ? "Recruiter access is paused" : rejected ? "More information is needed" : "Your recruiter account is under review"}</CardTitle>
            <CardDescription>{suspended ? "This account is currently suspended. Contact the platform administrator for next steps." : "Your recruiter access and company profile remain private until administrator approval."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-sm sm:grid-cols-2"><p><span className="font-medium">Recruiter:</span> {accountQuery.data.recruiter_name}</p><p><span className="font-medium">Company:</span> {accountQuery.data.company_name}</p><p><span className="font-medium">Work email:</span> {accountQuery.data.official_email}</p><p><span className="font-medium">Review status:</span> <span className="capitalize">{accountQuery.data.status}</span></p></div>
            {accountQuery.data.review_note && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">Administrator note: {accountQuery.data.review_note}</p>}
            {!suspended && <form onSubmit={(event) => { event.preventDefault(); setProfileError(""); saveProfileMutation.mutate(); }} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><h2 className="font-semibold">Company details</h2><p className="mt-1 text-sm text-muted-foreground">Correct any information requested by the administrator. Changes to verified details require a new document and approval.</p></div>
              <div className="space-y-2"><Label htmlFor="pending-company-name">Company name</Label><Input id="pending-company-name" maxLength={200} value={companyName} onChange={(event) => setCompanyName(event.target.value)} required /></div>
              <div className="space-y-2"><Label htmlFor="pending-company-phone">Contact number</Label><Input id="pending-company-phone" type="tel" maxLength={40} value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required /></div>
              <div className="space-y-2"><Label htmlFor="pending-company-website">Company website</Label><Input id="pending-company-website" type="url" maxLength={2048} placeholder="https://example.com" value={companyWebsite} onChange={(event) => setCompanyWebsite(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="pending-company-location">Company location</Label><Input id="pending-company-location" maxLength={200} value={companyLocation} onChange={(event) => setCompanyLocation(event.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="pending-company-description">Company details</Label><Input id="pending-company-description" maxLength={2000} value={companyDescription} onChange={(event) => setCompanyDescription(event.target.value)} /></div>
              {profileError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{profileError}</p>}
              <div className="sm:col-span-2"><Button type="submit" variant="outline" disabled={saveProfileMutation.isPending}>{saveProfileMutation.isPending ? "Saving…" : "Save company details"}</Button></div>
            </form>}
            {!suspended && <form onSubmit={(event) => { event.preventDefault(); setFormError(""); uploadMutation.mutate(); }} className="space-y-3 rounded-xl border p-4">
              <div><h2 className="font-semibold">Company verification document</h2><p className="mt-1 text-sm text-muted-foreground">Upload a company registration or other official proof as PDF, JPG, or PNG, up to 10 MB. Only you and authorized administrators can access it.</p></div>
              <div className="space-y-2"><Label htmlFor="recruiter-verification-file">Choose verification file</Label><Input id="recruiter-verification-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></div>
              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
              <div className="flex flex-wrap items-center gap-2"><Button type="submit" disabled={uploadMutation.isPending}><Upload className="mr-2 size-4" />{uploadMutation.isPending ? "Uploading privately…" : "Upload document"}</Button>{accountQuery.data.verification_document_path && <Button type="button" variant="outline" onClick={() => void downloadDocument()}><FileCheck2 className="mr-2 size-4" />Download uploaded document</Button>}</div>
              {documentNeedsRefresh ? <p className="text-xs text-amber-700 dark:text-amber-300">Company details changed after this file was uploaded. Upload a fresh document before administrator approval.</p> : accountQuery.data.verification_document_path && <p className="flex items-center gap-2 text-xs text-muted-foreground"><CheckCircle2 className="size-4 text-primary" />A private verification file is saved to this account.</p>}
            </form>}
            {!suspended && <div className="rounded-lg bg-muted/30 p-4 text-sm text-muted-foreground">After your email is confirmed and the document is uploaded, an administrator can review the company. Job posting and candidate tools unlock only after approval.</div>}
            <p className="text-xs text-muted-foreground">Need a different account? <Link to="/recruiter/login" className="underline">Return to Recruiter Login</Link></p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}