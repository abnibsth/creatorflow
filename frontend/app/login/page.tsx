import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke workspace produksi konten CreatorFlow Anda.",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Masuk ke CreatorFlow"
      subtitle="Lanjutkan perencanaan ide, naskah, dan jadwal konten Anda."
      footer={
        <p>
          Belum punya akun?{" "}
          <Link href="/register" className="font-semibold text-app-accent hover:underline">
            Buat akun gratis
          </Link>
        </p>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
