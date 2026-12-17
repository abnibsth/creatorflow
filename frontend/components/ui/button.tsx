import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "lime" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-app-accent text-white border border-transparent hover:bg-sky-deep disabled:opacity-50",
  lime: "bg-lime text-ink border border-transparent hover:brightness-95 disabled:opacity-50",
  secondary:
    "bg-surface text-ink border border-border hover:bg-canvas disabled:opacity-50",
  ghost:
    "bg-transparent text-ink border border-transparent hover:bg-border/50 disabled:opacity-50",
  danger:
    "bg-danger text-white border border-transparent hover:brightness-95 disabled:opacity-50",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 sm:min-h-9 px-3 text-sm rounded-[8px]",
  md: "min-h-11 sm:min-h-10 px-4 text-sm rounded-[8px]",
  lg: "min-h-11 px-5 text-sm sm:text-base rounded-[10px]",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className = "",
): string {
  return [
    "inline-flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}
