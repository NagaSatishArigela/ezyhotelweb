import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * EzyHotels buttons (design-system/components/Button).
 * - primary: one per screen, white on action.
 * - secondary: ink outline.
 * - text: low-priority or destructive steps.
 * Unavailable buttons use aria-disabled="true" and say why in the label, so
 * keyboard users can still reach them.
 */
export const ezButton = cva(
  "inline-flex items-center justify-center gap-2 text-center no-underline cursor-pointer select-none " +
    "[&_svg]:shrink-0 aria-disabled:cursor-not-allowed " +
    "motion-safe:transition-[color,background-color,border-color,transform] motion-safe:duration-150 motion-safe:ease-ez " +
    "motion-safe:active:scale-[0.98] aria-disabled:active:scale-100",
  {
    variants: {
      variant: {
        primary:
          "min-h-control px-6 py-3 rounded-md bg-action text-paper font-bold hover:bg-action-hover active:bg-action-pressed " +
          "aria-disabled:bg-sunk aria-disabled:text-muted aria-disabled:border-[1.5px] aria-disabled:border-dashed aria-disabled:border-control-edge",
        secondary:
          "min-h-target-min px-[18px] py-2 rounded-md border-[1.5px] border-ink bg-paper text-ink font-semibold hover:bg-tint " +
          "aria-disabled:bg-sunk aria-disabled:text-muted aria-disabled:border-dashed aria-disabled:border-control-edge",
        text:
          "min-h-target-min p-0 bg-transparent text-ink font-semibold underline underline-offset-4 decoration-1 hover:decoration-2 " +
          "aria-disabled:text-muted aria-disabled:no-underline",
      },
      block: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "primary", block: false },
  },
);

export type EzButtonVariant = NonNullable<VariantProps<typeof ezButton>["variant"]>;

type EzButtonProps = React.ComponentProps<"button"> & VariantProps<typeof ezButton>;

export function EzButton({ className, variant, block, type = "button", ...props }: EzButtonProps) {
  return <button type={type} className={cn(ezButton({ variant, block }), className)} {...props} />;
}
