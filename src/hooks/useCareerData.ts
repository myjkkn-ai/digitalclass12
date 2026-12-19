import { useEffect, useState } from "react";
import type { CareerPath, Course } from "@/lib/types";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const LEGACY_STORAGE_KEY = "career-guidance-data";

type GuidanceCareerPath = Omit<CareerPath, "matchScore"> & {
  id: string;
  industryTrends: string[];
  qualifications: string[];
};

type CareerGuidanceData = {
  courses: Course[];
  careerPaths: GuidanceCareerPath[];
};

function clearLegacyCareerGuidanceCache() {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Guidance remains available if browser storage is unavailable.
  }
}

export const useCareerData = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<CareerGuidanceData | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let active = true;
    let signedOut = false;
    clearLegacyCareerGuidanceCache();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        signedOut = true;
        clearLegacyCareerGuidanceCache();
        setData(null);
        setError(null);
        setIsLoading(false);
      }
    });

    const loadData = async () => {
      try {
        const { data: authData, error: authError } = await supabase.auth.getSession();
        if (authError) throw authError;
        if (!authData.session) return;

        const { data: guidance, error: guidanceError } = await supabase.functions.invoke<CareerGuidanceData>(
          "student-career-guidance",
          { body: {} },
        );
        if (guidanceError) throw guidanceError;
        if (!guidance || !Array.isArray(guidance.careerPaths) || !Array.isArray(guidance.courses)) {
          throw new Error("Career guidance data is unavailable.");
        }
        if (active && !signedOut) setData(guidance);
      } catch (error) {
        const err = error instanceof Error ? error : new Error('Unknown error occurred');
        if (active && !signedOut) {
          setError(err);
          toast.error("Error loading career guidance data");
        }
      } finally {
        if (active && !signedOut) setIsLoading(false);
      }
    };

    void loadData();
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  return { data, isLoading, error };
};