export const STUDENT_DOCUMENT_TYPES = ["resume", "certificate"] as const;
export type StudentDocumentKind = typeof STUDENT_DOCUMENT_TYPES[number];

export function documentsForType<T extends { document_type: string }>(documents: T[], type: StudentDocumentKind): T[] {
  return documents.filter((document) => document.document_type === type);
}

const resumeMimeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const imageMimeByExtension: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

export function allowedDocumentAccept(kind: StudentDocumentKind): string {
  if (kind === "resume") return ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
}

export function studentDocumentMimeType(filename: string): string | null {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return { ...resumeMimeByExtension, ...imageMimeByExtension }[extension] ?? null;
}

export function validateStudentDocumentFile(file: Pick<File, "name" | "type" | "size"> | null, kind: StudentDocumentKind): string | null {
  if (!file) return "Choose a file to upload.";
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 15 * 1024 * 1024) return "Choose a file smaller than 15 MB.";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowed = kind === "resume"
    ? resumeMimeByExtension
    : { pdf: resumeMimeByExtension.pdf, ...imageMimeByExtension };
  const expectedMime = allowed[extension];
  if (!expectedMime || (file.type && file.type !== expectedMime && file.type !== "application/octet-stream")) {
    return kind === "certificate"
      ? "Certificates must be PDF, JPG, JPEG, or PNG files."
      : "Resumes must be PDF, DOC, or DOCX files.";
  }
  return null;
}