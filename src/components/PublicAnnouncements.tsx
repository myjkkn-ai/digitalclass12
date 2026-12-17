import { useQuery } from "@tanstack/react-query";
import { Megaphone } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

export function PublicAnnouncements() {
  const { data = [] } = useQuery({
    queryKey: ["student-announcements"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("announcements")
        .select("id,title,body,starts_at,created_at")
        .eq("is_published", true)
        .order("starts_at", { ascending: false, nullsFirst: true })
        .limit(5);
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });

  if (data.length === 0) return null;
  return (
    <section aria-label="School announcements" className="space-y-3">
      {data.map((item) => (
        <Card key={item.id} className="border-primary/15 bg-primary/[.035] shadow-none">
          <CardContent className="flex gap-3 p-4 sm:p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Megaphone className="size-4" /></span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-primary">Announcement</p><h2 className="mt-1 font-semibold">{item.title}</h2><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{item.body}</p></div>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}