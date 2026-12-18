import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Buttons (design v2): ink primary, ghost with a hairline border, and text. 52 px tall
// (--button-height), full pill. Never yellow: yellow is only the record button.

export type ButtonVariant = "primary" | "ghost" | "text";

const BASE = "inline-flex items-center justify-center gap-2 text-[15px] font-medium leading-none disabled:opacity-50";
const VARIANT: Record<ButtonVariant, string> = {
  primary: `${BASE} h-[52px] rounded-full border border-ink bg-ink px-[22px] text-on-ink`,
  ghost: `${BASE} h-[52px] rounded-full border border-line-strong bg-card px-[22px] text-ink`,
  text: `${BASE} min-h-11 px-2.5 text-[13px] text-ink-2 underline underline-offset-[3px]`,
};

export function buttonClass(variant: ButtonVariant = "primary", block = true): string {
  return `${VARIANT[variant]}${block && variant !== "text" ? " w-full" : ""}`;
}

type Common = { variant?: ButtonVariant; block?: boolean; children: ReactNode };

export function Button({ variant, block, className = "", ...rest }: Common & ComponentProps<"button">) {
  return <button type="button" className={`${buttonClass(variant, block)} ${className}`} {...rest} />;
}

export function ButtonLink({ variant, block, className = "", ...rest }: Common & ComponentProps<typeof Link>) {
  return <Link className={`${buttonClass(variant, block)} ${className}`} {...rest} />;
}
