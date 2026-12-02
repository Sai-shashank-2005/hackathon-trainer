"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, EmptyState, Input, Modal, Toast } from "@/components/ui";
import type {
  AdminAssignableManager,
  AdminCurriculumCard,
  AdminCurriculumDomain,
  AdminCurriculumTask,
} from "@/modules/admin";

export interface AdminDomainsClientProps {
  initialDomains: AdminCurriculumDomain[];
  assignableManagers: AdminAssignableManager[];
  isFullAdmin: boolean;
}

type PublishStatus = "draft" | "published" | "coming_soon" | "archived";
type UnlockRule = "always_open" | "previous_level_completed" | "min_xp";
type CardType = "explanation" | "tutorial" | "reference" | "video" | "code_example";
type TaskType =
  | "reading"
  | "quiz"
  | "github_task"
  | "code_challenge"
  | "project"
  | "interactive_game"
  | "timed_challenge";
type EvalMode = "auto" | "manual" | "hybrid";
type SubmissionFormat =
  "none" | "github_url" | "file_upload" | "text" | "quiz_answers" | "url_and_notes";
type ResourceType = "doc" | "video" | "repo" | "article" | "tool";

function statusVariant(status: string): "success" | "warning" | "info" | "neutral" {
  if (status === "published") return "success";
  if (status === "coming_soon") return "info";
  if (status === "archived") return "warning";
  return "neutral";
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminDomainsClient({
  initialDomains,
  assignableManagers,
  isFullAdmin,
}: AdminDomainsClientProps) {
  const router = useRouter();
  const [domains, setDomains] = React.useState<AdminCurriculumDomain[]>(initialDomains);
  const [selectedDomainId, setSelectedDomainId] = React.useState<string>(
    initialDomains[0]?.id ?? ""
  );

  React.useEffect(() => {
    setDomains(initialDomains);
  }, [initialDomains]);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  // Domain create modal
  const [showCreateDomain, setShowCreateDomain] = React.useState(false);
  const [newDomTitle, setNewDomTitle] = React.useState("");
  const [newDomSlug, setNewDomSlug] = React.useState("");
  const [newDomDesc, setNewDomDesc] = React.useState("");
  const [newDomStatus, setNewDomStatus] = React.useState<PublishStatus>("draft");
  const [newDomSort, setNewDomSort] = React.useState("0");

  // Selected domain edit form
  const selectedDomain = domains.find((d) => d.id === selectedDomainId) ?? domains[0] ?? null;

  const [domTitle, setDomTitle] = React.useState(selectedDomain?.title ?? "");
  const [domDesc, setDomDesc] = React.useState(selectedDomain?.description ?? "");
  const [domStatus, setDomStatus] = React.useState<PublishStatus>(
    selectedDomain?.status ?? "draft"
  );
  const [domSort, setDomSort] = React.useState(String(selectedDomain?.sort_order ?? 0));
  const [managerSelection, setManagerSelection] = React.useState<string[]>(
    selectedDomain?.manager_ids ?? []
  );

  // Add level modal
  const [showAddLevel, setShowAddLevel] = React.useState(false);
  const [lvlNumber, setLvlNumber] = React.useState("1");
  const [lvlTitle, setLvlTitle] = React.useState("");
  const [lvlSlug, setLvlSlug] = React.useState("");
  const [lvlDesc, setLvlDesc] = React.useState("");
  const [lvlUnlockRule, setLvlUnlockRule] = React.useState<UnlockRule>("previous_level_completed");
  const [lvlMinXp, setLvlMinXp] = React.useState("0");

  // Content card create/edit modal
  const [cardModalLevelId, setCardModalLevelId] = React.useState<string | null>(null);
  const [editingCard, setEditingCard] = React.useState<AdminCurriculumCard | null>(null);
  const [cardTitle, setCardTitle] = React.useState("");
  const [cardSlug, setCardSlug] = React.useState("");
  const [cardSummary, setCardSummary] = React.useState("");
  const [cardBody, setCardBody] = React.useState("");
  const [cardType, setCardType] = React.useState<CardType>("explanation");
  const [cardMinutes, setCardMinutes] = React.useState("5");

  // Task create/edit modal
  const [taskModalLevelId, setTaskModalLevelId] = React.useState<string | null>(null);
  const [editingTask, setEditingTask] = React.useState<AdminCurriculumTask | null>(null);
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskSlug, setTaskSlug] = React.useState("");
  const [taskSummary, setTaskSummary] = React.useState("");
  const [taskInstructions, setTaskInstructions] = React.useState("");
  const [taskType, setTaskType] = React.useState<TaskType>("reading");
  const [taskEvalMode, setTaskEvalMode] = React.useState<EvalMode>("auto");
  const [taskSubFormat, setTaskSubFormat] = React.useState<SubmissionFormat>("none");
  const [taskXp, setTaskXp] = React.useState("50");
  const [taskFirstBloodXp, setTaskFirstBloodXp] = React.useState("25");
  const [taskFirstBloodEligible, setTaskFirstBloodEligible] = React.useState(false);

  // Steps & resource modals
  const [stepsTask, setStepsTask] = React.useState<AdminCurriculumTask | null>(null);
  const [stepsText, setStepsText] = React.useState("");
  const [resourceTask, setResourceTask] = React.useState<AdminCurriculumTask | null>(null);
  const [resTitle, setResTitle] = React.useState("");
  const [resType, setResType] = React.useState<ResourceType>("doc");
  const [resUrl, setResUrl] = React.useState("");

  React.useEffect(() => {
    if (!selectedDomain) return;
    setDomTitle(selectedDomain.title);
    setDomDesc(selectedDomain.description ?? "");
    setDomStatus(selectedDomain.status);
    setDomSort(String(selectedDomain.sort_order));
    setManagerSelection(selectedDomain.manager_ids);
    const nextLvl = selectedDomain.levels.reduce((max, l) => Math.max(max, l.level_number), 0) + 1;
    setLvlNumber(String(nextLvl));
    setLvlSlug(`level-${nextLvl}`);
  }, [selectedDomain]);

  async function runMutation<T>(
    url: string,
    method: "POST" | "PATCH" | "PUT",
    payload: unknown,
    successTitle: string,
    successDesc: string,
    onSuccess?: (data: T) => void
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Action failed",
          description: json?.error?.message || "Could not complete request.",
        });
        return false;
      }
      setNotice({
        variant: "success",
        title: successTitle,
        description: successDesc,
      });
      onSuccess?.(json.data as T);
      router.refresh();
      return true;
    } catch {
      setNotice({
        variant: "error",
        title: "Network error",
        description: "Unable to reach the server.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDomain(e: React.FormEvent) {
    e.preventDefault();
    const ok = await runMutation<{
      domain: {
        id: string;
        slug: string;
        title: string;
        description: string | null;
        cover_image_url: string | null;
        status: PublishStatus;
        is_onboarding: boolean;
        sort_order: number;
      };
    }>(
      "/api/v1/admin/domains",
      "POST",
      {
        title: newDomTitle.trim(),
        slug: (newDomSlug.trim() || slugify(newDomTitle)).trim(),
        description: newDomDesc.trim() || undefined,
        status: newDomStatus,
        sort_order: Number(newDomSort) || 0,
      },
      "Domain created",
      `Created domain "${newDomTitle.trim()}".`,
      (data) => {
        if (data?.domain?.id) {
          const created: AdminCurriculumDomain = {
            ...data.domain,
            manager_ids: [],
            levels: [],
          };
          setDomains((prev) => [...prev, created]);
          setSelectedDomainId(data.domain.id);
        }
      }
    );
    if (ok) {
      setShowCreateDomain(false);
      setNewDomTitle("");
      setNewDomSlug("");
      setNewDomDesc("");
    }
  }

  async function handleSaveDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDomain) return;
    await runMutation(
      `/api/v1/admin/domains/${selectedDomain.id}`,
      "PATCH",
      {
        title: domTitle.trim(),
        description: domDesc.trim() || undefined,
        status: domStatus,
        sort_order: Number(domSort) || 0,
      },
      "Domain updated",
      `Saved settings for ${domTitle.trim()}.`,
      () => {
        setDomains((prev) =>
          prev.map((d) =>
            d.id === selectedDomain.id
              ? {
                  ...d,
                  title: domTitle.trim(),
                  description: domDesc.trim() || null,
                  status: domStatus,
                  sort_order: Number(domSort) || 0,
                }
              : d
          )
        );
      }
    );
  }

  async function handleSaveManagers() {
    if (!selectedDomain) return;
    await runMutation(
      `/api/v1/admin/domains/${selectedDomain.id}/managers`,
      "PUT",
      { user_ids: managerSelection },
      "Managers updated",
      `Updated assigned managers for ${selectedDomain.title}.`,
      () => {
        setDomains((prev) =>
          prev.map((d) =>
            d.id === selectedDomain.id ? { ...d, manager_ids: managerSelection } : d
          )
        );
      }
    );
  }

  async function handleAddLevel(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDomain) return;
    const ok = await runMutation<{
      level: {
        id: string;
        domain_id: string;
        level_number: number;
        slug: string;
        title: string;
        description: string | null;
        unlock_rule: UnlockRule;
        min_domain_xp: number;
        status: PublishStatus;
      };
    }>(
      `/api/v1/admin/domains/${selectedDomain.id}/levels`,
      "POST",
      {
        level_number: Number(lvlNumber) || 1,
        slug: (lvlSlug.trim() || slugify(lvlTitle)).trim(),
        title: lvlTitle.trim(),
        description: lvlDesc.trim() || undefined,
        unlock_rule: lvlUnlockRule,
        min_domain_xp: lvlUnlockRule === "min_xp" ? Number(lvlMinXp) || 0 : 0,
      },
      "Level created",
      `Added Level ${lvlNumber} to ${selectedDomain.title}.`,
      (data) => {
        if (!data?.level) return;
        setDomains((prev) =>
          prev.map((d) =>
            d.id === selectedDomain.id
              ? { ...d, levels: [...d.levels, { ...data.level, cards: [], tasks: [] }] }
              : d
          )
        );
      }
    );
    if (ok) {
      setShowAddLevel(false);
      setLvlTitle("");
      setLvlDesc("");
    }
  }

  async function handleLevelStatusToggle(levelId: string, nextStatus: PublishStatus) {
    await runMutation(
      `/api/v1/admin/levels/${levelId}`,
      "PATCH",
      { status: nextStatus },
      "Level updated",
      `Level status changed to ${nextStatus}.`,
      () => {
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) => (l.id === levelId ? { ...l, status: nextStatus } : l)),
          }))
        );
      }
    );
  }

  function openNewCard(levelId: string) {
    setEditingCard(null);
    setCardModalLevelId(levelId);
    setCardTitle("");
    setCardSlug("");
    setCardSummary("");
    setCardBody("");
    setCardType("explanation");
    setCardMinutes("5");
  }

  function openEditCard(card: AdminCurriculumCard) {
    setCardModalLevelId(null);
    setEditingCard(card);
    setCardTitle(card.title);
    setCardSlug(card.slug);
    setCardSummary(card.summary ?? "");
    setCardBody(card.body_mdx);
  }

  async function handleSubmitCard(e: React.FormEvent) {
    e.preventDefault();
    if (editingCard) {
      const ok = await runMutation<{ card: AdminCurriculumCard }>(
        `/api/v1/admin/content-cards/${editingCard.id}`,
        "PATCH",
        {
          title: cardTitle.trim(),
          summary: cardSummary.trim() || undefined,
          body_mdx: cardBody,
        },
        "Content card updated",
        `Updated "${cardTitle.trim()}".`,
        (data) => {
          setDomains((prev) =>
            prev.map((d) => ({
              ...d,
              levels: d.levels.map((l) => ({
                ...l,
                cards: l.cards.map((c) => (c.id === editingCard.id ? { ...c, ...data.card } : c)),
              })),
            }))
          );
        }
      );
      if (ok) setEditingCard(null);
      return;
    }
    if (!cardModalLevelId) return;
    const ok = await runMutation<{ card: AdminCurriculumCard }>(
      `/api/v1/admin/levels/${cardModalLevelId}/content-cards`,
      "POST",
      {
        slug: (cardSlug.trim() || slugify(cardTitle)).trim(),
        title: cardTitle.trim(),
        summary: cardSummary.trim() || undefined,
        body_mdx: cardBody,
        card_type: cardType,
        estimated_minutes: Math.max(1, Number(cardMinutes) || 5),
      },
      "Content card created",
      `Created draft card "${cardTitle.trim()}".`,
      (data) => {
        if (!data?.card) return;
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) =>
              l.id === cardModalLevelId ? { ...l, cards: [...l.cards, data.card] } : l
            ),
          }))
        );
      }
    );
    if (ok) setCardModalLevelId(null);
  }

  async function handleCardStatusChange(cardId: string, nextStatus: PublishStatus) {
    await runMutation(
      `/api/v1/admin/content-cards/${cardId}`,
      "PATCH",
      { status: nextStatus },
      "Content card updated",
      `Card status changed to ${nextStatus}.`,
      () => {
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) => ({
              ...l,
              cards: l.cards.map((c) => (c.id === cardId ? { ...c, status: nextStatus } : c)),
            })),
          }))
        );
      }
    );
  }

  function openNewTask(levelId: string) {
    setEditingTask(null);
    setTaskModalLevelId(levelId);
    setTaskTitle("");
    setTaskSlug("");
    setTaskSummary("");
    setTaskInstructions("");
    setTaskType("reading");
    setTaskEvalMode("auto");
    setTaskSubFormat("none");
    setTaskXp("50");
    setTaskFirstBloodXp("25");
    setTaskFirstBloodEligible(false);
  }

  function openEditTask(task: AdminCurriculumTask) {
    setTaskModalLevelId(null);
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskSummary(task.summary ?? "");
    setTaskInstructions(task.instructions_md);
    setTaskXp(String(task.xp_reward));
  }

  async function handleSubmitTask(e: React.FormEvent) {
    e.preventDefault();
    if (editingTask) {
      const ok = await runMutation<{
        task: Partial<AdminCurriculumTask>;
        version?: { version_number?: number; instructions_md?: string } | null;
      }>(
        `/api/v1/admin/tasks/${editingTask.id}`,
        "PATCH",
        {
          title: taskTitle.trim(),
          summary: taskSummary.trim() || undefined,
          xp_reward: Math.max(0, Number(taskXp) || 0),
          instructions_md: taskInstructions,
        },
        "Task updated",
        editingTask.status === "published"
          ? "Saved task changes (new immutable task_version created)."
          : "Saved draft task changes.",
        (data) => {
          setDomains((prev) =>
            prev.map((d) => ({
              ...d,
              levels: d.levels.map((l) => ({
                ...l,
                tasks: l.tasks.map((t) =>
                  t.id === editingTask.id
                    ? {
                        ...t,
                        ...data.task,
                        version_number: data.version?.version_number ?? t.version_number,
                        instructions_md: data.version?.instructions_md ?? taskInstructions,
                      }
                    : t
                ),
              })),
            }))
          );
        }
      );
      if (ok) setEditingTask(null);
      return;
    }
    if (!taskModalLevelId) return;
    const ok = await runMutation<{
      task: Omit<AdminCurriculumTask, "version_number" | "instructions_md" | "steps" | "resources">;
      version: { version_number: number; instructions_md: string };
    }>(
      `/api/v1/admin/levels/${taskModalLevelId}/tasks`,
      "POST",
      {
        slug: (taskSlug.trim() || slugify(taskTitle)).trim(),
        title: taskTitle.trim(),
        summary: taskSummary.trim() || undefined,
        task_type: taskType,
        evaluation_mode: taskEvalMode,
        submission_format: taskSubFormat,
        xp_reward: Math.max(0, Number(taskXp) || 0),
        first_blood_bonus_xp: Math.max(0, Number(taskFirstBloodXp) || 0),
        is_first_blood_eligible: taskFirstBloodEligible,
        instructions_md: taskInstructions,
      },
      "Task created",
      `Created draft task "${taskTitle.trim()}".`,
      (data) => {
        if (!data?.task) return;
        const created: AdminCurriculumTask = {
          ...data.task,
          version_number: data.version?.version_number ?? 1,
          instructions_md: data.version?.instructions_md ?? taskInstructions,
          steps: [],
          resources: [],
        };
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) =>
              l.id === taskModalLevelId ? { ...l, tasks: [...l.tasks, created] } : l
            ),
          }))
        );
      }
    );
    if (ok) setTaskModalLevelId(null);
  }

  async function handleTaskPublishToggle(taskId: string, nextStatus: "published" | "archived") {
    await runMutation(
      `/api/v1/admin/tasks/${taskId}/publish`,
      "POST",
      { status: nextStatus },
      nextStatus === "published" ? "Task published" : "Task archived",
      `Task is now ${nextStatus}.`,
      () => {
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) => ({
              ...l,
              tasks: l.tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)),
            })),
          }))
        );
      }
    );
  }

  function openStepsModal(task: AdminCurriculumTask) {
    setStepsTask(task);
    setStepsText(task.steps.map((s) => s.title).join("\n"));
  }

  async function handleSaveSteps(e: React.FormEvent) {
    e.preventDefault();
    if (!stepsTask) return;
    const lines = stepsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const ok = await runMutation<{ steps: AdminCurriculumTask["steps"] }>(
      `/api/v1/admin/tasks/${stepsTask.id}/steps`,
      "PUT",
      {
        steps: lines.map((title, idx) => ({
          step_number: idx + 1,
          title,
          is_required: true,
        })),
      },
      "Steps updated",
      `Saved ${lines.length} checklist step(s) for "${stepsTask.title}".`,
      (data) => {
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) => ({
              ...l,
              tasks: l.tasks.map((t) =>
                t.id === stepsTask.id ? { ...t, steps: data.steps ?? [] } : t
              ),
            })),
          }))
        );
      }
    );
    if (ok) setStepsTask(null);
  }

  async function handleAddResource(e: React.FormEvent) {
    e.preventDefault();
    if (!resourceTask) return;
    const ok = await runMutation<{ resource: AdminCurriculumTask["resources"][number] }>(
      `/api/v1/admin/tasks/${resourceTask.id}/resources`,
      "POST",
      {
        title: resTitle.trim(),
        resource_type: resType,
        url: resUrl.trim(),
        sort_order: resourceTask.resources.length,
      },
      "Resource added",
      `Added "${resTitle.trim()}" to "${resourceTask.title}".`,
      (data) => {
        if (!data?.resource) return;
        setDomains((prev) =>
          prev.map((d) => ({
            ...d,
            levels: d.levels.map((l) => ({
              ...l,
              tasks: l.tasks.map((t) =>
                t.id === resourceTask.id ? { ...t, resources: [...t.resources, data.resource] } : t
              ),
            })),
          }))
        );
      }
    );
    if (ok) {
      setResourceTask(null);
      setResTitle("");
      setResUrl("");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-primary)]">
            Curriculum &amp; Domain Studio
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Author domains, levels, learning cards, tasks, steps, and domain manager assignments.
          </p>
        </div>
        {isFullAdmin && (
          <Button variant="primary" onClick={() => setShowCreateDomain(true)}>
            + New domain
          </Button>
        )}
      </div>

      {notice && (
        <Toast variant={notice.variant} title={notice.title} description={notice.description} />
      )}

      {domains.length === 0 ? (
        <EmptyState
          title="No manageable domains"
          description={
            isFullAdmin
              ? "Create your first curriculum domain to get started."
              : "Ask a Training Administrator to assign you as a Domain Manager."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Domain Picker */}
          <div className="flex flex-col gap-2 lg:col-span-4">
            {domains.map((dom) => {
              const active = dom.id === selectedDomain?.id;
              const taskCount = dom.levels.reduce((acc, l) => acc + l.tasks.length, 0);
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setSelectedDomainId(dom.id)}
                  className={`flex w-full items-center justify-between rounded-[12px] border p-4 text-left transition-colors ${
                    active
                      ? "border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-level-1)]"
                      : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/70 hover:bg-[var(--color-bg-surface)]"
                  }`}
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-[var(--color-primary)]">
                      {dom.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      <span className="font-mono">{dom.slug}</span> · {dom.levels.length} levels ·{" "}
                      {taskCount} tasks
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={statusVariant(dom.status)}>{dom.status}</Badge>
                    {dom.is_onboarding && <Badge variant="info">onboarding</Badge>}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Domain Editor */}
          {selectedDomain && (
            <div className="flex flex-col gap-6 lg:col-span-8">
              <Card className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--color-primary)]">
                      {selectedDomain.title}
                    </h2>
                    <p className="text-xs font-mono text-[var(--color-text-secondary)]">
                      Slug: {selectedDomain.slug}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedDomain.status === "published" && (
                      <Link
                        href={
                          selectedDomain.is_onboarding
                            ? "/onboarding"
                            : `/domains/${selectedDomain.slug}`
                        }
                        className="rounded-[6px] border border-[var(--color-border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-bg-subtle)]"
                      >
                        Student preview
                      </Link>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setShowAddLevel(true)}>
                      + Add level
                    </Button>
                  </div>
                </div>

                <form onSubmit={handleSaveDomain} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input
                    label="Domain title"
                    value={domTitle}
                    onChange={(e) => setDomTitle(e.target.value)}
                    required
                  />
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="dom-status" className="text-sm font-medium">
                      Visibility status
                    </label>
                    <select
                      id="dom-status"
                      value={domStatus}
                      onChange={(e) => setDomStatus(e.target.value as PublishStatus)}
                      className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-sm"
                    >
                      <option value="draft">draft</option>
                      <option value="coming_soon">coming_soon</option>
                      <option value="published">published</option>
                      <option value="archived">archived</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <Input
                      label="Description"
                      value={domDesc}
                      onChange={(e) => setDomDesc(e.target.value)}
                    />
                  </div>
                  <Input
                    label="Sort order"
                    type="number"
                    value={domSort}
                    onChange={(e) => setDomSort(e.target.value)}
                  />
                  <div className="flex items-end">
                    <Button type="submit" loading={busy}>
                      Save domain settings
                    </Button>
                  </div>
                </form>

                {isFullAdmin && assignableManagers.length > 0 && (
                  <div className="border-t border-[var(--color-border-subtle)] pt-4">
                    <p className="text-sm font-semibold text-[var(--color-primary)]">
                      Assigned Domain Managers
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {assignableManagers.map((mgr) => {
                        const checked = managerSelection.includes(mgr.id);
                        return (
                          <label
                            key={mgr.id}
                            className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-1.5 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setManagerSelection((prev) =>
                                  e.target.checked
                                    ? [...prev, mgr.id]
                                    : prev.filter((id) => id !== mgr.id)
                                )
                              }
                            />
                            <span>{mgr.full_name || mgr.email}</span>
                          </label>
                        );
                      })}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={busy}
                      onClick={handleSaveManagers}
                      className="mt-3"
                    >
                      Save managers
                    </Button>
                  </div>
                )}
              </Card>

              {/* Levels & Curriculum */}
              {selectedDomain.levels.length === 0 ? (
                <EmptyState
                  title="No levels authored yet"
                  description="Add Level 1 to start authoring learning cards and tasks."
                />
              ) : (
                selectedDomain.levels.map((level) => (
                  <Card key={level.id} className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-[var(--color-primary)]">
                            Level {level.level_number}: {level.title}
                          </h3>
                          <Badge variant={statusVariant(level.status)}>{level.status}</Badge>
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          Unlock rule: {level.unlock_rule}
                          {level.unlock_rule === "min_xp" ? ` (${level.min_domain_xp} XP)` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openNewCard(level.id)}>
                          + Card
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => openNewTask(level.id)}>
                          + Task
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={busy}
                          onClick={() =>
                            handleLevelStatusToggle(
                              level.id,
                              level.status === "published" ? "draft" : "published"
                            )
                          }
                        >
                          {level.status === "published" ? "Unpublish level" : "Publish level"}
                        </Button>
                      </div>
                    </div>

                    {/* Content Cards */}
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                        Content Cards ({level.cards.length})
                      </p>
                      {level.cards.map((card) => (
                        <div
                          key={card.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                        >
                          <div>
                            <span className="font-medium text-[var(--color-primary)]">
                              {card.title}
                            </span>
                            <span className="ml-2 text-xs text-[var(--color-text-secondary)]">
                              ({card.card_type} · {card.estimated_minutes}m)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={statusVariant(card.status)}>{card.status}</Badge>
                            <Button variant="ghost" size="sm" onClick={() => openEditCard(card)}>
                              Edit
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy}
                              onClick={() =>
                                handleCardStatusChange(
                                  card.id,
                                  card.status === "published" ? "archived" : "published"
                                )
                              }
                            >
                              {card.status === "published" ? "Archive" : "Publish"}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Tasks */}
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                        Tasks ({level.tasks.length})
                      </p>
                      {level.tasks.map((task) => (
                        <div
                          key={task.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--color-border-subtle)] px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-[var(--color-primary)]">{task.title}</p>
                            <p className="text-xs text-[var(--color-text-secondary)]">
                              v{task.version_number} · {task.task_type} · {task.evaluation_mode} ·{" "}
                              {task.xp_reward} XP · {task.steps.length} steps ·{" "}
                              {task.resources.length} resources
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={statusVariant(task.status)}>{task.status}</Badge>
                            <Button variant="ghost" size="sm" onClick={() => openEditTask(task)}>
                              Edit
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openStepsModal(task)}>
                              Steps
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setResourceTask(task)}>
                              + Resource
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy}
                              onClick={() =>
                                handleTaskPublishToggle(
                                  task.id,
                                  task.status === "published" ? "archived" : "published"
                                )
                              }
                            >
                              {task.status === "published" ? "Archive" : "Publish"}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Create Domain Modal */}
      <Modal
        open={showCreateDomain}
        onClose={() => setShowCreateDomain(false)}
        title="Create Curriculum Domain"
        description="Domain slugs are permanent URL identifiers (lowercase alphanumeric + hyphens)."
      >
        <form onSubmit={handleCreateDomain} className="flex flex-col gap-3">
          <Input
            label="Domain title"
            value={newDomTitle}
            onChange={(e) => {
              setNewDomTitle(e.target.value);
              if (!newDomSlug) setNewDomSlug(slugify(e.target.value));
            }}
            required
          />
          <Input
            label="Slug"
            value={newDomSlug}
            onChange={(e) => setNewDomSlug(e.target.value)}
            placeholder="distributed-systems"
            required
          />
          <Input
            label="Description"
            value={newDomDesc}
            onChange={(e) => setNewDomDesc(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-dom-status" className="text-sm font-medium">
                Initial status
              </label>
              <select
                id="new-dom-status"
                value={newDomStatus}
                onChange={(e) => setNewDomStatus(e.target.value as PublishStatus)}
                className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] px-3 text-sm"
              >
                <option value="draft">draft</option>
                <option value="coming_soon">coming_soon</option>
                <option value="published">published</option>
              </select>
            </div>
            <Input
              label="Sort order"
              type="number"
              value={newDomSort}
              onChange={(e) => setNewDomSort(e.target.value)}
            />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowCreateDomain(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create domain
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Level Modal */}
      <Modal
        open={showAddLevel}
        onClose={() => setShowAddLevel(false)}
        title={`Add Level to ${selectedDomain?.title ?? "Domain"}`}
      >
        <form onSubmit={handleAddLevel} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Level number"
              type="number"
              min={1}
              value={lvlNumber}
              onChange={(e) => setLvlNumber(e.target.value)}
              required
            />
            <Input
              label="Slug"
              value={lvlSlug}
              onChange={(e) => setLvlSlug(e.target.value)}
              required
            />
          </div>
          <Input
            label="Level title"
            value={lvlTitle}
            onChange={(e) => setLvlTitle(e.target.value)}
            required
          />
          <Input label="Description" value={lvlDesc} onChange={(e) => setLvlDesc(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lvl-unlock-rule" className="text-sm font-medium">
                Unlock rule
              </label>
              <select
                id="lvl-unlock-rule"
                value={lvlUnlockRule}
                onChange={(e) => setLvlUnlockRule(e.target.value as UnlockRule)}
                className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] px-3 text-sm"
              >
                <option value="always_open">always_open</option>
                <option value="previous_level_completed">previous_level_completed</option>
                <option value="min_xp">min_xp</option>
              </select>
            </div>
            {lvlUnlockRule === "min_xp" && (
              <Input
                label="Min domain XP"
                type="number"
                min={0}
                value={lvlMinXp}
                onChange={(e) => setLvlMinXp(e.target.value)}
              />
            )}
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowAddLevel(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create level
            </Button>
          </div>
        </form>
      </Modal>

      {/* Content Card Modal */}
      <Modal
        open={Boolean(cardModalLevelId || editingCard)}
        onClose={() => {
          setCardModalLevelId(null);
          setEditingCard(null);
        }}
        title={editingCard ? "Edit Content Card" : "Create Content Card"}
      >
        <form onSubmit={handleSubmitCard} className="flex flex-col gap-3">
          <Input
            label="Card title"
            value={cardTitle}
            onChange={(e) => {
              setCardTitle(e.target.value);
              if (!editingCard && !cardSlug) setCardSlug(slugify(e.target.value));
            }}
            required
          />
          {!editingCard && (
            <>
              <Input
                label="Slug"
                value={cardSlug}
                onChange={(e) => setCardSlug(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="card-type" className="text-sm font-medium">
                    Card type
                  </label>
                  <select
                    id="card-type"
                    value={cardType}
                    onChange={(e) => setCardType(e.target.value as CardType)}
                    className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] px-3 text-sm"
                  >
                    <option value="explanation">explanation</option>
                    <option value="tutorial">tutorial</option>
                    <option value="reference">reference</option>
                    <option value="video">video</option>
                    <option value="code_example">code_example</option>
                  </select>
                </div>
                <Input
                  label="Est. minutes"
                  type="number"
                  min={1}
                  value={cardMinutes}
                  onChange={(e) => setCardMinutes(e.target.value)}
                />
              </div>
            </>
          )}
          <Input
            label="Summary"
            value={cardSummary}
            onChange={(e) => setCardSummary(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="card-body-mdx" className="text-sm font-medium">
              Content (Markdown / MDX)
            </label>
            <textarea
              id="card-body-mdx"
              rows={5}
              value={cardBody}
              onChange={(e) => setCardBody(e.target.value)}
              required
              className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-2.5 text-sm"
            />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCardModalLevelId(null);
                setEditingCard(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {editingCard ? "Save card" : "Create card"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Task Modal */}
      <Modal
        open={Boolean(taskModalLevelId || editingTask)}
        onClose={() => {
          setTaskModalLevelId(null);
          setEditingTask(null);
        }}
        title={
          editingTask
            ? `Edit Task (${editingTask.status === "published" ? "creates new version" : "draft"})`
            : "Create Task"
        }
      >
        <form onSubmit={handleSubmitTask} className="flex flex-col gap-3">
          <Input
            label="Task title"
            value={taskTitle}
            onChange={(e) => {
              setTaskTitle(e.target.value);
              if (!editingTask && !taskSlug) setTaskSlug(slugify(e.target.value));
            }}
            required
          />
          {!editingTask && (
            <>
              <Input
                label="Slug"
                value={taskSlug}
                onChange={(e) => setTaskSlug(e.target.value)}
                required
              />
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="task-type" className="text-xs font-medium">
                    Type
                  </label>
                  <select
                    id="task-type"
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as TaskType)}
                    className="h-9 rounded-[6px] border border-[var(--color-border-subtle)] px-2 text-xs"
                  >
                    <option value="reading">reading</option>
                    <option value="quiz">quiz</option>
                    <option value="github_task">github_task</option>
                    <option value="code_challenge">code_challenge</option>
                    <option value="project">project</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="task-eval" className="text-xs font-medium">
                    Eval
                  </label>
                  <select
                    id="task-eval"
                    value={taskEvalMode}
                    onChange={(e) => setTaskEvalMode(e.target.value as EvalMode)}
                    className="h-9 rounded-[6px] border border-[var(--color-border-subtle)] px-2 text-xs"
                  >
                    <option value="auto">auto</option>
                    <option value="manual">manual</option>
                    <option value="hybrid">hybrid</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="task-fmt" className="text-xs font-medium">
                    Format
                  </label>
                  <select
                    id="task-fmt"
                    value={taskSubFormat}
                    onChange={(e) => setTaskSubFormat(e.target.value as SubmissionFormat)}
                    className="h-9 rounded-[6px] border border-[var(--color-border-subtle)] px-2 text-xs"
                  >
                    <option value="none">none</option>
                    <option value="text">text</option>
                    <option value="github_url">github_url</option>
                    <option value="file_upload">file_upload</option>
                    <option value="url_and_notes">url_and_notes</option>
                  </select>
                </div>
              </div>
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="XP reward"
              type="number"
              min={0}
              value={taskXp}
              onChange={(e) => setTaskXp(e.target.value)}
              required
            />
            {!editingTask && (
              <Input
                label="First Blood bonus XP"
                type="number"
                min={0}
                value={taskFirstBloodXp}
                onChange={(e) => setTaskFirstBloodXp(e.target.value)}
              />
            )}
          </div>
          {!editingTask && (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={taskFirstBloodEligible}
                onChange={(e) => setTaskFirstBloodEligible(e.target.checked)}
              />
              <span>Eligible for First Blood bonus</span>
            </label>
          )}
          <Input
            label="Summary"
            value={taskSummary}
            onChange={(e) => setTaskSummary(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="task-instructions" className="text-sm font-medium">
              Instructions (Markdown)
            </label>
            <textarea
              id="task-instructions"
              rows={4}
              value={taskInstructions}
              onChange={(e) => setTaskInstructions(e.target.value)}
              required
              className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-2.5 text-sm"
            />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setTaskModalLevelId(null);
                setEditingTask(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {editingTask ? "Save task" : "Create task"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Task Steps Modal */}
      <Modal
        open={Boolean(stepsTask)}
        onClose={() => setStepsTask(null)}
        title={`Edit Steps: ${stepsTask?.title ?? ""}`}
        description="Enter one checklist step per line."
      >
        <form onSubmit={handleSaveSteps} className="flex flex-col gap-3">
          <textarea
            rows={5}
            aria-label="Task steps"
            value={stepsText}
            onChange={(e) => setStepsText(e.target.value)}
            placeholder={"Step 1 title\nStep 2 title"}
            className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-2.5 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setStepsTask(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save steps
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Task Resource Modal */}
      <Modal
        open={Boolean(resourceTask)}
        onClose={() => setResourceTask(null)}
        title={`Add Resource: ${resourceTask?.title ?? ""}`}
      >
        <form onSubmit={handleAddResource} className="flex flex-col gap-3">
          <Input
            label="Resource title"
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="res-type" className="text-sm font-medium">
              Resource type
            </label>
            <select
              id="res-type"
              value={resType}
              onChange={(e) => setResType(e.target.value as ResourceType)}
              className="h-10 rounded-[6px] border border-[var(--color-border-subtle)] px-3 text-sm"
            >
              <option value="doc">doc</option>
              <option value="video">video</option>
              <option value="repo">repo</option>
              <option value="article">article</option>
              <option value="tool">tool</option>
            </select>
          </div>
          <Input
            label="URL"
            type="url"
            value={resUrl}
            onChange={(e) => setResUrl(e.target.value)}
            placeholder="https://docs.example.com"
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setResourceTask(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Add resource
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
