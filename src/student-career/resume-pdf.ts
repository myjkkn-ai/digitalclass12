import { jsPDF } from "jspdf";
import type { ResumeContent } from "./development";

export type ResumePdfInput = {
  title: string;
  targetRole: string;
  templateKey: "classic" | "modern" | "compact";
  content: ResumeContent;
};

export function createResumePdf(resume: ResumePdfInput) {
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 46;
  const lineHeight = resume.templateKey === "compact" ? 14 : 17;
  const headingColor: [number, number, number] = resume.templateKey === "modern" ? [29, 96, 132] : [27, 53, 79];
  let y = margin;

  const writeLines = (text: string, style: "normal" | "bold" = "normal", size = 10) => {
    if (!text.trim()) return;
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(style === "bold" ? 35 : 65, style === "bold" ? 48 : 75, style === "bold" ? 62 : 90);
    const lines = pdf.splitTextToSize(text, pageWidth - margin * 2) as string[];
    for (const line of lines) {
      if (y + lineHeight > pageHeight - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y);
      y += lineHeight;
    }
  };

  const section = (title: string, lines: string[]) => {
    const meaningful = lines.map((line) => line.trim()).filter(Boolean);
    if (!meaningful.length) return;
    y += 8;
    if (y + 2 * lineHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
    pdf.setDrawColor(...headingColor);
    pdf.setTextColor(...headingColor);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(title.toLocaleUpperCase(), margin, y);
    y += 5;
    pdf.setLineWidth(0.6);
    pdf.line(margin, y, pageWidth - margin, y);
    y += lineHeight;
    meaningful.forEach((line) => writeLines(line));
  };

  pdf.setProperties({ title: resume.title || `${resume.content.fullName || "Student"} Resume`, subject: resume.targetRole || "Student resume" });
  pdf.setTextColor(...headingColor);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(24);
  const name = resume.content.fullName || "Student Resume";
  const nameLines = pdf.splitTextToSize(name, pageWidth - margin * 2) as string[];
  nameLines.forEach((line) => { pdf.text(line, margin, y); y += 28; });
  if (resume.targetRole.trim()) writeLines(resume.targetRole, "bold", 11);
  const contact = [resume.content.email, resume.content.phone, resume.content.location].filter(Boolean).join("  |  ");
  if (contact) writeLines(contact, "normal", 9);
  const links = [resume.content.linkedinUrl && `LinkedIn: ${resume.content.linkedinUrl}`, resume.content.githubUrl && `GitHub: ${resume.content.githubUrl}`, resume.content.portfolioUrl && `Portfolio: ${resume.content.portfolioUrl}`, resume.content.profilePhotoUrl && `Photo: ${resume.content.profilePhotoUrl}`].filter(Boolean).join("  |  ");
  if (links) writeLines(links, "normal", 8);
  y += 3;
  pdf.setDrawColor(...headingColor);
  pdf.setLineWidth(1);
  pdf.line(margin, y, pageWidth - margin, y);
  y += lineHeight;

  section("Professional Summary", [resume.content.summary]);
  section("Skills", [resume.content.skills.join("  ·  ")]);
  section("Experience and Internships", [resume.content.experience]);
  section("Education", resume.content.education);
  section("Projects", resume.content.projects.map((project) => [project.title, project.role, project.description, project.technologies.length ? `Technologies: ${project.technologies.join(", ")}` : "", project.repositoryUrl && `Repository: ${project.repositoryUrl}`, project.demoUrl && `Demo: ${project.demoUrl}`].filter(Boolean).join(" — ")));
  section("Certifications", resume.content.certifications.map((certification) => [certification.title, certification.issuer, certification.issuedOn, certification.credentialUrl].filter(Boolean).join(" — ")));
  section("Achievements", resume.content.achievements);
  section("Workshops", resume.content.workshops);
  section("Languages", resume.content.languagesKnown);
  section("Additional Activities", resume.content.extraActivities);
  return pdf;
}

export function downloadResumePdf(resume: ResumePdfInput) {
  const filename = (resume.content.fullName || "student-resume").normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  createResumePdf(resume).save(`${filename || "student-resume"}.pdf`);
}