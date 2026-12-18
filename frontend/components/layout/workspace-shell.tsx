"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";

import { BrandIcon, BrandLogo } from "@/components/brand/brand-logo";
import { AlertBanner } from "@/components/ui/alert";
import {
  BarChart3Icon,
  CalendarIcon,
  ChevronRightIcon,
  ClapperboardIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  LightbulbIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  XIcon,
  type IconProps,
} from "@/components/ui/icons";
import { logoutAccount } from "@/lib/api/client";
import type { UserProfile, WorkspaceSummary } from "@/lib/api/types";
import { GlobalSearchDialog } from "./global-search-dialog";
import { QuickCreateDialog } from "./quick-create-dialog";
import {
  WorkspaceActionsProvider,
  type QuickCreateMode,
} from "./workspace-actions-context";
import { UserProfileMenu, WorkspaceSwitcher } from "./workspace-menus";

const SIDEBAR_STORAGE_KEY = "creatorflow:sidebar-collapsed";
const SIDEBAR_CHANGE_EVENT = "creatorflow:sidebar-change";

function subscribeSidebarState(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSidebarCollapsedSnapshot(): boolean {
  return false;
}

function setSidebarCollapsedStored(next: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Ignore storage write errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
}

interface NavItem {
  label: string;
  href: string;
  active: boolean;
  icon: ComponentType<IconProps>;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface BreadcrumbSegment {
  label: string;
  href?: string;
}

interface WorkspaceShellProps {
  user: UserProfile;
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  children: ReactNode;
}

export function WorkspaceShell({
  user,
  workspace,
  workspaces,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    getServerSidebarCollapsedSnapshot,
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCreateState, setQuickCreateState] = useState<{
    open: boolean;
    mode: QuickCreateMode;
  }>({ open: false, mode: "content" });
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const openQuickCreate = useCallback((mode: QuickCreateMode = "content") => {
    setDrawerOpen(false);
    setQuickCreateState({ open: true, mode });
  }, []);

  const closeQuickCreate = useCallback(() => {
    setQuickCreateState((prev) => ({ ...prev, open: false }));
  }, []);

  const openGlobalSearch = useCallback(() => {
    setDrawerOpen(false);
    setSearchOpen(true);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setSidebarCollapsedStored(!collapsed);
  }, [collapsed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (event.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const overviewHref = `/app/${workspace.id}/overview`;
  const ideasHref = `/app/${workspace.id}/ideas`;
  const contentHref = `/app/${workspace.id}/content`;
  const scriptStudioHref = `/app/${workspace.id}/scripts`;
  const calendarHref = `/app/${workspace.id}/calendar`;
  const mediaHref = `/app/${workspace.id}/media`;
  const analyticsHref = `/app/${workspace.id}/analytics`;
  const settingsHref = `/app/${workspace.id}/settings`;

  const activeTabParam = searchParams.get("tab");

  const isOverviewRoute = pathname === overviewHref;
  const isContentDetailRoute = pathname.startsWith(`${contentHref}/`);
  const isScriptDetailRoute = pathname.startsWith(`${scriptStudioHref}/`);
  const isScriptStudioActive =
    pathname === scriptStudioHref || isScriptDetailRoute;
  const isProductionActive =
    pathname === contentHref || isContentDetailRoute;

  // Consistent Indonesian navigation labels, exposing only implemented modules.
  const navGroups: NavGroup[] = [
    {
      label: "Workspace",
      items: [
        {
          label: "Ringkasan",
          href: overviewHref,
          active: isOverviewRoute,
          icon: LayoutDashboardIcon,
        },
        {
          label: "Kotak Ide",
          href: ideasHref,
          active: pathname === ideasHref || pathname.startsWith(`${ideasHref}/`),
          icon: LightbulbIcon,
        },
        {
          label: "Produksi",
          href: contentHref,
          active: isProductionActive,
          icon: ClapperboardIcon,
        },
        {
          label: "Kalender",
          href: calendarHref,
          active:
            pathname === calendarHref || pathname.startsWith(`${calendarHref}/`),
          icon: CalendarIcon,
        },
      ],
    },
    {
      label: "Studio",
      items: [
        {
          label: "Studio Naskah",
          href: scriptStudioHref,
          active: isScriptStudioActive,
          icon: FileTextIcon,
        },
        {
          label: "Pustaka Media",
          href: mediaHref,
          active: pathname === mediaHref || pathname.startsWith(`${mediaHref}/`),
          icon: FolderOpenIcon,
        },
      ],
    },
    {
      label: "Performa",
      items: [
        {
          label: "Analitik",
          href: analyticsHref,
          active:
            pathname === analyticsHref ||
            pathname.startsWith(`${analyticsHref}/`),
          icon: BarChart3Icon,
        },
      ],
    },
    {
      label: "Preferensi",
      items: [
        {
          label: "Pengaturan",
          href: settingsHref,
          active:
            pathname === settingsHref || pathname.startsWith(`${settingsHref}/`),
          icon: SettingsIcon,
        },
      ],
    },
  ];

  const { breadcrumbs, subpageTitle } = useMemo<{
    breadcrumbs: BreadcrumbSegment[];
    subpageTitle: string | null;
  }>(() => {
    const root: BreadcrumbSegment = {
      label: workspace.name,
      href: overviewHref,
    };

    if (isOverviewRoute) {
      return {
        breadcrumbs: [root, { label: "Ringkasan" }],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(ideasHref)) {
      return {
        breadcrumbs: [root, { label: "Kotak Ide" }],
        subpageTitle: null,
      };
    }
    if (isScriptDetailRoute) {
      return {
        breadcrumbs: [
          root,
          { label: "Studio Naskah", href: scriptStudioHref },
          { label: "Editor Naskah" },
        ],
        subpageTitle: null,
      };
    }
    if (pathname === scriptStudioHref) {
      return {
        breadcrumbs: [root, { label: "Studio Naskah" }],
        subpageTitle: null,
      };
    }
    if (isContentDetailRoute) {
      return {
        breadcrumbs: [
          root,
          { label: "Produksi", href: contentHref },
          {
            label:
              activeTabParam === "script" ? "Naskah & Scene" : "Detail Konten",
          },
        ],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(contentHref)) {
      return {
        breadcrumbs: [root, { label: "Produksi" }],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(calendarHref)) {
      return {
        breadcrumbs: [root, { label: "Kalender" }],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(mediaHref)) {
      return {
        breadcrumbs: [root, { label: "Pustaka Media" }],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(analyticsHref)) {
      return {
        breadcrumbs: [root, { label: "Analitik" }],
        subpageTitle: null,
      };
    }
    if (pathname.startsWith(settingsHref)) {
      return {
        breadcrumbs: [root, { label: "Pengaturan" }],
        subpageTitle: "Pengaturan",
      };
    }
    return {
      breadcrumbs: [root, { label: "Ringkasan" }],
      subpageTitle: null,
    };
  }, [
    activeTabParam,
    analyticsHref,
    calendarHref,
    contentHref,
    ideasHref,
    isContentDetailRoute,
    isOverviewRoute,
    isScriptDetailRoute,
    mediaHref,
    overviewHref,
    pathname,
    scriptStudioHref,
    settingsHref,
    workspace.name,
  ]);

  const handleLogout = async () => {
    setLogoutError(null);
    setLoggingOut(true);

    try {
      await logoutAccount();
      router.push("/login");
      router.refresh();
    } catch {
      setLogoutError("Gagal keluar dari sesi. Silakan coba lagi.");
      setLoggingOut(false);
    }
  };

  const handleWorkspaceSwitch = (nextWorkspaceId: string) => {
    if (nextWorkspaceId && nextWorkspaceId !== workspace.id) {
      setDrawerOpen(false);
      router.push(`/app/${nextWorkspaceId}/overview`);
    }
  };

  const actionsValue = useMemo(
    () => ({
      canEdit,
      openQuickCreate,
      openGlobalSearch,
    }),
    [canEdit, openGlobalSearch, openQuickCreate],
  );

  const renderSidebarInner = (
    isCollapsed: boolean,
    context: "desktop" | "mobile",
  ) => (
    <div className="flex h-full flex-col">
      {/* Brand header (single collapse control lives in top bar) */}
      <div
        className={`flex h-14 shrink-0 items-center ${
          isCollapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        <Link
          href={overviewHref}
          onClick={() => setDrawerOpen(false)}
          aria-label="CreatorFlow — Ringkasan Workspace"
          className="inline-flex items-center rounded-[8px]"
        >
          {isCollapsed ? (
            <BrandIcon
              variant="app"
              className="h-7 w-7"
              idPrefix={`sidebar-${context}-icon`}
            />
          ) : (
            <BrandLogo
              variant="app"
              size="sm"
              idPrefix={`sidebar-${context}`}
            />
          )}
        </Link>

        {context === "mobile" ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup menu navigasi"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-[18px] w-[18px]" />
          </button>
        ) : null}
      </div>

      {/* Workspace switcher + quick create CTA */}
      <div className={`space-y-2.5 pb-3 ${isCollapsed ? "px-2" : "px-3"}`}>
        <WorkspaceSwitcher
          workspace={workspace}
          workspaces={workspaces}
          collapsed={isCollapsed}
          onSelectWorkspace={handleWorkspaceSwitch}
          onNavigate={() => setDrawerOpen(false)}
        />

        <button
          type="button"
          disabled={!canEdit}
          onClick={() => openQuickCreate("content")}
          aria-label="Buat konten baru"
          title={
            !canEdit
              ? "Peran Viewer tidak dapat membuat konten baru"
              : isCollapsed
                ? "Konten baru"
                : undefined
          }
          className={`flex w-full items-center justify-center gap-2 rounded-[9px] bg-app-accent text-sm font-medium text-white transition-colors hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
            isCollapsed ? "h-10 px-0" : "h-9 px-3"
          }`}
        >
          <PlusIcon className="h-[18px] w-[18px] shrink-0" />
          {!isCollapsed ? <span>Konten baru</span> : null}
        </button>
      </div>

      {/* Navigation groups */}
      <nav
        aria-label="Navigasi workspace"
        className={`flex-1 overflow-y-auto py-2 ${isCollapsed ? "space-y-3 px-2" : "space-y-5 px-3"}`}
      >
        {navGroups.map((group, groupIndex) => (
          <div
            key={group.label}
            className={
              isCollapsed && groupIndex > 0
                ? "border-t border-border pt-3"
                : undefined
            }
          >
            {!isCollapsed ? (
              <p className="mb-1.5 px-2.5 text-[12px] font-medium text-muted">
                {group.label}
              </p>
            ) : null}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      onClick={() => setDrawerOpen(false)}
                      aria-current={item.active ? "page" : undefined}
                      aria-label={isCollapsed ? item.label : undefined}
                      title={isCollapsed ? item.label : undefined}
                      className={`group relative flex items-center rounded-[8px] text-sm font-medium transition-colors ${
                        isCollapsed
                          ? "mx-auto h-10 w-10 justify-center"
                          : "min-h-10 sm:min-h-[38px] gap-2.5 px-2.5"
                      } ${
                        item.active
                          ? "bg-app-accent/[0.09] text-app-accent"
                          : "text-ink/85 hover:bg-canvas hover:text-ink"
                      }`}
                    >
                      {item.active && !isCollapsed ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-app-accent"
                        />
                      ) : null}
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                          item.active
                            ? "text-app-accent"
                            : "text-muted group-hover:text-ink"
                        }`}
                      />
                      {!isCollapsed ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom compact profile dropdown */}
      <div
        className={`shrink-0 border-t border-border ${isCollapsed ? "p-2" : "p-2.5"}`}
      >
        <UserProfileMenu
          user={user}
          workspace={workspace}
          variant="sidebar"
          collapsed={isCollapsed}
          loggingOut={loggingOut}
          onLogout={() => void handleLogout()}
          onNavigate={() => setDrawerOpen(false)}
        />
      </div>
    </div>
  );

  return (
    <WorkspaceActionsProvider value={actionsValue}>
      <div className="flex min-h-screen w-full bg-canvas text-ink">
        {/* Desktop collapsible sidebar */}
        <aside
          aria-label="Sidebar navigasi"
          className={`sticky top-0 z-30 hidden h-screen shrink-0 border-r border-border bg-surface transition-[width] duration-200 lg:block ${
            collapsed ? "w-[64px]" : "w-[248px]"
          }`}
        >
          {renderSidebarInner(collapsed, "desktop")}
        </aside>

        {/* Mobile / tablet drawer */}
        {drawerOpen ? (
          <div
            className="fixed inset-0 z-40 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi workspace"
          >
            <button
              type="button"
              aria-label="Tutup menu navigasi"
              className="fixed inset-0 bg-ink/40"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-border bg-surface shadow-xl">
              {renderSidebarInner(false, "mobile")}
            </div>
          </div>
        ) : null}

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Application header — single collapse toggle & single Ctrl+K search */}
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-expanded={drawerOpen}
                aria-label="Buka menu workspace"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface text-ink transition-colors hover:bg-canvas lg:hidden cursor-pointer"
              >
                <MenuIcon className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                aria-expanded={!collapsed}
                aria-label={collapsed ? "Luaskan sidebar" : "Ciutkan sidebar"}
                title={collapsed ? "Luaskan sidebar" : "Ciutkan sidebar"}
                onClick={toggleCollapsed}
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink lg:inline-flex cursor-pointer"
              >
                {collapsed ? (
                  <PanelLeftOpenIcon className="h-[18px] w-[18px]" />
                ) : (
                  <PanelLeftCloseIcon className="h-[18px] w-[18px]" />
                )}
              </button>

              <span
                aria-hidden="true"
                className="hidden h-4 w-px shrink-0 bg-border lg:block"
              />

              <nav aria-label="Breadcrumb" className="min-w-0">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  {breadcrumbs.map((segment, index) => {
                    const isLast = index === breadcrumbs.length - 1;
                    return (
                      <li
                        key={`${segment.label}-${index}`}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        {index > 0 ? (
                          <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted/60" />
                        ) : null}
                        {segment.href && !isLast ? (
                          <Link
                            href={segment.href}
                            prefetch={false}
                            className="truncate text-muted transition-colors hover:text-ink"
                          >
                            {segment.label}
                          </Link>
                        ) : (
                          <span
                            aria-current={isLast ? "page" : undefined}
                            className="truncate font-medium text-ink"
                          >
                            {segment.label}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={openGlobalSearch}
                aria-label="Cari di workspace (Ctrl+K)"
                className="inline-flex h-9 items-center gap-2 rounded-[9px] border border-border bg-canvas px-3 text-[13px] text-muted transition-colors hover:border-ink/20 hover:text-ink cursor-pointer sm:w-56 sm:justify-between md:w-64"
              >
                <span className="flex items-center gap-2">
                  <SearchIcon className="h-[18px] w-[18px] shrink-0" />
                  <span className="hidden sm:inline">Cari workspace...</span>
                </span>
                <kbd className="hidden rounded-[5px] border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted sm:inline-block">
                  Ctrl K
                </kbd>
              </button>

              <UserProfileMenu
                user={user}
                workspace={workspace}
                variant="header"
                loggingOut={loggingOut}
                onLogout={() => void handleLogout()}
              />
            </div>
          </header>

          {/* Main fluid workspace canvas */}
          <main
            id="konten-utama"
            className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8"
          >
            {logoutError ? (
              <AlertBanner tone="danger" message={logoutError} />
            ) : null}

            {subpageTitle ? (
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">
                  {subpageTitle}
                </h1>
              </div>
            ) : null}

            {children}
          </main>
        </div>

        {/* Global Command Palette (Ctrl+K) */}
        <GlobalSearchDialog
          open={searchOpen}
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          canEdit={canEdit}
          onClose={() => setSearchOpen(false)}
          onQuickCreate={(mode) => openQuickCreate(mode)}
        />

        {/* Quick Create Content / Idea Dialog */}
        <QuickCreateDialog
          open={quickCreateState.open}
          initialMode={quickCreateState.mode}
          workspaceId={workspace.id}
          canEdit={canEdit}
          onClose={closeQuickCreate}
        />
      </div>
    </WorkspaceActionsProvider>
  );
}
