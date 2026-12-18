import { useEffect, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export type StudentLocation = {
  provider: "mappls";
  placeId: string;
  name: string;
  city: string;
  district: string;
  state: string;
  country: "India";
  pincode: string | null;
  placeType: string;
  label: string;
};

export function MapplsLocationAutocomplete({
  id,
  label,
  inputValue,
  onInputValueChange,
  onSelect,
  selected,
  searchEnabled = true,
  error,
  placeholder = "Search a city, town, or locality",
}: {
  id: string;
  label: string;
  inputValue: string;
  onInputValueChange: (value: string) => void;
  onSelect: (location: StudentLocation) => void;
  selected: StudentLocation | null;
  searchEnabled?: boolean;
  error?: string;
  placeholder?: string;
}) {
  const [settledQuery, setSettledQuery] = useState("");
  const query = inputValue.trim();

  useEffect(() => {
    if (!searchEnabled || selected || query.length < 2) {
      setSettledQuery("");
      return;
    }
    const timer = window.setTimeout(() => setSettledQuery(query), 300);
    return () => window.clearTimeout(timer);
  }, [query, searchEnabled, selected]);

  const suggestionsQuery = useQuery({
    queryKey: ["mappls-location-suggestions", settledQuery],
    enabled: settledQuery.length >= 2,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error: functionError } = await supabase.functions.invoke("mappls-location-search", { body: { query: settledQuery } });
      if (functionError) {
        let message = "Location suggestions are unavailable. Please try again.";
        if (functionError instanceof FunctionsHttpError) {
          const response = await functionError.context.json().catch(() => null) as { error?: unknown } | null;
          if (typeof response?.error === "string") message = response.error;
        }
        throw new Error(message);
      }
      return (Array.isArray(data?.suggestions) ? data.suggestions : []) as StudentLocation[];
    },
  });

  const listId = `${id}-location-suggestions`;
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={suggestionsQuery.isFetching && settledQuery.length >= 2 || !!suggestionsQuery.data?.length}
      aria-controls={listId}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
      autoComplete="off"
      value={inputValue}
      onChange={(event) => onInputValueChange(event.target.value)}
      placeholder={placeholder}
    />
    {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
    {!selected && query.length > 0 && query.length < 2 && <p className="text-xs text-muted-foreground">Type at least 2 characters to search.</p>}
    {settledQuery.length >= 2 && <div id={listId} role="listbox" aria-label={`${label} suggestions`} className="max-h-60 overflow-y-auto rounded-lg border bg-popover shadow-sm">
      {suggestionsQuery.isFetching ? <p role="status" className="p-3 text-sm text-muted-foreground">Searching Indian locations…</p>
        : suggestionsQuery.isError ? <p role="alert" className="p-3 text-sm text-destructive">{suggestionsQuery.error instanceof Error ? suggestionsQuery.error.message : "Location search is unavailable."}</p>
        : !suggestionsQuery.data?.length ? <p role="status" className="p-3 text-sm text-muted-foreground">No matching Indian locations. Try another spelling.</p>
        : suggestionsQuery.data.map((location) => <button key={location.placeId} type="button" role="option" aria-selected={false} onClick={() => onSelect(location)} className="block w-full border-b px-3 py-2.5 text-left last:border-b-0 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
          <span className="block text-sm font-medium">{location.name}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{location.city} · {location.district} · {location.state}</span>
        </button>)}
    </div>}
    <p className="text-xs text-muted-foreground">Suggestions by Mappls; location searches are sent to Mappls.</p>
  </div>;
}