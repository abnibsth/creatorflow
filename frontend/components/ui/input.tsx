"use client";

import { forwardRef, useId, useState, type InputHTMLAttributes } from "react";

export interface InputFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  allowPasswordToggle?: boolean;
}

export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(
  function InputField(
    {
      label,
      hint,
      error,
      id,
      type = "text",
      allowPasswordToggle = false,
      className = "",
      ...props
    },
    ref,
  ) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;
    const [showPassword, setShowPassword] = useState(false);

    const isPasswordToggleable = allowPasswordToggle && type === "password";
    const resolvedType = isPasswordToggleable && showPassword ? "text" : type;

    const describedBy = [
      error ? errorId : null,
      hint ? hintId : null,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-ink"
        >
          {label}
        </label>

        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy || undefined}
            className={[
              "block w-full min-h-11 sm:min-h-10 rounded-[8px] border bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors disabled:bg-canvas disabled:text-muted",
              isPasswordToggleable ? "pr-20" : "",
              error
                ? "border-danger focus:border-danger"
                : "border-border focus:border-app-accent",
              className,
            ]
              .filter(Boolean)
              .join(" ")}
            {...props}
          />

          {isPasswordToggleable ? (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-1 right-1.5 inline-flex items-center rounded-[6px] px-2.5 text-xs font-medium text-muted hover:bg-canvas hover:text-ink"
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            >
              {showPassword ? "Sembunyi" : "Lihat"}
            </button>
          ) : null}
        </div>

        {hint && !error ? (
          <p id={hintId} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
