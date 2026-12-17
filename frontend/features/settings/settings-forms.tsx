"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  logoutAccount,
  updateMe,
  updateWorkspace,
} from "@/lib/api/client";
import {
  ApiClientError,
  type StorageUsage,
  type UserProfile,
  type WorkspaceSummary,
} from "@/lib/api/types";
import { formatBytes, WORKSPACE_TIMEZONES } from "@/lib/timezones";

interface SettingsFormsProps {
  initialUser: UserProfile;
  initialWorkspace: WorkspaceSummary;
  storage: StorageUsage;
}

export function SettingsForms({
  initialUser,
  initialWorkspace,
  storage,
}: SettingsFormsProps) {
  const router = useRouter();
  const profileNameRef = useRef<HTMLInputElement>(null);
  const workspaceNameRef = useRef<HTMLInputElement>(null);

  const [profileName, setProfileName] = useState(initialUser.name);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [workspaceName, setWorkspaceName] = useState(initialWorkspace.name);
  const [workspaceTimezone, setWorkspaceTimezone] = useState(initialWorkspace.timezone);
  const [workspaceSaving, setWorkspaceSaving] = useState(false);
  const [workspaceFieldErrors, setWorkspaceFieldErrors] = useState<{
    name?: string;
    timezone?: string;
    form?: string;
  }>({});
  const [workspaceSuccess, setWorkspaceSuccess] = useState<string | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);

  const isOwner = initialWorkspace.role === "owner";

  const timezoneOptions = WORKSPACE_TIMEZONES.some(
    (option) => option.value === workspaceTimezone,
  )
    ? WORKSPACE_TIMEZONES
    : [
        { value: workspaceTimezone, label: workspaceTimezone },
        ...WORKSPACE_TIMEZONES,
      ];

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileSuccess(null);

    const trimmed = profileName.trim();
    if (trimmed.length < 2) {
      setProfileError("Nama minimal 2 karakter.");
      profileNameRef.current?.focus();
      return;
    }
    if (trimmed.length > 120) {
      setProfileError("Nama maksimal 120 karakter.");
      profileNameRef.current?.focus();
      return;
    }

    setProfileError(null);
    setProfileSaving(true);

    try {
      const updated = await updateMe({ name: trimmed });
      setProfileName(updated.name);
      setProfileSuccess("Profil akun berhasil diperbarui.");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setProfileError(error.fields?.name?.[0] ?? error.message);
      } else {
        setProfileError("Gagal memperbarui profil. Coba lagi.");
      }
      profileNameRef.current?.focus();
    } finally {
      setProfileSaving(false);
    }
  };

  const handleWorkspaceSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isOwner) {
      return;
    }

    setWorkspaceSuccess(null);
    const trimmed = workspaceName.trim();
    if (trimmed.length < 2) {
      setWorkspaceFieldErrors({ name: "Nama workspace minimal 2 karakter." });
      workspaceNameRef.current?.focus();
      return;
    }
    if (trimmed.length > 120) {
      setWorkspaceFieldErrors({ name: "Nama workspace maksimal 120 karakter." });
      workspaceNameRef.current?.focus();
      return;
    }

    setWorkspaceFieldErrors({});
    setWorkspaceSaving(true);

    try {
      const updated = await updateWorkspace(initialWorkspace.id, {
        name: trimmed,
        timezone: workspaceTimezone,
      });
      setWorkspaceName(updated.name);
      setWorkspaceTimezone(updated.timezone);
      setWorkspaceSuccess("Pengaturan workspace berhasil disimpan.");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const nextErrors = {
          name: error.fields?.name?.[0],
          timezone: error.fields?.timezone?.[0],
          form:
            !error.fields?.name && !error.fields?.timezone
              ? error.message
              : undefined,
        };
        setWorkspaceFieldErrors(nextErrors);
        if (nextErrors.name) {
          workspaceNameRef.current?.focus();
        }
      } else {
        setWorkspaceFieldErrors({
          form: "Gagal menyimpan pengaturan workspace. Coba lagi.",
        });
      }
    } finally {
      setWorkspaceSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutAccount();
      router.push("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  };

  const usedPercent =
    storage.quota_bytes > 0
      ? Math.min(100, (storage.used_bytes / storage.quota_bytes) * 100)
      : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        {/* Profile form */}
        <Card id="profil-akun" className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Profil Akun</CardTitle>
            <CardDescription>
              Informasi dasar akun yang digunakan di seluruh workspace Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
              {profileSuccess ? (
                <AlertBanner tone="success" message={profileSuccess} />
              ) : null}

              <InputField
                ref={profileNameRef}
                label="Nama tampilan"
                name="name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                error={profileError}
                required
              />

              <InputField
                label="Email"
                type="email"
                value={initialUser.email}
                disabled
                hint="Perubahan email akan tersedia setelah verifikasi email diaktifkan pada P1."
              />

              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={profileSaving}>
                  {profileSaving ? "Menyimpan..." : "Simpan profil"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Workspace settings form */}
        <Card id="pengaturan-workspace" className="scroll-mt-20">
          <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Pengaturan Workspace</CardTitle>
              <CardDescription>
                Nama dan zona waktu menentukan tampilan jadwal kalender publikasi.
              </CardDescription>
            </div>
            <StatusBadge
              tone={isOwner ? "accent" : "neutral"}
              label={isOwner ? "Pemilik" : initialWorkspace.role}
            />
          </CardHeader>
          <CardContent>
            <form onSubmit={handleWorkspaceSubmit} noValidate className="space-y-4">
              {workspaceSuccess ? (
                <AlertBanner tone="success" message={workspaceSuccess} />
              ) : null}
              {workspaceFieldErrors.form ? (
                <AlertBanner tone="danger" message={workspaceFieldErrors.form} />
              ) : null}
              {!isOwner ? (
                <AlertBanner
                  tone="info"
                  message="Hanya pemilik workspace yang dapat mengubah nama dan zona waktu."
                />
              ) : null}

              <InputField
                ref={workspaceNameRef}
                label="Nama workspace"
                name="workspace_name"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                error={workspaceFieldErrors.name}
                disabled={!isOwner}
                required
              />

              <SelectField
                label="Zona waktu workspace (IANA)"
                name="timezone"
                value={workspaceTimezone}
                onChange={(e) => setWorkspaceTimezone(e.target.value)}
                options={timezoneOptions}
                error={workspaceFieldErrors.timezone}
                disabled={!isOwner}
                hint="Semua timestamp tetap disimpan dalam UTC di backend dan ditampilkan sesuai zona waktu ini."
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!isOwner || workspaceSaving}
                >
                  {workspaceSaving ? "Menyimpan..." : "Simpan workspace"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Side summary column */}
      <div className="space-y-6 lg:col-span-5">
        <Card>
            <CardHeader>
              <CardTitle>Kuota Penyimpanan Media</CardTitle>
              <CardDescription>
                Batas aktif: maksimal{" "}
                {formatBytes(storage.max_file_bytes ?? 100 * 1024 * 1024)} per
                berkas dan {formatBytes(storage.quota_bytes)} per workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm tabular-nums">
                <span className="font-medium text-ink">
                  {formatBytes(storage.used_bytes)} terpakai
                </span>
                <span className="text-muted">
                  dari {formatBytes(storage.quota_bytes)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-border">
                <div
                  className={`h-full ${
                    usedPercent >= 95
                      ? "bg-danger"
                      : usedPercent >= 80
                        ? "bg-warning"
                        : "bg-app-accent"
                  }`}
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
              <div className="pt-1">
                <Link
                  href={`/app/${initialWorkspace.id}/media`}
                  className={buttonClasses("secondary", "sm")}
                >
                  Kelola Pustaka Media
                </Link>
              </div>
            </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Keamanan Sesi</CardTitle>
            <CardDescription>
              Keluar akan mencabut sesi aktif Anda di server dan merotasi token CSRF.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="secondary"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Mengakhiri sesi..." : "Keluar dari akun"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
