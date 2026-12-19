import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export function useAuthSignOut(_destination: string = "/") {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("You could not be signed out. Please try again.");
      return false;
    }
    queryClient.clear();
    window.location.replace("/");
    return true;
  }, [queryClient]);
}