"use client";

import { useMemo, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { CITIES } from "@/lib/site";
import {
  dayOptions,
  searchPlace,
  stayChoices,
  stayLabel,
  timeOptions,
  type Search,
  type StayMode,
} from "@/lib/search";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const field = "relative flex min-w-0 flex-1 flex-col justify-center px-[18px] py-2 max-[999px]:px-3";
const fieldLabel = "text-[0.8125rem] font-medium text-muted";
// 44 px tall for the tap (the design's smallest target), with 7 px taken back
// above and below so the box looks as drawn.
const control =
  "-ml-1 -my-[7px] min-h-[44px] w-full cursor-pointer truncate rounded-[4px] border-0 bg-transparent pl-1 font-semibold text-ink";

/**
 * Where, day, arrival and stay, as a plain GET form to /hotels so it works
 * before the page's script loads and Back returns to the same search.
 * `now` comes from the server so both renders list the same times.
 */
export function SearchPanel({
  search,
  nowIso,
  action = "/hotels",
  className,
  headingId,
}: {
  search: Search;
  nowIso: string;
  action?: string;
  className?: string;
  headingId?: string;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [mode, setMode] = useState<StayMode>(search.mode);
  const [date, setDate] = useState(search.date);
  const [time, setTime] = useState(search.time);
  const [hours, setHours] = useState(search.hours);

  const days = useMemo(() => dayOptions(now), [now]);
  const times = useMemo(() => timeOptions(date, now), [date, now]);
  const stays = stayChoices(mode);
  const timeValue = times.some((t) => t.value === time) ? time : (times[0]?.value ?? "12:00");
  const hoursValue = stays.includes(hours) ? hours : mode === "day" ? 24 : 3;

  const pickMode = (next: StayMode) => {
    setMode(next);
    setHours(next === "day" ? 24 : 3);
  };

  return (
    <form
      method="get"
      action={action}
      role="search"
      aria-labelledby={headingId}
      className={cn("rounded-lg bg-paper px-3.5 pt-2.5 pb-3.5 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.34)]", className)}
    >
      <div role="group" aria-label="How long" className="flex gap-1 border-b border-line">
        {(
          [
            ["hour", "By the hour"],
            ["day", "Full day"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => pickMode(value)}
            className="min-h-12 cursor-pointer border-b-[3px] border-transparent bg-transparent px-[18px] font-semibold text-muted aria-pressed:border-ink aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "day" && <input type="hidden" name="mode" value="day" />}

      <div className="flex items-stretch pt-2 max-[999px]:flex-wrap max-[999px]:gap-y-1">
        <div className={cn(field, "grow-[1.5] max-[999px]:basis-full max-[999px]:border-b max-[999px]:border-line")}>
          <label htmlFor="sp-where" className={fieldLabel}>
            Where
          </label>
          <input
            id="sp-where"
            name="where"
            list="sp-cities"
            defaultValue={searchPlace(search)}
            autoComplete="off"
            placeholder="City, area or hotel"
            className={cn(control, "cursor-text")}
          />
          <datalist id="sp-cities">
            {CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div className={cn(field, "border-l border-line max-[999px]:basis-1/3 max-[999px]:border-l-0 max-[640px]:basis-1/2")}>
          <label htmlFor="sp-day" className={fieldLabel}>
            Day
          </label>
          <select id="sp-day" name="day" value={date} onChange={(e) => setDate(e.target.value)} className={control}>
            {days.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className={cn(field, "border-l border-line max-[999px]:basis-1/3 max-[640px]:basis-1/2")}>
          <label htmlFor="sp-at" className={fieldLabel}>
            Arrive
          </label>
          <select id="sp-at" name="at" value={timeValue} onChange={(e) => setTime(e.target.value)} className={control}>
            {times.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className={cn(field, "border-l border-line max-[999px]:basis-1/3 max-[640px]:basis-full max-[640px]:border-l-0")}>
          <label htmlFor="sp-hours" className={fieldLabel}>
            Stay
          </label>
          <select
            id="sp-hours"
            name="hours"
            value={hoursValue}
            onChange={(e) => setHours(Number(e.target.value))}
            className={control}
          >
            {stays.map((h) => (
              <option key={h} value={h}>
                {stayLabel(h)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className={cn(
            ezButton({ variant: "primary" }),
            "min-h-14 whitespace-nowrap max-[999px]:mt-2 max-[999px]:basis-full",
          )}
        >
          <SearchIcon aria-hidden="true" className="size-5" />
          Find rooms
        </button>
      </div>
    </form>
  );
}
