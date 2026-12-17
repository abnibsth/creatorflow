"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
import { registerAccount } from "@/lib/api/client";
import { ApiClientError } from "@/lib/api/types";

interface RegisterErrors {
  name?: string;
  email?: string;
  workspace_name?: string;
  password?: string;
  password_confirmation?: string;
  form?: string;
}

export function RegisterForm() {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});

  const focusFirstError = (errs: RegisterErrors) => {
    if (errs.name) {
      nameRef.current?.focus();
    } else if (errs.email) {
      emailRef.current?.focus();
    } else if (errs.workspace_name) {
      workspaceRef.current?.focus();
    } else if (errs.password) {
      passwordRef.current?.focus();
    } else if (errs.password_confirmation) {
      confirmRef.current?.focus();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: RegisterErrors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedWorkspace = workspaceName.trim();

    if (trimmedName.length < 2) {
      nextErrors.name = "Nama minimal 2 karakter.";
    } else if (trimmedName.length > 120) {
      nextErrors.name = "Nama maksimal 120 karakter.";
    }

    if (!trimmedEmail) {
      nextErrors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }

    if (trimmedWorkspace.length > 120) {
      nextErrors.workspace_name = "Nama workspace maksimal 120 karakter.";
    }

    if (password.length < 8) {
      nextErrors.password = "Kata sandi minimal 8 karakter.";
    }

    if (passwordConfirmation !== password) {
      nextErrors.password_confirmation = "Konfirmasi kata sandi tidak sama.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstError(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const created = await registerAccount({
        name: trimmedName,
        email: trimmedEmail,
        password,
        password_confirmation: passwordConfirmation,
        workspace_name: trimmedWorkspace || undefined,
      });

      router.push(`/app/${created.workspace.id}/overview`);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const fieldErrors: RegisterErrors = {
          name: error.fields?.name?.[0],
          email: error.fields?.email?.[0],
          workspace_name: error.fields?.workspace_name?.[0],
          password: error.fields?.password?.[0],
          password_confirmation: error.fields?.password_confirmation?.[0],
        };
        const hasFieldError = Object.values(fieldErrors).some(Boolean);
        if (!hasFieldError) {
          fieldErrors.form = error.message;
        }
        setErrors(fieldErrors);
        focusFirstError(fieldErrors);
      } else {
        setErrors({ form: "Gagal mendaftar. Silakan coba lagi." });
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
        ref={nameRef}
        label="Nama lengkap"
        name="name"
        autoComplete="name"
        placeholder="Misalnya: Raka Pratama"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
        required
      />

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
        ref={workspaceRef}
        label="Nama workspace (opsional)"
        name="workspace_name"
        placeholder="Misalnya: Studio Konten Raka"
        hint="Bila dikosongkan, workspace pribadi otomatis dibuat dengan zona waktu Asia/Jakarta."
        value={workspaceName}
        onChange={(e) => setWorkspaceName(e.target.value)}
        error={errors.workspace_name}
      />

      <InputField
        ref={passwordRef}
        label="Kata sandi"
        type="password"
        name="password"
        autoComplete="new-password"
        placeholder="Minimal 8 karakter"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        allowPasswordToggle
        required
      />

      <InputField
        ref={confirmRef}
        label="Konfirmasi kata sandi"
        type="password"
        name="password_confirmation"
        autoComplete="new-password"
        placeholder="Ulangi kata sandi"
        value={passwordConfirmation}
        onChange={(e) => setPasswordConfirmation(e.target.value)}
        error={errors.password_confirmation}
        allowPasswordToggle
        required
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={submitting}
        className="w-full"
      >
        {submitting ? "Membuat workspace..." : "Buat akun & workspace"}
      </Button>
    </form>
  );
}
