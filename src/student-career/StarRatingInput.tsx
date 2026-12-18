import { Star } from "lucide-react";

export function StarRatingInput({ label, value, onChange, disabled = false }: { label: string; value: number; onChange: (value: number) => void; disabled?: boolean }) {
  return <div className="space-y-1.5">
    <div role="group" aria-label={label} className="flex min-h-10 items-center gap-1">
      {[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" aria-label={`${rating} ${rating === 1 ? "star" : "stars"}`} aria-pressed={value === rating} disabled={disabled} onClick={() => onChange(rating)} className="grid size-9 place-items-center rounded-md text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">
        <Star className={`size-6 ${rating <= value ? "fill-current" : "fill-transparent"}`} />
      </button>)}
      <span aria-live="polite" className="ml-2 min-w-9 text-sm font-medium tabular-nums">{value}/5</span>
    </div>
    <p className="text-xs text-muted-foreground">Self-assessed · not a verified score</p>
  </div>;
}