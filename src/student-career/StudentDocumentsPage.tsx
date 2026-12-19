import { useEffect, useState } from "react";
import { Download, Eye, FileText, Replace, Trash2, Upload } from "lucide-react";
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
import { allowedDocumentAccept, documentsForType, studentDocumentMimeType, STUDENT_DOCUMENT_TYPES, validateStudentDocumentFile, type StudentDocumentKind } from "./student-documents";
import ProjectsCertificationsTab from "./ProjectsCertificationsTab";

type StudentDocument = Tables<"student_documents">;
type DocumentType = StudentDocumentKind;
const DOCUMENT_BUCKET = "student-career-documents";
const typeLabels: Record<DocumentType, string> = { resume: "Resume", certificate: "Certificate" };
type UploadInput = { documentType: DocumentType; title: string; file: File | null };
type ReplaceInput = { row: StudentDocument; file: File };

export default function StudentDocumentsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const [forms, setForms] = useState<Record<DocumentType, { title: string; file: File | null }>>({
    resume: { title: "", file: null },
    certificate: { title: "", file: null },
  });
  const [formErrors, setFormErrors] = useState<Record<DocumentType, string>>({ resume: "", certificate: "" });
  const [preview, setPreview] = useState<{ url: string; title: string; mimeType: string } | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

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
    mutationFn: async ({ documentType, title, file }: UploadInput) => {
      if (!account) throw new Error("Sign in again to upload a document.");
      const cleanTitle = title.trim();
      if (!cleanTitle || cleanTitle.length > 160) throw new Error("Document title must contain 1–160 characters.");
      const fileError = validateStudentDocumentFile(file, documentType);
      if (fileError) throw new Error(fileError);
      const mimeType = studentDocumentMimeType(file.name);
      if (!mimeType) throw new Error("This file format is not supported.");
      const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "student-document";
      const storagePath = `${account.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from(DOCUMENT_BUCKET).upload(storagePath, file, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;
      const { error: rowError } = await supabase.from("student_documents").insert({
        profile_id: account.id,
        document_type: documentType,
        title: cleanTitle,
        original_filename: safeName.slice(0, 255),
        storage_path: storagePath,
        mime_type: mimeType,
        file_size_bytes: file.size,
      });
      if (rowError) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);
        throw rowError;
      }
    },
    onSuccess: async (_result, input) => {
      await queryClient.invalidateQueries({ queryKey: ["student-career-documents", account?.id] });
      setForms((current) => ({ ...current, [input.documentType]: { title: "", file: null } }));
      setFormErrors((current) => ({ ...current, [input.documentType]: "" }));
      const fileInput = document.getElementById(`student-document-file-${input.documentType}`) as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      toast.success(`${typeLabels[input.documentType]} uploaded privately.`);
    },
    onError: (error, input) => setFormErrors((current) => ({ ...current, [input.documentType]: error instanceof Error ? error.message : "The document could not be uploaded." })),
  });

  const replaceMutation = useMutation({
    mutationFn: async ({ row, file }: ReplaceInput) => {
      if (!account) throw new Error("Sign in again to replace a document.");
      const fileError = validateStudentDocumentFile(file, row.document_type as DocumentType);
      if (fileError) throw new Error(fileError);
      const mimeType = studentDocumentMimeType(file.name);
      if (!mimeType) throw new Error("This file format is not supported.");
      const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "student-document";
      const storagePath = `${account.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from(DOCUMENT_BUCKET).upload(storagePath, file, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;

      const { data, error } = await supabase.from("student_documents").update({
        original_filename: safeName.slice(0, 255),
        storage_path: storagePath,
        mime_type: mimeType,
        file_size_bytes: file.size,
        updated_at: new Date().toISOString(),
      }).eq("id", row.id).eq("profile_id", account.id).select("id").maybeSingle();

      if (error || !data) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);
        if (error) throw error;
        throw new Error("That document could not be found in your account.");
      }

      const { error: oldFileError } = await supabase.storage.from(DOCUMENT_BUCKET).remove([row.storage_path]);
      return { oldFileCleanupFailed: !!oldFileError };
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["student-career-documents", account?.id] });
      toast.success(result.oldFileCleanupFailed ? "Document replaced. The previous private copy could not be cleaned up." : "Document replaced.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The document could not be replaced."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (row: StudentDocument) => {
      if (!account) throw new Error("Sign in again to manage documents.");
      const { data: deletedRecord, error: recordError } = await supabase.from("student_documents").delete().eq("id", row.id).eq("profile_id", account.id).select("id").maybeSingle();
      if (recordError) throw recordError;
      if (!deletedRecord) throw new Error("That file record could not be found in your account.");
      const { error: fileError } = await supabase.storage.from(DOCUMENT_BUCKET).remove([row.storage_path]);
      if (fileError) {
        const { error: restoreError } = await supabase.from("student_documents").insert(row);
        if (restoreError) throw new Error("The file could not be removed, and its record could not be restored. Please contact an administrator.");
        throw new Error("The stored file could not be removed. Its record has been restored; please try again.");
      }
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["student-career-documents", account?.id] }); toast.success("File deleted."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The document could not be deleted. Please try again."),
  });

  const prepareFileUrl = async (row: StudentDocument, download: boolean) => {
    const isWordDocument = row.mime_type === "application/msword" || row.mime_type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const shouldDownload = download || isWordDocument;
    const { data, error } = await supabase.functions.invoke("student-career-document", {
      body: { documentId: row.id, download: shouldDownload },
    });
    if (error || !(data instanceof Blob)) { toast.error("This private document could not be opened."); return; }
    const objectUrl = URL.createObjectURL(data);
    if (shouldDownload) {
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = row.original_filename;
      link.rel = "noopener";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } else {
      setPreview({ url: objectUrl, title: row.title, mimeType: row.mime_type });
    }
  };

  const renderDocumentSection = (documentType: DocumentType) => {
    const typeDocuments = documentsForType(documentsQuery.data ?? [], documentType);
    const isResume = documentType === "resume";
    const sectionTitle = typeLabels[documentType];
    const headingId = `student-${documentType}-section`;
    const form = forms[documentType];
    return <section key={documentType} aria-labelledby={headingId} className="space-y-3">
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle id={headingId} className="flex items-center gap-2"><FileText className="size-5 text-primary" />{sectionTitle}</CardTitle><CardDescription>{isResume ? "Upload and manage your resume independently. PDF, DOC, or DOCX; up to 15 MB." : "Upload and manage certificate files independently. PDF, JPG, or PNG; up to 15 MB."} Files are private to your account.</CardDescription></CardHeader><CardContent>
        <form onSubmit={(event) => { event.preventDefault(); setFormErrors((current) => ({ ...current, [documentType]: "" })); uploadMutation.mutate({ documentType, ...form }); }} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor={`student-document-title-${documentType}`}>{sectionTitle} title</Label><Input id={`student-document-title-${documentType}`} required minLength={1} maxLength={160} value={form.title} onChange={(event) => setForms((current) => ({ ...current, [documentType]: { ...current[documentType], title: event.target.value } }))} placeholder={isResume ? "e.g. Software Developer Resume" : "e.g. Data Analytics Certificate"} /></div>
          <div className="space-y-2"><Label htmlFor={`student-document-file-${documentType}`}>Choose {sectionTitle.toLowerCase()} file</Label><Input id={`student-document-file-${documentType}`} type="file" accept={allowedDocumentAccept(documentType)} onChange={(event) => setForms((current) => ({ ...current, [documentType]: { ...current[documentType], file: event.target.files?.[0] ?? null } }))} /></div>
          {formErrors[documentType] && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formErrors[documentType]}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2"><p className="text-sm text-muted-foreground">{form.file?.name ?? "No file selected"}</p><Button type="submit" disabled={uploadMutation.isPending}>{uploadMutation.isPending ? "Uploading…" : <><Upload className="mr-2 size-4" />Upload {sectionTitle.toLowerCase()}</>}</Button></div>
        </form>
      </CardContent></Card>
      <div className="space-y-3"><div><h3 className="text-base font-semibold">Your {isResume ? "resumes" : "certificates"}</h3><p className="text-sm text-muted-foreground">{typeDocuments.length} saved {typeDocuments.length === 1 ? "file" : "files"}</p></div>
        {documentsQuery.isLoading ? <div className="h-28 animate-pulse rounded-xl border bg-muted/40" /> : documentsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your {sectionTitle.toLowerCase()} files could not be loaded. Refresh and try again.</p> : !typeDocuments.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground">No {isResume ? "resumes" : "certificates"} uploaded yet. Use the separate upload button above to add one.</CardContent></Card> : <div className="grid gap-3 sm:grid-cols-2">{typeDocuments.map((row) => <Card key={row.id} className="border-border/70 shadow-none"><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0"><p className="break-words font-medium">{row.title}</p><p className="mt-1 break-all text-sm text-muted-foreground">{row.original_filename}</p><p className="mt-1 text-xs text-muted-foreground">{row.mime_type.split("/").pop()?.replace("vnd.openxmlformats-officedocument.wordprocessingml.document", "DOCX").toUpperCase()} · {(row.file_size_bytes / (1024 * 1024)).toFixed(2)} MB · {new Date(row.created_at).toLocaleDateString()}</p></div><div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" onClick={() => void prepareFileUrl(row, false)}><Eye className="mr-2 size-4" />{row.mime_type.includes("wordprocessingml") || row.mime_type === "application/msword" ? "Open / download" : "View"}</Button>
          <Button type="button" size="icon" variant="ghost" aria-label={`Download ${row.title}`} onClick={() => void prepareFileUrl(row, true)}><Download className="size-4" /></Button>
          <Input id={`replace-document-${row.id}`} className="hidden" type="file" accept={allowedDocumentAccept(documentType)} aria-label={`Choose replacement file for ${row.title}`} onChange={(event) => { const replacement = event.target.files?.[0]; if (replacement) replaceMutation.mutate({ row, file: replacement }); event.target.value = ""; }} />
          <Button type="button" size="icon" variant="ghost" aria-label={`Replace ${row.title}`} disabled={replaceMutation.isPending} onClick={() => document.getElementById(`replace-document-${row.id}`)?.click()}><Replace className="size-4" /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${row.title}`} disabled={deleteMutation.isPending} onClick={() => { if (window.confirm(`Delete “${row.title}”?`)) deleteMutation.mutate(row); }}><Trash2 className="size-4" /></Button>
        </div></CardContent></Card>)}</div>}
      </div>
      {!isResume && <ProjectsCertificationsTab profileId={account!.id} mode="certificates" />}
    </section>;
  };

  return <StudentCareerPage title="My Documents" description="Upload, preview, download, and privately manage only your resumes and certificates." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to manage your documents" description="Your uploaded files are private to your signed-in account." /> : <>
      <div className="space-y-6">{STUDENT_DOCUMENT_TYPES.map(renderDocumentSection)}</div>
      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{preview?.title}</DialogTitle><DialogDescription>Private preview; account access is checked whenever a file is opened.</DialogDescription></DialogHeader>{preview && (preview.mimeType === "application/pdf" ? <iframe title={`PDF preview: ${preview.title}`} src={preview.url} className="h-[70vh] w-full rounded-md border" /> : <img src={preview.url} alt={`Preview of ${preview.title}`} className="mx-auto max-h-[70vh] max-w-full rounded-md object-contain" />)}</DialogContent></Dialog>
    </>}
  </StudentCareerPage>;
}