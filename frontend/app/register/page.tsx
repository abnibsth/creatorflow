import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/features/auth/register-form";

export const metadata: Metadata = {
  title: "Daftar",
  description: "Buat akun dan workspace pribadi CreatorFlow secara otomatis.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Buat workspace CreatorFlow"
      subtitle="Akun dan workspace pribadi (zona waktu Asia/Jakarta) langsung siap setelah mendaftar."
      footer={
        <p>
          Sudah punya akun?{" "}
          <Link href="/login" className="font-semibold text-app-accent hover:underline">
            Masuk di sini
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
