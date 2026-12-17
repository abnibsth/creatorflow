"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  ActivityIcon,
  Building2Icon,
  CheckIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  SettingsIcon,
  UserIcon,
} from "@/components/ui/icons";
import type { UserProfile, WorkspaceSummary } from "@/lib/api/types";

export const ROLE_LABELS: Record<WorkspaceSummary["role"], string> = {
  owner: "Pemilik",
  editor: "Editor",
  viewer: "Viewer",
};

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return "CF";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function useDismissibleMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return { open, setOpen, containerRef };
}

interface WorkspaceSwitcherProps {
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  collapsed: boolean;
  onSelectWorkspace: (workspaceId: string) => void;
  onNavigate?: () => void;
}

export function WorkspaceSwitcher({
  workspace,
  workspaces,
  collapsed,
  onSelectWorkspace,
  onNavigate,
}: WorkspaceSwitcherProps) {
  const { open, setOpen, containerRef } = useDismissibleMenu();
  const initials = getInitials(workspace.name);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Workspace aktif: ${workspace.name}. Klik untuk mengganti workspace`}
        title={collapsed ? workspace.name : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center rounded-[10px] border border-border bg-surface text-left transition-colors hover:bg-canvas cursor-pointer ${
          collapsed
            ? "h-10 justify-center px-0"
            : "min-h-11 justify-between gap-2.5 px-2.5 py-2"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-ink text-xs font-semibold text-white"
          >
            {initials}
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight text-ink">
                {workspace.name}
              </span>
              <span className="mt-0.5 block truncate text-[13px] leading-tight text-muted">
                {ROLE_LABELS[workspace.role]}
              </span>
            </span>
          ) : null}
        </span>

        {!collapsed ? (
          <ChevronsUpDownIcon className="h-4 w-4 shrink-0 text-muted" />
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Daftar workspace"
          className={`absolute z-40 mt-1.5 w-60 rounded-[10px] border border-border bg-surface p-1.5 shadow-md ${
            collapsed ? "left-full top-0 ml-2 mt-0" : "left-0 top-full"
          }`}
        >
          <p className="px-2.5 py-1.5 text-[13px] font-medium text-muted">
            Workspace ({workspaces.length})
          </p>
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {workspaces.map((item) => {
              const isCurrent = item.id === workspace.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  onClick={() => {
                    setOpen(false);
                    onSelectWorkspace(item.id);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-app-accent/[0.08] text-ink"
                      : "text-ink hover:bg-canvas"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-xs font-semibold ${
                        isCurrent
                          ? "bg-app-accent text-white"
                          : "bg-canvas text-muted ring-1 ring-border"
                      }`}
                    >
                      {getInitials(item.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium leading-tight">
                        {item.name}
                      </span>
                      <span className="block truncate text-[13px] text-muted">
                        {ROLE_LABELS[item.role]}
                      </span>
                    </span>
                  </span>
                  {isCurrent ? (
                    <CheckIcon className="h-4 w-4 shrink-0 text-app-accent" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 border-t border-border pt-1.5">
            <Link
              href={`/app/${workspace.id}/settings#pengaturan-workspace`}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <SettingsIcon className="h-[18px] w-[18px]" />
              <span>Pengaturan workspace</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface UserProfileMenuProps {
  user: UserProfile;
  workspace: WorkspaceSummary;
  variant: "sidebar" | "header";
  collapsed?: boolean;
  loggingOut: boolean;
  onLogout: () => void;
  onNavigate?: () => void;
}

export function UserProfileMenu({
  user,
  workspace,
  variant,
  collapsed = false,
  loggingOut,
  onLogout,
  onNavigate,
}: UserProfileMenuProps) {
  const { open, setOpen, containerRef } = useDismissibleMenu();
  const initials = getInitials(user.name);

  const menuPositionClass =
    variant === "header"
      ? "right-0 top-full mt-1.5"
      : collapsed
        ? "left-full bottom-0 ml-2"
        : "left-0 bottom-full mb-1.5 w-full min-w-[224px]";

  return (
    <div ref={containerRef} className="relative">
      {variant === "header" ? (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Menu akun ${user.name}`}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
        >
          {initials}
        </button>
      ) : (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Menu akun ${user.name}`}
          title={collapsed ? `${user.name} (${ROLE_LABELS[workspace.role]})` : undefined}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex w-full items-center rounded-[10px] text-left transition-colors hover:bg-canvas cursor-pointer ${
            collapsed
              ? "h-10 justify-center px-0"
              : "min-h-11 justify-between gap-2.5 px-2.5 py-2"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white"
            >
              {initials}
            </span>
            {!collapsed ? (
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium leading-tight text-ink">
                  {user.name}
                </span>
                <span className="mt-0.5 block truncate text-[13px] leading-tight text-muted">
                  {ROLE_LABELS[workspace.role]}
                </span>
              </span>
            ) : null}
          </span>
          {!collapsed ? (
            <ChevronsUpDownIcon className="h-4 w-4 shrink-0 text-muted" />
          ) : null}
        </button>
      )}

      {open ? (
        <div
          role="menu"
          aria-label="Menu profil pengguna"
          className={`absolute z-40 w-60 rounded-[10px] border border-border bg-surface p-1.5 shadow-md ${menuPositionClass}`}
        >
          <div className="border-b border-border px-2.5 py-2">
            <p className="truncate text-sm font-semibold text-ink">
              {user.name}
            </p>
            <p className="truncate text-[13px] text-muted">{user.email}</p>
          </div>

          <div className="space-y-0.5 py-1">
            <Link
              href={`/app/${workspace.id}/settings#profil-akun`}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-canvas"
            >
              <UserIcon className="h-[18px] w-[18px] text-muted" />
              <span>Pengaturan akun</span>
            </Link>

            <Link
              href={`/app/${workspace.id}/settings#pengaturan-workspace`}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-canvas"
            >
              <Building2Icon className="h-[18px] w-[18px] text-muted" />
              <span>Pengaturan workspace</span>
            </Link>

            <Link
              href="/status"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-canvas"
            >
              <ActivityIcon className="h-[18px] w-[18px] text-muted" />
              <span>Status sistem</span>
            </Link>
          </div>

          <div className="border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              disabled={loggingOut}
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
            >
              <LogOutIcon className="h-[18px] w-[18px]" />
              <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
