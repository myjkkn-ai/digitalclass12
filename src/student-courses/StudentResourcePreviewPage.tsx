import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

type PreviewFile = { url: string; type: string };

export default function StudentResourcePreviewPage() {
  const [searchParams] = useSearchParams();
  const filePath = searchParams.get("filePath") ?? "";
  const [preview, setPreview] = useState<PreviewFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const load = async () => {
      setLoading(true);
      setPreview(null);
      setError("");
      if (!filePath || filePath.length > 512) throw new Error("This learning resource is not available.");

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (sessionError || !session) throw new Error("Sign in to open this learning resource.");

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/student-learning-resource`, {
        method: "POST",
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ filePath }),
        cache: "no-store",
      });
      if (response.status === 401) throw new Error("Sign in to open this learning resource.");
      if (!response.ok) throw new Error("You do not have access to this file, or it is no longer published.");

      const file = await response.blob();
      if (!file.size) throw new Error("This learning resource is empty or unavailable.");
      objectUrl = URL.createObjectURL(file);
      if (!active) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      setPreview({ url: objectUrl, type: file.type || "application/octet-stream" });
      setLoading(false);
    };

    void load().catch((loadError: unknown) => {
      if (!active) return;
      setError(loadError instanceof Error ? loadError.message : "The learning resource could not be opened.");
      setLoading(false);
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filePath]);

  const isImage = preview?.type.startsWith("image/");
  const isVideo = preview?.type.startsWith("video/");
  const isPdf = preview?.type === "application/pdf";

  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><FileText className="size-5" /></span>
            <div><p className="font-semibold">Digital Class 12</p><p className="text-xs text-muted-foreground">Protected learning resource</p></div>
          </div>
          <Button asChild variant="outline" size="sm"><Link to="/courses">Courses &amp; Lessons</Link></Button>
        </header>

        {loading ? <div role="status" className="grid flex-1 place-items-center text-sm text-muted-foreground">Checking access and opening the resource…</div> : error ? (
          <Card className="mx-auto mt-12 w-full max-w-lg border-border/70 shadow-none"><CardContent className="space-y-3 p-6 text-center"><h1 className="text-lg font-semibold">Resource unavailable</h1><p role="alert" className="text-sm text-muted-foreground">{error}</p><Button asChild variant="outline"><Link to="/courses">Return to Courses &amp; Lessons</Link></Button></CardContent></Card>
        ) : preview && isPdf ? <iframe title="Learning resource PDF" src={preview.url} className="min-h-[75vh] flex-1 rounded-xl border bg-card" />
          : preview && isImage ? <div className="grid flex-1 place-items-center rounded-xl border bg-card p-4"><img src={preview.url} alt="Learning resource" className="max-h-[calc(100vh-8rem)] max-w-full object-contain" /></div>
            : preview && isVideo ? <div className="grid flex-1 place-items-center rounded-xl border bg-card p-4"><video src={preview.url} controls className="max-h-[calc(100vh-8rem)] max-w-full" aria-label="Learning resource video" /></div>
              : preview ? <Card className="mx-auto mt-12 w-full max-w-lg border-border/70 shadow-none"><CardContent className="space-y-3 p-6 text-center"><h1 className="text-lg font-semibold">This file can’t be previewed here</h1><p className="text-sm text-muted-foreground">It was checked against your current access before opening.</p><a className="font-medium text-primary underline underline-offset-4" href={preview.url} download>Download file</a></CardContent></Card>
                : null}
      </div>
    </main>
  );
}