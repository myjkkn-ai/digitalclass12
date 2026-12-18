import { useEffect, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { FEEDBACK_ATTACHMENT_BUCKET } from "@/student-feedback/attachments";

export function FeedbackAttachmentPreview({ path, mimeType, label = "Feedback attachment" }: { path: string; mimeType: string; label?: string }) {
  const [objectUrl, setObjectUrl] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = "";
    setObjectUrl("");
    setError(false);
    void supabase.storage.from(FEEDBACK_ATTACHMENT_BUCKET).download(path).then(({ data, error: downloadError }) => {
      if (downloadError || !data) {
        if (active) setError(true);
        return;
      }
      createdUrl = URL.createObjectURL(data);
      if (active) setObjectUrl(createdUrl);
      else URL.revokeObjectURL(createdUrl);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [path]);

  if (error) return <p role="status" className="mt-3 text-xs text-muted-foreground">The private attachment could not be opened.</p>;
  if (!objectUrl) return <div role="status" className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-3.5 animate-spin" />Loading private image…</div>;

  return <div className="mt-4 space-y-2 rounded-lg border bg-muted/20 p-3"><img src={objectUrl} alt={label} className="max-h-72 max-w-full rounded-md object-contain" /><Button asChild size="sm" variant="outline"><a href={objectUrl} download={`feedback-attachment.${mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg"}`}><Download className="mr-2 size-4" />Download image</a></Button></div>;
}