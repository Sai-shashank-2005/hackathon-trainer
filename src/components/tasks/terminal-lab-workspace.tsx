"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Circle,
  Flame,
  GitBranch,
  HelpCircle,
  RotateCcw,
  Send,
  Terminal as TerminalIcon,
} from "lucide-react";
import { Badge, Button, Card, ProgressBar, Toast } from "@/components/ui";
import {
  executeLabCommand,
  getLabDefinition,
  getObjectiveProgress,
  type LabState,
  type TerminalEntry,
} from "@/modules/terminal";

interface TerminalLogLine {
  id: number;
  kind: "command" | TerminalEntry["kind"];
  prompt?: string;
  text: string;
}

export interface TerminalLabWorkspaceProps {
  taskId: string;
  labId: string;
  instructionsMd: string;
  objectivesMd: string | null;
  completionCriteriaMd: string | null;
  hintsMd: string | null;
  xpReward: number;
  unlocked: boolean;
  isCompleted: boolean;
  firstBloodInfo: {
    eligible: boolean;
    bonus_xp: number;
    claimed: boolean;
    winner: { username: string | null; full_name: string | null } | null;
  };
  leftExtra?: React.ReactNode;
}

const COMMON_COMMANDS = [
  "help",
  "hint",
  "clear",
  "ls -la",
  "pwd",
  "cat ",
  "git init",
  "git status",
  "git add ",
  'git commit -m "',
  "git log --oneline",
  "git branch",
  "git checkout -b ",
  "git fetch origin",
  "git merge origin/main",
  "git rebase origin/main",
  "git push -u origin ",
  'gh pr create --title "',
  "gh pr diff 14",
  'gh pr review 14 --comment -b "',
  'gh issue create --title "',
  "gh run list",
  "npm test",
  "resolve ",
];

export function TerminalLabWorkspace({
  taskId,
  labId,
  instructionsMd,
  objectivesMd,
  completionCriteriaMd,
  hintsMd,
  xpReward,
  unlocked,
  isCompleted,
  firstBloodInfo,
  leftExtra,
}: TerminalLabWorkspaceProps) {
  const router = useRouter();
  const lab = React.useMemo(() => getLabDefinition(labId), [labId]);

  const [labState, setLabState] = React.useState<LabState>(() =>
    lab ? lab.createInitialState() : ({} as LabState)
  );
  const [logs, setLogs] = React.useState<TerminalLogLine[]>(() =>
    lab
      ? [
          { id: 1, kind: "info", text: lab.welcomeBanner },
          {
            id: 2,
            kind: "info",
            text: "Type 'help' for commands or 'hint' for the next objective.",
          },
        ]
      : []
  );
  const [commandHistory, setCommandHistory] = React.useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = React.useState<number>(-1);
  const [input, setInput] = React.useState("");
  const [showHint, setShowHint] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedSuccess, setSubmittedSuccess] = React.useState(isCompleted);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  const lineIdRef = React.useRef(10);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setSubmittedSuccess(isCompleted);
  }, [isCompleted]);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  if (!lab) {
    return (
      <Card>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Terminal lab configuration &ldquo;{labId}&rdquo; was not found.
        </p>
      </Card>
    );
  }

  const progress = getObjectiveProgress(labId, labState);
  const branchLabel = labState.gitInitialized
    ? `${labState.currentBranch}${labState.mergeInProgress ? "|MERGING" : ""}`
    : "no-git";
  const promptLabel = `dev@devquest:~/${labState.repoName} (${branchLabel})$`;

  function runCommand(raw: string) {
    if (!unlocked) return;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const currentPrompt = promptLabel;
    const result = executeLabCommand(labState, trimmed);

    setCommandHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);
    setInput("");

    if (result.clear) {
      setLabState(result.nextState);
      setLogs([]);
      return;
    }

    const prevCompleted = new Set(
      getObjectiveProgress(labId, labState)
        .items.filter((i) => i.completed)
        .map((i) => i.id)
    );
    const nextProgress = getObjectiveProgress(labId, result.nextState);
    const newlyUnlocked = nextProgress.items.filter(
      (item) => item.completed && !prevCompleted.has(item.id)
    );

    const additions: TerminalLogLine[] = [
      { id: ++lineIdRef.current, kind: "command", prompt: currentPrompt, text: trimmed },
      ...result.entries.map((entry) => ({
        id: ++lineIdRef.current,
        kind: entry.kind,
        text: entry.text,
      })),
      ...newlyUnlocked.map((obj) => ({
        id: ++lineIdRef.current,
        kind: "success" as const,
        text: `[Objective Passed] ${obj.label}`,
      })),
    ];

    setLabState(result.nextState);
    setLogs((prev) => [...prev, ...additions]);
  }

  function handleResetLab() {
    if (!lab) return;
    setLabState(lab.createInitialState());
    setCommandHistory([]);
    setHistoryIndex(-1);
    setInput("");
    setNotice(null);
    setLogs([
      { id: ++lineIdRef.current, kind: "info", text: "Lab environment reset." },
      { id: ++lineIdRef.current, kind: "info", text: lab.welcomeBanner },
    ]);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIdx =
        historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setInput(commandHistory[nextIdx] ?? "");
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex === -1) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx >= commandHistory.length) {
        setHistoryIndex(-1);
        setInput("");
      } else {
        setHistoryIndex(nextIdx);
        setInput(commandHistory[nextIdx] ?? "");
      }
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const val = input;
      if (!val) return;
      const fileMatch = Object.keys(labState.files).find((f) => {
        const lastWord = val.split(/\s+/).pop() ?? "";
        return lastWord.length > 0 && f.startsWith(lastWord);
      });
      if (fileMatch) {
        const parts = val.split(/\s+/);
        parts[parts.length - 1] = fileMatch;
        setInput(parts.join(" "));
        return;
      }
      const cmdMatch = COMMON_COMMANDS.find((c) => c.startsWith(val));
      if (cmdMatch) {
        setInput(cmdMatch);
      }
    }
  }

  async function handleCompleteLab() {
    if (!unlocked || !progress.allPassed || submitting || submittedSuccess) return;
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/v1/tasks/${taskId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          payload: {
            terminal_commands: commandHistory,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Verification failed",
          description: json?.error?.message || "Complete all lab objectives and try again.",
        });
        return;
      }

      const autoEval = json?.data?.evaluation as
        { xp_awarded?: number; first_blood_awarded?: number } | null | undefined;
      setSubmittedSuccess(true);
      setNotice({
        variant: "success",
        title: "Practical lab completed!",
        description: `Earned ${autoEval?.xp_awarded ?? xpReward} XP${
          autoEval?.first_blood_awarded ? ` + ${autoEval.first_blood_awarded} First Blood XP` : ""
        }.`,
      });
      router.refresh();
    } catch {
      setNotice({
        variant: "error",
        title: "Network error",
        description: "Unable to verify your terminal session right now.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left pane: TryHackMe-style briefing + live objective checklist */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        {firstBloodInfo.eligible && (
          <Card className="flex items-center justify-between gap-3 border-[var(--color-accent)]/50 bg-[var(--color-bg-subtle)]">
            <div className="flex items-center gap-2.5">
              <Flame
                className="h-5 w-5 shrink-0 text-[var(--color-action-primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--color-primary)]">
                  First Blood Bonus (+{firstBloodInfo.bonus_xp} XP)
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {firstBloodInfo.claimed
                    ? `Claimed by ${
                        firstBloodInfo.winner?.full_name ||
                        firstBloodInfo.winner?.username ||
                        "a student"
                      }`
                    : "Unclaimed — first to pass the lab wins!"}
                </p>
              </div>
            </div>
            <Badge variant={firstBloodInfo.claimed ? "neutral" : "first-blood"}>
              {firstBloodInfo.claimed ? "Claimed" : "Open"}
            </Badge>
          </Card>
        )}

        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-primary)]">Lab Briefing</h2>
            <Badge variant="info">Practical Lab</Badge>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-primary)]">
            {instructionsMd}
          </p>

          {objectivesMd && (
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                Key Takeaways
              </h3>
              <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
                {objectivesMd}
              </p>
            </div>
          )}

          {completionCriteriaMd && (
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                Completion Criteria
              </h3>
              <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
                {completionCriteriaMd}
              </p>
            </div>
          )}

          {hintsMd && (
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showHint ? "Hide hint" : "Need a hint?"}</span>
              </button>
              {showHint && (
                <p className="mt-2 rounded-[6px] bg-[var(--color-bg-canvas)] p-2.5 text-xs text-[var(--color-text-secondary)]">
                  {hintsMd}
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--color-primary)]">
              Terminal Objectives
            </h2>
            <Badge variant={progress.allPassed || submittedSuccess ? "success" : "neutral"}>
              {submittedSuccess
                ? `${progress.totalCount} / ${progress.totalCount} verified`
                : `${progress.completedCount} / ${progress.totalCount} passed`}
            </Badge>
          </div>

          <ProgressBar
            value={submittedSuccess ? progress.totalCount : progress.completedCount}
            max={Math.max(progress.totalCount, 1)}
            label="Terminal lab objective progress"
          />

          <ul className="flex flex-col gap-2">
            {progress.items.map((obj) => {
              const done = obj.completed || submittedSuccess;
              return (
                <li
                  key={obj.id}
                  className={`flex items-start gap-2.5 rounded-[8px] border p-2.5 text-xs ${
                    done
                      ? "border-[var(--color-success-fg)]/30 bg-[var(--color-success-bg)]/40 text-[var(--color-primary)]"
                      : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]"
                  }`}
                >
                  {done ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success-fg)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className={done ? "font-medium" : ""}>{obj.label}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        {leftExtra}
      </div>

      {/* Right pane: Interactive Mini Terminal beside the task */}
      <div className="flex flex-col gap-4 lg:col-span-7">
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          {notice && (
            <Toast variant={notice.variant} title={notice.title} description={notice.description} />
          )}

          <div
            className="flex flex-col overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[#070a10] text-slate-100 shadow-[var(--shadow-level-2)]"
            onClick={() => inputRef.current?.focus()}
          >
            {/* Terminal Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] bg-[#0e1420] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <TerminalIcon className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span className="font-mono text-xs font-semibold text-slate-200">
                  {labState.repoName} — Interactive Lab Terminal
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                  <GitBranch className="h-3 w-3" aria-hidden="true" />
                  {branchLabel}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleResetLab();
                  }}
                  disabled={!unlocked}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Output Log */}
            <div
              ref={scrollRef}
              className="min-h-[340px] max-h-[460px] overflow-y-auto px-4 py-3 font-mono text-xs leading-relaxed sm:text-[13px]"
            >
              {logs.map((line) => {
                if (line.kind === "command") {
                  return (
                    <div key={line.id} className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="text-emerald-400">{line.prompt}</span>
                      <span className="text-white">{line.text}</span>
                    </div>
                  );
                }
                const colorClass =
                  line.kind === "stderr"
                    ? "text-rose-400"
                    : line.kind === "success"
                      ? "text-emerald-300"
                      : line.kind === "info"
                        ? "text-sky-300"
                        : "text-slate-300";
                return (
                  <pre
                    key={line.id}
                    className={`whitespace-pre-wrap break-words font-mono ${colorClass}`}
                  >
                    {line.text}
                  </pre>
                );
              })}
            </div>

            {/* Active Command Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCommand(input);
              }}
              className="flex items-center gap-2 border-t border-[var(--color-border-subtle)] bg-[#0b101b] px-4 py-2.5"
            >
              <label htmlFor="mini-terminal-input" className="sr-only">
                Terminal command input
              </label>
              <span className="shrink-0 font-mono text-xs text-emerald-400 sm:text-[13px]">$</span>
              <input
                ref={inputRef}
                id="mini-terminal-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!unlocked}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  unlocked
                    ? "Type a command (e.g. git status, help, hint)..."
                    : "Unlock previous level to activate terminal"
                }
                className="w-full bg-transparent font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none sm:text-[13px]"
              />
              <button
                type="submit"
                disabled={!unlocked || !input.trim()}
                className="shrink-0 rounded bg-emerald-600 px-2.5 py-1 font-mono text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                Run
              </button>
            </form>

            {/* Quick Helper Commands */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-subtle)]/70 bg-[#070a10] px-4 py-2">
              <span className="mr-1 text-[11px] font-medium text-slate-400">Quick run:</span>
              {["git status", "ls -la", "hint", "help"].map((quickCmd) => (
                <button
                  key={quickCmd}
                  type="button"
                  disabled={!unlocked}
                  onClick={(e) => {
                    e.stopPropagation();
                    runCommand(quickCmd);
                  }}
                  className="rounded border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-40"
                >
                  {quickCmd}
                </button>
              ))}
            </div>
          </div>

          {/* Complete & Claim XP Footer */}
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-[var(--color-primary)]">
                {submittedSuccess
                  ? "Task completed and verified"
                  : progress.allPassed
                    ? "All terminal objectives passed!"
                    : `Complete all ${progress.totalCount} terminal objectives to unlock XP`}
              </span>
              <span className="text-xs text-[var(--color-text-secondary)]">
                {submittedSuccess
                  ? "You can continue experimenting in the sandbox terminal above."
                  : "Commands are verified automatically on the server when you complete the lab."}
              </span>
            </div>

            {submittedSuccess ? (
              <Badge variant="success" className="px-3 py-1.5 text-xs">
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Completed ({xpReward} XP)
              </Badge>
            ) : (
              <Button
                type="button"
                variant="primary"
                loading={submitting}
                disabled={!unlocked || !progress.allPassed}
                onClick={handleCompleteLab}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Complete Task &amp; Claim {xpReward} XP</span>
              </Button>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
