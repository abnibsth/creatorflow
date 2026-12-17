"use client";

import { useState, type DragEvent, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  GripVerticalIcon,
  ListChecksIcon,
  ListPlusIcon,
  PenLineIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui/icons";
import {
  batchCreateChecklistItems,
  createChecklistItem,
  deleteChecklistItem,
  reorderChecklistItems,
  updateChecklistItem,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ChecklistItem,
  type ContentFormat,
} from "@/lib/api/types";
import {
  CHECKLIST_TEMPLATES,
  type ChecklistTemplate,
} from "@/lib/production-meta";

interface ChecklistPanelProps {
  workspaceId: string;
  contentId: string;
  contentFormat: ContentFormat;
  canEdit: boolean;
  items: ChecklistItem[];
  onItemsChange: (items: ChecklistItem[]) => void;
  onActivityChanged?: () => void;
}

export function ChecklistPanel({
  workspaceId,
  contentId,
  contentFormat,
  canEdit,
  items,
  onItemsChange,
  onActivityChanged,
}: ChecklistPanelProps) {
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [applyingTemplate, setApplyingTemplate] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Drag reorder state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const doneCount = items.filter((item) => item.completed_at !== null).length;
  const totalCount = items.length;
  const progressPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const recommendedTemplate =
    CHECKLIST_TEMPLATES.find((tpl) =>
      tpl.recommendedFormats.includes(contentFormat),
    ) ?? CHECKLIST_TEMPLATES[0];

  const handleAddTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || adding) {
      return;
    }

    const title = newTitle.trim();
    if (!title) {
      setError("Tulis nama tugas terlebih dahulu.");
      return;
    }

    setError(null);
    setFeedback(null);
    setAdding(true);

    try {
      const created = await createChecklistItem(workspaceId, contentId, {
        title,
      });
      onItemsChange([...items, created]);
      setNewTitle("");
      onActivityChanged?.();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal menambahkan tugas checklist.",
      );
    } finally {
      setAdding(false);
    }
  };

  const handleApplyTemplate = async (template: ChecklistTemplate) => {
    if (!canEdit || applyingTemplate) {
      return;
    }

    setError(null);
    setFeedback(null);
    setApplyingTemplate(template.id);

    try {
      const updatedList = await batchCreateChecklistItems(
        workspaceId,
        contentId,
        { titles: template.tasks },
      );
      const added = Math.max(0, updatedList.length - items.length);
      onItemsChange(updatedList);
      setTemplatesOpen(false);
      setFeedback(
        added > 0
          ? `${added} tugas dari template "${template.label}" ditambahkan.`
          : `Seluruh tugas dari template "${template.label}" sudah ada di daftar.`,
      );
      onActivityChanged?.();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setError(
          "Endpoint template checklist belum aktif di backend. Jalankan migrasi dan mulai ulang server Laravel Go.",
        );
      } else {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal menerapkan template checklist.",
        );
      }
    } finally {
      setApplyingTemplate(null);
    }
  };

  const handleToggle = async (item: ChecklistItem) => {
    if (!canEdit) {
      return;
    }
    setError(null);
    const nextCompleted = item.completed_at === null;
    const previous = items;

    onItemsChange(
      items.map((row) =>
        row.id === item.id
          ? {
              ...row,
              completed_at: nextCompleted ? new Date().toISOString() : null,
            }
          : row,
      ),
    );

    try {
      const updated = await updateChecklistItem(
        workspaceId,
        contentId,
        item.id,
        { completed: nextCompleted },
      );
      onItemsChange(
        previous.map((row) => (row.id === item.id ? updated : row)),
      );
    } catch (err) {
      onItemsChange(previous);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memperbarui status tugas.",
      );
    }
  };

  const startEdit = (item: ChecklistItem) => {
    if (!canEdit) {
      return;
    }
    setEditingId(item.id);
    setEditingTitle(item.title);
    setError(null);
  };

  const handleSaveEdit = async (item: ChecklistItem) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setError("Judul tugas tidak boleh kosong.");
      return;
    }
    if (trimmed === item.title) {
      setEditingId(null);
      return;
    }

    setSavingEdit(true);
    setError(null);
    const previous = items;

    onItemsChange(
      items.map((row) =>
        row.id === item.id ? { ...row, title: trimmed } : row,
      ),
    );

    try {
      const updated = await updateChecklistItem(
        workspaceId,
        contentId,
        item.id,
        { title: trimmed },
      );
      onItemsChange(
        previous.map((row) => (row.id === item.id ? updated : row)),
      );
      setEditingId(null);
    } catch (err) {
      onItemsChange(previous);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal mengubah judul tugas.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item: ChecklistItem) => {
    if (!canEdit) {
      return;
    }
    setError(null);
    const previous = items;
    onItemsChange(items.filter((row) => row.id !== item.id));

    try {
      await deleteChecklistItem(workspaceId, contentId, item.id);
      if (editingId === item.id) {
        setEditingId(null);
      }
    } catch (err) {
      onItemsChange(previous);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal menghapus tugas checklist.",
      );
    }
  };

  const commitOrder = async (nextItems: ChecklistItem[]) => {
    const previous = items;
    const withPositions = nextItems.map((row, idx) => ({
      ...row,
      position: idx + 1,
    }));
    onItemsChange(withPositions);
    setError(null);

    try {
      const persisted = await reorderChecklistItems(workspaceId, contentId, {
        item_ids: withPositions.map((row) => row.id),
      });
      onItemsChange(persisted);
    } catch (err) {
      onItemsChange(previous);
      if (err instanceof ApiClientError && err.status === 404) {
        setError(
          "Endpoint urutan checklist belum aktif di backend. Mulai ulang server Laravel Go.",
        );
      } else {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal menyimpan urutan checklist.",
        );
      }
    }
  };

  const handleMoveStep = (index: number, delta: -1 | 1) => {
    if (!canEdit) {
      return;
    }
    const target = index + delta;
    if (target < 0 || target >= items.length) {
      return;
    }
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void commitOrder(next);
  };

  const handleDropOnItem = (
    event: DragEvent<HTMLLIElement>,
    targetId: string,
  ) => {
    event.preventDefault();
    const sourceId = draggingId || event.dataTransfer.getData("text/plain");
    setDraggingId(null);
    setDragOverId(null);

    if (!canEdit || !sourceId || sourceId === targetId) {
      return;
    }

    const fromIdx = items.findIndex((row) => row.id === sourceId);
    const toIdx = items.findIndex((row) => row.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) {
      return;
    }

    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void commitOrder(next);
  };

  return (
    <div className="space-y-4">
      {/* Header + Progress Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListChecksIcon className="h-[18px] w-[18px] text-muted" />
          <h3 className="text-[15px] font-semibold text-ink">
            Checklist Produksi
          </h3>
          {totalCount > 0 ? (
            <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-muted tabular-nums">
              {doneCount}/{totalCount} · {progressPct}%
            </span>
          ) : null}
        </div>

        {canEdit ? (
          <button
            type="button"
            aria-expanded={templatesOpen}
            onClick={() => setTemplatesOpen((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            <ListPlusIcon className="h-4 w-4 text-app-accent" />
            <span>Template tugas</span>
          </button>
        ) : null}
      </div>

      {/* Real progress bar only when tasks exist */}
      {totalCount > 0 ? (
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-border/70"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progres checklist produksi"
        >
          {progressPct > 0 ? (
            <div
              className={`h-full rounded-full transition-[width] duration-200 ${
                progressPct === 100 ? "bg-success" : "bg-app-accent"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          ) : null}
        </div>
      ) : null}

      {/* Optional Template Picker */}
      {templatesOpen && canEdit ? (
        <div className="rounded-[10px] border border-border bg-canvas/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">
              Pilih template sesuai format — tugas yang sudah ada tidak akan diduplikasi.
            </p>
            <button
              type="button"
              onClick={() => setTemplatesOpen(false)}
              aria-label="Tutup daftar template"
              className="rounded p-1 text-muted hover:bg-surface hover:text-ink cursor-pointer"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {CHECKLIST_TEMPLATES.map((template) => {
              const isRecommended = template.id === recommendedTemplate.id;
              const isBusy = applyingTemplate === template.id;
              return (
                <button
                  key={template.id}
                  type="button"
                  disabled={applyingTemplate !== null}
                  onClick={() => void handleApplyTemplate(template)}
                  className="flex flex-col items-start gap-1 rounded-[8px] border border-border bg-surface p-2.5 text-left transition-colors hover:border-app-accent/50 hover:bg-app-accent/[0.03] disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-ink">
                      {isBusy ? "Menerapkan..." : template.label}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted tabular-nums">
                      {template.tasks.length} tugas
                    </span>
                  </div>
                  <p className="text-xs text-muted">{template.description}</p>
                  {isRecommended ? (
                    <span className="mt-0.5 rounded-full bg-lime/80 px-2 py-0.5 text-[11px] font-medium text-ink">
                      Sesuai format konten
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {error ? <AlertBanner tone="danger" message={error} /> : null}
      {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

      {/* Add Task Form */}
      {canEdit ? (
        <form onSubmit={handleAddTask} className="flex gap-2">
          <label htmlFor={`checklist-add-${contentId}`} className="sr-only">
            Tambah tugas checklist baru
          </label>
          <input
            id={`checklist-add-${contentId}`}
            type="text"
            maxLength={160}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Tambah tugas produksi (mis. Rekam voice-over)..."
            className="h-9 min-w-0 flex-1 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={adding}
          >
            <PlusIcon className="h-4 w-4" />
            <span>{adding ? "Menambah..." : "Tambah"}</span>
          </Button>
        </form>
      ) : null}

      {/* Checklist Items or Compact Empty State */}
      {items.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-[10px] border border-border bg-canvas/50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">
              Belum ada tugas produksi
            </p>
            <p className="text-[13px] text-muted">
              Tambahkan tugas sendiri atau mulai cepat dari template sesuai format konten.
            </p>
          </div>
          {canEdit ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={applyingTemplate !== null}
              onClick={() => void handleApplyTemplate(recommendedTemplate)}
            >
              <ListPlusIcon className="h-4 w-4 text-app-accent" />
              <span>Pakai {recommendedTemplate.label}</span>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface">
          {items.map((item, index) => {
            const completed = item.completed_at !== null;
            const isEditing = editingId === item.id;
            const isDragOver = dragOverId === item.id && draggingId !== item.id;

            return (
              <li
                key={item.id}
                draggable={canEdit && !isEditing}
                onDragStart={(e) => {
                  setDraggingId(item.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", item.id);
                }}
                onDragOver={(e) => {
                  if (!canEdit || !draggingId || draggingId === item.id) {
                    return;
                  }
                  e.preventDefault();
                  setDragOverId(item.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === item.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(e) => handleDropOnItem(e, item.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={`group flex items-center gap-2.5 px-3 py-2.5 transition-colors ${
                  isDragOver
                    ? "border-t-2 border-t-app-accent bg-app-accent/[0.04]"
                    : "hover:bg-canvas/60"
                }`}
              >
                {canEdit ? (
                  <span
                    aria-hidden="true"
                    className="cursor-grab text-muted/50 group-hover:text-muted"
                    title="Seret untuk ubah urutan"
                  >
                    <GripVerticalIcon className="h-4 w-4" />
                  </span>
                ) : null}

                <input
                  type="checkbox"
                  checked={completed}
                  disabled={!canEdit}
                  aria-label={`Tandai "${item.title}" ${completed ? "belum selesai" : "selesai"}`}
                  onChange={() => void handleToggle(item)}
                  className="h-4 w-4 shrink-0 rounded accent-app-accent cursor-pointer disabled:cursor-default"
                />

                {isEditing ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={160}
                      autoFocus
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleSaveEdit(item);
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                        }
                      }}
                      className="h-8 min-w-0 flex-1 rounded-[6px] border border-app-accent bg-surface px-2.5 text-sm text-ink"
                    />
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleSaveEdit(item)}
                      aria-label="Simpan perubahan tugas"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-app-accent text-white hover:bg-sky-deep cursor-pointer"
                    >
                      <CheckIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => setEditingId(null)}
                      aria-label="Batal ubah tugas"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-border bg-surface text-muted hover:text-ink cursor-pointer"
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <span
                    onDoubleClick={() => startEdit(item)}
                    className={`min-w-0 flex-1 text-sm ${
                      completed ? "text-muted line-through" : "text-ink"
                    }`}
                  >
                    {item.title}
                  </span>
                )}

                {canEdit && !isEditing ? (
                  <div className="flex shrink-0 items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveStep(index, -1)}
                      aria-label={`Naikkan urutan ${item.title}`}
                      title="Naikkan"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-canvas hover:text-ink disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUpIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === items.length - 1}
                      onClick={() => handleMoveStep(index, 1)}
                      aria-label={`Turunkan urutan ${item.title}`}
                      title="Turunkan"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-canvas hover:text-ink disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDownIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label={`Edit tugas ${item.title}`}
                      title="Edit tugas"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                    >
                      <PenLineIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      aria-label={`Hapus tugas ${item.title}`}
                      title="Hapus tugas"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-danger/10 hover:text-danger cursor-pointer"
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
