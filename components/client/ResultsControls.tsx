"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { searchQuery, type Search, type SortChoice } from "@/lib/search";

const chip =
  "min-h-target-min cursor-pointer rounded-md border-[1.5px] border-control-edge bg-paper px-4 py-2 font-semibold text-ink " +
  "hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper";

/**
 * A filter toggle. It is a one-button GET form, so a tap that lands before
 * the page's script has loaded still opens the filtered results; once the
 * script runs, the change happens without a full page load.
 */
function FilterChip({
  label,
  on,
  search,
  change,
  go,
}: {
  label: string;
  on: boolean;
  search: Search;
  change: Partial<Search>;
  go: (change: Partial<Search>) => void;
}) {
  const fields = [...new URLSearchParams(searchQuery(search, change))];
  return (
    <form
      action="/hotels"
      method="get"
      onSubmit={(e) => {
        e.preventDefault();
        go(change);
      }}
    >
      {fields.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" className={chip} aria-pressed={on}>
        {label}
      </button>
    </form>
  );
}

/** Filters (on is solid ink, never orange) and sort. Each change is a new page address. */
export function ResultsControls({ search }: { search: Search }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (change: Partial<Search>) =>
    start(() => router.push(`/hotels?${searchQuery(search, change)}`, { scroll: false }));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3" aria-busy={pending}>
      <div
        role="group"
        aria-label="Filters"
        className="flex gap-2 max-[640px]:-mx-5 max-[640px]:overflow-x-auto max-[640px]:px-5 max-[640px]:pb-1"
      >
        <FilterChip label="Free for my time" on={search.freeOnly} search={search} change={{ freeOnly: !search.freeOnly }} go={go} />
        <FilterChip label="Couples welcome" on={search.couplesOnly} search={search} change={{ couplesOnly: !search.couplesOnly }} go={go} />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="results-sort" className="font-semibold text-ink">
          Sort by
        </label>
        <select
          id="results-sort"
          value={search.sort}
          onChange={(e) => go({ sort: e.target.value as SortChoice })}
          className="min-h-target-min rounded-md border-[1.5px] border-control-edge bg-paper px-3 font-semibold text-ink"
        >
          <option value="free">Free first</option>
          <option value="price_asc">Lowest price</option>
          <option value="price_desc">Highest price</option>
          <option value="rating">Best rated</option>
        </select>
      </div>
    </div>
  );
}
