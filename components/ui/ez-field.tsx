"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A labelled text input with its error below (design-system/components/Field).
 * The label is always visible. The error says what to enter, is linked with
 * aria-describedby, and the input keeps what the guest typed.
 */
type EzFieldProps = Omit<React.ComponentProps<"input">, "id"> & {
  id?: string;
  label: string;
  hint?: string;
  error?: string | null;
};

export const EzField = React.forwardRef<HTMLInputElement, EzFieldProps>(function EzField(
  { id, label, hint, error, className, ...props },
  ref,
) {
  const autoId = React.useId();
  const inputId = id ?? `f${autoId}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-err` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="mb-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-control w-full rounded-md border-[1.5px] border-control-edge bg-paper px-3.5 py-2.5 text-base text-ink",
          "placeholder:text-muted aria-invalid:border-2 aria-invalid:border-danger",
        )}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-[0.9375rem] font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
});
