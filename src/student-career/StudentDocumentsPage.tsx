import { useMemo, useState } from "react";
import { Download, Eye, FileText, Trash2, Upload } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { StudentCareerPage, StudentSignInCard, useStudentAccount } from "./StudentCareerShared";

type StudentDocument = Tables<"student_documents">;
type DocumentType = "resume" | "cv" | "certificate" | "other";
const DOCUMENT_BUCKET = "student-career-documents";
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const typeLabels: Record<DocumentType, string> = { resume: "Resume", cv: "CV", certificate: "Certificate", other: "Other Documents" };

export default function StudentDocumentsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const [documentType, setDocumentType] = useState<DocumentType>("resume");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState("");
  const [preview, setPreview] = useState<{ url: string; title: string; mimeType: string } | null>(null);

  const documentsQuery = useQuery({
    queryKey: ["student-career-documents", account?.id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_documents").select("*").eq("profile_id", account!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as StudentDocument[];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error("Sign in again to upload a document.");
      const cleanTitle = title.trim();
      if (!cleanTitle || cleanTitle.length > 160) throw new Error("Document title must contain 1–160 characters.");
      if (!file) throw new Error("Choose a PDF, JPG, JPEG, or PNG file.");
      if (!allowedMimeTypes.has(file.type)) throw new Error("Only PDF, JPG, JPEG, and PNG files are supported.");
      if (file.size < 1 || file.size > MAX_FILE_BYTES) throw new Error("Choose a file up to 15 MB.");
      const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "student-document";
      const storagePath = `${account.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from(DOCUMENT_BUCKET).upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: rowError } = await supabase.from("student_documents").insert({
        profile_id: account.id,
        document_type: documentType,
        title: cleanTitle,
        original_filename: safeName.slice(0, 255),
        storage_path: storagePath,
        mime_type: file.type,
        file_size_bytes: file.size,
      });
      if (rowError) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);
        throw rowError;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["student-career-documents", account?.id] });
      setTitle(""); setFile(null); setFormError("");
      const input = document.getElementById("student-document-file") as HTMLInputElement | null;
      if (input) input.value = "";
      toast.success("Document uploaded privately.");
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "The document could not be uploaded."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (row: StudentDocument) => {
      if (!account) throw new Error("Sign in again to manage documents.");
      const { error: fileError } = await supabase.storage.from(DOCUMENT_BUCKET).remove([row.storage_path]);
      if (fileError) throw fileError;
      const { error } = await supabase.from("student_documents").delete().eq("id", row.id).eq("profile_id", account.id);
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-career-documents", account?.id] }); toast.success("Document deleted."); },
    onError: () => toast.error("The document could not be deleted. Please try again."),
  });

  const prepareFileUrl = async (row: StudentDocument, download: boolean) => {
    const options = download ? { download: row.original_filename } : undefined;
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(row.storage_path, 60, options);
    if (error || !data?.signedUrl) { toast.error("This private document could not be opened."); return; }
    if (download) window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    else setPreview({ url: data.signedUrl, title: row.title, mimeType: row.mime_type });
  };

  const typeCaption = useMemo(() => typeLabels[documentType], [documentType]);

  return <StudentCareerPage title="My Documents" description="Upload and privately manage your resume, CV, certificates, and other career documents." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to manage your documents" description="Your uploaded files are private to your signed-in account." /> : <>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5 text-primary" />Upload a document</CardTitle><CardDescription>PDF, JPG, JPEG, or PNG · up to 15 MB each · title 1–160 characters. Files are stored privately in your account.</CardDescription></CardHeader><CardContent>
        <form onSubmit={(event) => { event.preventDefault(); setFormError(""); uploadMutation.mutate(); }} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2"><Label htmlFor="student-document-type">Document type</Label><select id="student-document-type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentType)}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="student-document-title">Document title</Label><Input id="student-document-title" required minLength={1} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={`e.g. ${typeCaption} — 2026`} /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="student-document-file">Choose file</Label><Input id="student-document-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></div>
          {formError && <p role="alert" className="text-sm text-destructive sm:col-span-4">{formError}</p>}
          <div className="flex justify-end sm:col-span-2 lg:col-span-4"><Button type="submit" disabled={uploadMutation.isPending}>{uploadMutation.isPending ? "Uploading…" : <><Upload className="mr-2 size-4" />Upload privately</>}</Button></div>
        </form>
      </CardContent></Card>
      <section aria-labelledby="student-documents-list" className="space-y-3"><div><h2 id="student-documents-list" className="text-xl font-semibold">Your documents</h2><p className="text-sm text-muted-foreground">{documentsQuery.data?.length ?? 0} saved {documentsQuery.data?.length === 1 ? "document" : "documents"}</p></div>
        {documentsQuery.isLoading ? <div className="h-28 animate-pulse rounded-xl border bg-muted/40" /> : documentsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your documents could not be loaded. Refresh and try again.</p> : !documentsQuery.data?.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground">No documents uploaded yet. Choose a type above to add your first file.</CardContent></Card> : <div className="grid gap-3 sm:grid-cols-2">{documentsQuery.data.map((row) => <Card key={row.id} className="border-border/70 shadow-none"><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0"><p className="break-words font-medium">{row.title}</p><p className="mt-1 text-sm text-muted-foreground">{typeLabels[row.document_type as DocumentType] ?? row.document_type} · {row.original_filename}</p><p className="mt-1 text-xs text-muted-foreground">{(row.file_size_bytes / (1024 * 1024)).toFixed(2)} MB · {new Date(row.created_at).toLocaleDateString()}</p></div><div className="flex gap-1"><Button type="button" size="sm" variant="outline" onClick={() => void prepareFileUrl(row, false)}><Eye className="mr-2 size-4" />View</Button><Button type="button" size="icon" variant="ghost" aria-label={`Download ${row.title}`} onClick={() => void prepareFileUrl(row, true)}><Download className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Delete ${row.title}`} disabled={deleteMutation.isPending} onClick={() => { if (window.confirm(`Delete “${row.title}”?`)) deleteMutation.mutate(row); }}><Trash2 className="size-4" /></Button></div></CardContent></Card>)}</div>}
      </section>
      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{preview?.title}</DialogTitle><DialogDescription>Private preview; only you can access this signed file link.</DialogDescription></DialogHeader>{preview && (preview.mimeType === "application/pdf" ? <iframe title={`PDF preview: ${preview.title}`} src={preview.url} className="h-[70vh] w-full rounded-md border" /> : <img src={preview.url} alt={`Preview of ${preview.title}`} className="mx-auto max-h-[70vh] max-w-full rounded-md object-contain" />)}</DialogContent></Dialog>
    </>}
  </StudentCareerPage>;
}