import { describe, expect, it } from "vitest";
import { allowedDocumentAccept, documentsForType, STUDENT_DOCUMENT_TYPES, validateStudentDocumentFile } from "./student-documents";

const file = (name: string, type: string, size = 1024) => ({ name, type, size });

describe("student document upload rules", () => {
  it("accepts PDF, DOC, and DOCX resume formats", () => {
    expect(validateStudentDocumentFile(file("resume.pdf", "application/pdf"), "resume")).toBeNull();
    expect(validateStudentDocumentFile(file("resume.doc", "application/msword"), "resume")).toBeNull();
    expect(validateStudentDocumentFile(file("resume.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "resume")).toBeNull();
  });

  it("restricts certificate uploads to PDF and common image formats", () => {
    expect(validateStudentDocumentFile(file("certificate.jpg", "image/jpeg"), "certificate")).toBeNull();
    expect(validateStudentDocumentFile(file("certificate.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "certificate")).toContain("Certificates must be PDF");
  });

  it("rejects empty and oversized files", () => {
    expect(validateStudentDocumentFile(file("resume.pdf", "application/pdf", 0), "resume")).toContain("smaller than 15 MB");
    expect(validateStudentDocumentFile(file("resume.pdf", "application/pdf", 15 * 1024 * 1024 + 1), "resume")).toContain("smaller than 15 MB");
  });

  it("sets the picker formats by document type", () => {
    expect(STUDENT_DOCUMENT_TYPES).toEqual(["resume", "certificate"]);
    expect(allowedDocumentAccept("resume")).toContain(".docx");
    expect(allowedDocumentAccept("certificate")).not.toContain(".docx");
  });

  it("keeps resumes and certificate files in their own sections", () => {
    const documents = [
      { id: "resume-1", document_type: "resume" },
      { id: "certificate-1", document_type: "certificate" },
      { id: "resume-2", document_type: "resume" },
    ];

    expect(documentsForType(documents, "resume").map(({ id }) => id)).toEqual(["resume-1", "resume-2"]);
    expect(documentsForType(documents, "certificate").map(({ id }) => id)).toEqual(["certificate-1"]);
  });
});