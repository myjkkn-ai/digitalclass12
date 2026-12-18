import { BookOpenCheck, MessageCircle } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function DigiLearnChatLauncher() {
  const location = useLocation();
  const navigate = useNavigate();
  const isStudentSurface = location.pathname === "/student"
    || location.pathname.startsWith("/student/")
    || location.pathname.startsWith("/courses")
    || location.pathname.startsWith("/feedback");
  const shouldHide = !isStudentSurface
    || location.pathname.startsWith("/student/register")
    || location.pathname.startsWith("/student/chat");

  if (shouldHide) return null;

  return (
    <Button
      type="button"
      aria-label="Open DigiLearn AI"
      className="fixed bottom-4 left-4 z-50 h-12 gap-2 rounded-full px-4 shadow-lg"
      onClick={() => navigate("/student/chat")}
    >
      <span className="grid size-7 place-items-center rounded-full bg-primary-foreground/15"><BookOpenCheck className="size-4" /></span>
      <span className="hidden sm:inline">DigiLearn AI</span>
      <MessageCircle className="size-4 sm:hidden" />
    </Button>
  );
}