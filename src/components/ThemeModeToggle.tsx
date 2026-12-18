import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAppTheme } from "@/hooks/app-theme";

export function ThemeModeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useAppTheme();
  const nextMode = theme === "dark" ? "light" : "dark";
  return <Button type="button" size="icon" variant="ghost" className={cn(className)} aria-label={`Switch to ${nextMode} mode`} title={`Switch to ${nextMode} mode`} onClick={toggleTheme}>{theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>;
}