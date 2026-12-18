export const FEEDBACK_ATTACHMENT_BUCKET = "student-feedback-attachments";
export const FEEDBACK_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const FEEDBACK_ATTACHMENT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function validateFeedbackAttachment(file: Pick<File, "type" | "size"> | null) {
  if (!file) return null;
  if (!FEEDBACK_ATTACHMENT_MIME_TYPES.includes(file.type as typeof FEEDBACK_ATTACHMENT_MIME_TYPES[number])) {
    return "Choose a JPG, PNG, or WebP image.";
  }
  if (file.size < 1) return "The selected image is empty.";
  if (file.size > FEEDBACK_ATTACHMENT_MAX_BYTES) return "Images must be 5 MB or smaller.";
  return null;
}