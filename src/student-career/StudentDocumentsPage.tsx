import { useEffect, useMemo, useState } from "react";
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
import { allowedDocumentAccept, studentDocumentMimeType, STUDENT_DOCUMENT_TYPES, validateStudentDocumentFile, type StudentDocumentKind } from "./student-documents";
import ProjectsCertificationsTab from "./ProjectsCertificationsTab";

type StudentDocument = Tables<"student_documents">;
type DocumentType = StudentDocumentKind;
const DOCUMENT_BUCKET = "student-career-documents";
const typeLabels: Record<DocumentType, string> = { resume: "Resume", certificate: "Certificate" };
function documentTypeLabel(value: string) {
  if (value === "cv") return "Resume";
  if (value === "other") return "Previously uploaded file";
  return typeLabels[value as DocumentType] ?? "Document";
}

export default function StudentDocumentsPage() {
  const { account, loading } = useStudentAccount();
  const queryClient = useQueryClient();
  const [documentType, setDocumentType] = useState<DocumentType>("resume");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState("");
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
    mutationFn: async () => {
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

  const typeCaption = useMemo(() => typeLabels[documentType], [documentType]);

  return <StudentCareerPage title="My Documents" description="Upload, preview, download, and privately manage only your resumes and certificates." account={account}>
    {loading ? <div className="h-36 animate-pulse rounded-xl border bg-muted/40" /> : !account ? <StudentSignInCard title="Sign in to manage your documents" description="Your uploaded files are private to your signed-in account." /> : <>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5 text-primary" />Upload a resume or certificate</CardTitle><CardDescription>Resumes: PDF, DOC, or DOCX. Certificates: PDF, JPG, or PNG. Up to 15 MB each. Files are private to your account.</CardDescription></CardHeader><CardContent>
        <form onSubmit={(event) => { event.preventDefault(); setFormError(""); uploadMutation.mutate(); }} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2"><Label htmlFor="student-document-type">Document type</Label><select id="student-document-type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentType)}>{STUDENT_DOCUMENT_TYPES.map((value) => <option key={value} value={value}>{typeLabels[value]}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="student-document-title">Document title</Label><Input id="student-document-title" required minLength={1} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={`e.g. ${typeCaption} — 2026`} /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="student-document-file">Choose file</Label><Input id="student-document-file" type="file" accept={allowedDocumentAccept(documentType)} onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></div>
          {formError && <p role="alert" className="text-sm text-destructive sm:col-span-4">{formError}</p>}
          <div className="flex justify-end sm:col-span-2 lg:col-span-4"><Button type="submit" disabled={uploadMutation.isPending}>{uploadMutation.isPending ? "Uploading…" : <><Upload className="mr-2 size-4" />Upload privately</>}</Button></div>
        </form>
      </CardContent></Card>
      <section aria-labelledby="student-documents-list" className="space-y-3"><div><h2 id="student-documents-list" className="text-xl font-semibold">Uploaded files</h2><p className="text-sm text-muted-foreground">{documentsQuery.data?.length ?? 0} saved {documentsQuery.data?.length === 1 ? "file" : "files"}</p></div>
        {documentsQuery.isLoading ? <div className="h-28 animate-pulse rounded-xl border bg-muted/40" /> : documentsQuery.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Your documents could not be loaded. Refresh and try again.</p> : !documentsQuery.data?.length ? <Card className="border-dashed shadow-none"><CardContent className="p-8 text-center text-sm text-muted-foreground">No documents uploaded yet. Choose Resume or Certificate above to add your first file.</CardContent></Card> : <div className="grid gap-3 sm:grid-cols-2">{documentsQuery.data.map((row) => <Card key={row.id} className="border-border/70 shadow-none"><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0"><p className="break-words font-medium">{row.title}</p><p className="mt-1 text-sm text-muted-foreground">{documentTypeLabel(row.document_type)} · {row.original_filename}</p><p className="mt-1 text-xs text-muted-foreground">{row.mime_type.split("/").pop()?.replace("vnd.openxmlformats-officedocument.wordprocessingml.document", "DOCX").toUpperCase()} · {(row.file_size_bytes / (1024 * 1024)).toFixed(2)} MB · {new Date(row.created_at).toLocaleDateString()}</p></div><div className="flex gap-1"><Button type="button" size="sm" variant="outline" onClick={() => void prepareFileUrl(row, false)}><Eye className="mr-2 size-4" />{row.mime_type.includes("wordprocessingml") || row.mime_type === "application/msword" ? "Open / download" : "View"}</Button><Button type="button" size="icon" variant="ghost" aria-label={`Download ${row.title}`} onClick={() => void prepareFileUrl(row, true)}><Download className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Delete ${row.title}`} disabled={deleteMutation.isPending} onClick={() => { if (window.confirm(`Delete “${row.title}”?`)) deleteMutation.mutate(row); }}><Trash2 className="size-4" /></Button></div></CardContent></Card>)}</div>}
      </section>
      <ProjectsCertificationsTab profileId={account.id} mode="certificates" />
      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{preview?.title}</DialogTitle><DialogDescription>Private preview; account access is checked whenever a file is opened.</DialogDescription></DialogHeader>{preview && (preview.mimeType === "application/pdf" ? <iframe title={`PDF preview: ${preview.title}`} src={preview.url} className="h-[70vh] w-full rounded-md border" /> : <img src={preview.url} alt={`Preview of ${preview.title}`} className="mx-auto max-h-[70vh] max-w-full rounded-md object-contain" />)}</DialogContent></Dialog>
    </>}
  </StudentCareerPage>;
}