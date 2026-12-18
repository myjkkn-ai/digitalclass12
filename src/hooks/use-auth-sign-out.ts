import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export function useAuthSignOut(destination: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("You could not be signed out. Please try again.");
      return false;
    }
    queryClient.clear();
    navigate(destination, { replace: true });
    return true;
  }, [destination, navigate, queryClient]);
}