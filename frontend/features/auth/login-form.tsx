"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
import { loginAccount } from "@/lib/api/client";
import { ApiClientError } from "@/lib/api/types";

interface LoginErrors {
  email?: string;
  password?: string;
  form?: string;
}

export function LoginForm() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: LoginErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }
    if (!password) {
      nextErrors.password = "Kata sandi wajib diisi.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.email) {
        emailRef.current?.focus();
      } else if (nextErrors.password) {
        passwordRef.current?.focus();
      }
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const result = await loginAccount({
        email: trimmedEmail,
        password,
        remember,
      });

      const firstWorkspace = result.workspaces[0];
      if (firstWorkspace) {
        router.push(`/app/${firstWorkspace.id}/overview`);
      } else {
        router.push("/app");
      }
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const fieldErrors: LoginErrors = {
          email: error.fields?.email?.[0],
          password: error.fields?.password?.[0],
        };
        if (!fieldErrors.email && !fieldErrors.password) {
          fieldErrors.form = error.message;
        }
        setErrors(fieldErrors);
        if (fieldErrors.email) {
          emailRef.current?.focus();
        } else if (fieldErrors.password) {
          passwordRef.current?.focus();
        }
      } else {
        setErrors({ form: "Gagal masuk. Silakan coba lagi." });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {errors.form ? (
        <AlertBanner tone="danger" message={errors.form} />
      ) : null}

      <InputField
        ref={emailRef}
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        placeholder="nama@domain.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
        required
      />

      <InputField
        ref={passwordRef}
        label="Kata sandi"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="Masukkan kata sandi"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        allowPasswordToggle
        required
      />

      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="h-4 w-4 rounded border-border accent-app-accent"
        />
        <span>Tetap masuk di perangkat ini</span>
      </label>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={submitting}
        className="w-full"
      >
        {submitting ? "Sedang masuk..." : "Masuk ke workspace"}
      </Button>
    </form>
  );
}
