import { useEffect, useRef, useState } from "react";
import {
  Columns2,
  CornerDownLeft,
  ListVideo,
  PanelLeft,
  PanelRight,
  Pencil,
  RadioTower,
  Zap,
} from "lucide-react";
import { useStore, visibleSplitId } from "../store";
import {
  broadcastToTerminals,
  getTerminal,
  sendMacro,
} from "../lib/terminalRegistry";
import type { Session } from "../lib/types";
import { cn } from "../lib/utils";
import { QuickCommandsModal } from "./QuickCommandsModal";
import { MacrosModal } from "./MacrosModal";

/** Protocols that present a terminal the dock can type into. */
const TERMINAL_PROTOCOLS = ["ssh", "serial", "local", "telnet"];

const isTerminal = (s: Session | undefined): s is Session =>
  !!s && TERMINAL_PROTOCOLS.includes(s.protocol);

/**
 * Where the dock sends. The pane choices only mean something while two
 * terminals sit side by side; otherwise anything but "all" is simply the one
 * terminal on screen.
 */
type SendTarget = "left" | "right" | "both" | "all";

/**
 * Bottom dock under the workspace: XShell-style quick command chips plus a
 * compose bar. Both send to the terminal on screen — in a split view to the
 * left pane, the right one or both — or to every connected terminal session.
 */
export function BottomDock() {
  const sessions = useStore((s) => s.sessions);
  const activeId = useStore((s) => s.activeSessionId);
  const splitId = useStore(visibleSplitId);
  const quickCommands = useStore((s) => s.quickCommands);
  const macros = useStore((s) => s.macros);

  const [text, setText] = useState("");
  const [target, setTarget] = useState<SendTarget>("left");
  const [manageOpen, setManageOpen] = useState(false);
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const terminalSessions = sessions.filter(isTerminal);
  const connectedIds = terminalSessions
    .filter((s) => s.status === "connected")
    .map((s) => s.id);
  const left = sessions.find((s) => s.id === activeId);
  const right = sessions.find((s) => s.id === splitId);
  const paired = isTerminal(left) && isTerminal(right);
  const broadcast = target === "all";

  // The terminals on screen that the choice covers. Macros never fan out to
  // every session, so under "all" they still go to the left pane.
  const panes = !paired
    ? [left, right].filter(isTerminal)
    : target === "both"
      ? [left, right]
      : [target === "right" ? right : left];
  const livePanes = panes.filter((s) => s.status === "connected");
  const paneIds = livePanes.map((s) => s.id);
  const targetIds = broadcast ? connectedIds : paneIds;

  /** The same panes in words, for tooltips and the compose placeholder. */
  const describePanes = () => {
    if (!splitId || panes.length === 0) return "the active terminal";
    if (livePanes.length === 2) return "both panes";
    const one = livePanes[0] ?? panes[0];
    const side = one.id === splitId ? "right" : "left";
    // "both" with one side down reaches just the other: say so.
    const only = panes.length === 2 ? " only" : "";
    return `the ${side} pane (${one.title})${only}`;
  };
  const paneWhere = describePanes();

  // Ctrl+K focuses the compose bar from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A choice of pane belongs to the split it was made in: the next split starts
  // on the left again rather than sending to a host nobody picked.
  useEffect(() => {
    setTarget((t) => (t === "all" ? t : "left"));
  }, [splitId]);

  if (terminalSessions.length === 0) return null;

  const canSend = targetIds.length > 0;

  const placeholder = () => {
    if (broadcast) {
      const n = connectedIds.length;
      return `broadcast to ${n} connected session${n === 1 ? "" : "s"}…`;
    }
    if (splitId && panes.length > 0 && !canSend) {
      return panes.length === 2
        ? "neither pane is connected"
        : `${paneWhere} isn't connected`;
    }
    return `compose a command — enter sends to ${paneWhere} (ctrl+k)`;
  };

  const deliver = (command: string) => {
    broadcastToTerminals(targetIds, command + "\r");
    // One recipient: hand it the keyboard, to carry on where the output is.
    if (!broadcast && targetIds.length === 1) getTerminal(targetIds[0])?.focus();
  };

  const sendCompose = () => {
    const line = text.trim();
    if (!line || !canSend) return;
    deliver(text);
    setHistory((h) => [line, ...h.filter((x) => x !== line)].slice(0, 100));
    setHistIdx(-1);
    setText("");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      sendCompose();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(histIdx + 1, history.length - 1);
      if (history[next]) {
        setHistIdx(next);
        setText(history[next]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = histIdx - 1;
      setHistIdx(Math.max(next, -1));
      setText(next >= 0 ? history[next] : "");
    }
  };

  return (
    <div className="shrink-0 border-t border-edge bg-bg-panel effect-surface">
      <div className="flex flex-wrap items-center gap-1 px-2 pt-1.5">
        <Zap size={11} className="mx-1 shrink-0 text-ink-dim" />
        {quickCommands.map((q) => (
          <button
            key={q.id}
            disabled={!canSend}
            onClick={(e) => {
              if (e.altKey) {
                setText(q.command);
                inputRef.current?.focus();
              } else {
                deliver(q.command);
              }
            }}
            className="rounded border border-edge bg-bg-elev px-2 py-0.5 font-mono text-[11px] text-ink-mid transition hover:border-accent/50 hover:text-ink-hi active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
            title={`${q.command}\nclick: send to ${broadcast ? "every connected terminal" : paneWhere} · alt+click: edit before sending`}
          >
            {q.label}
          </button>
        ))}
        {quickCommands.length === 0 && (
          <span className="font-mono text-[10.5px] text-ink-dim">
            quick commands — one click sends to the terminal
          </span>
        )}
        <button
          onClick={() => setManageOpen(true)}
          className="rounded p-1 text-ink-dim transition hover:bg-bg-hover hover:text-ink-hi"
          title="Manage quick commands"
        >
          <Pencil size={11} />
        </button>
      </div>

      {/* Macros sit on their own row: a chip here replays several commands, so
          mixing them in with the one-shot quick commands would be a trap. */}
      <div className="flex flex-wrap items-center gap-1 px-2 pt-1">
        <ListVideo size={11} className="mx-1 shrink-0 text-ink-dim" />
        {macros.map((m) => (
          <button
            key={m.id}
            disabled={paneIds.length === 0}
            onClick={() => paneIds.forEach((id) => sendMacro(id, m.steps))}
            className="rounded border border-edge bg-bg-elev px-2 py-0.5 font-mono text-[11px] text-ink-mid transition hover:border-accent/50 hover:text-ink-hi active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
            title={`${m.steps.length} step${m.steps.length === 1 ? "" : "s"}:\n${m.steps.join("\n")}\n\nreplays into ${paneWhere}`}
          >
            {m.label}
            <span className="ml-1.5 text-ink-dim">{m.steps.length}</span>
          </button>
        ))}
        {macros.length === 0 && (
          <span className="font-mono text-[10.5px] text-ink-dim">
            macros — record a command sequence from a terminal's toolbar
          </span>
        )}
        <button
          onClick={() => setMacrosOpen(true)}
          className="rounded p-1 text-ink-dim transition hover:bg-bg-hover hover:text-ink-hi"
          title="Manage macros"
        >
          <Pencil size={11} />
        </button>
      </div>

      <div className="flex items-center gap-2 px-2 py-1.5">
        {paired ? (
          <div
            role="group"
            aria-label="Send to"
            className="flex shrink-0 divide-x divide-edge overflow-hidden rounded-md border border-edge"
          >
            {(
              [
                ["left", PanelLeft, "left", `Send to the left pane — ${left.title}`],
                ["right", PanelRight, "right", `Send to the right pane — ${right.title}`],
                ["both", Columns2, "both", `Send to both panes — ${left.title} + ${right.title}`],
                ["all", RadioTower, `all ${connectedIds.length}`, "Send to every connected terminal"],
              ] as const
            ).map(([value, Icon, label, title]) => (
              <button
                key={value}
                onClick={() => setTarget(value)}
                aria-pressed={target === value}
                className={cn(
                  "flex items-center gap-1.5 px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider transition",
                  target !== value
                    ? "text-ink-dim hover:bg-bg-hover hover:text-ink-mid"
                    : value === "both" || value === "all"
                      ? "bg-warn/10 text-warn"
                      : "bg-accent/15 text-accent"
                )}
                title={title}
              >
                <Icon size={12} />
                {label}
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => setTarget(broadcast ? "left" : "all")}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider transition active:scale-[0.97]",
              broadcast
                ? "border-warn/50 bg-warn/10 text-warn"
                : "border-edge text-ink-dim hover:border-edge-bright hover:text-ink-mid"
            )}
            title={
              broadcast
                ? "Broadcast ON — sends to every connected terminal"
                : `Broadcast OFF — sends to ${paneWhere} only`
            }
          >
            <RadioTower size={12} />
            {broadcast ? `all ${connectedIds.length}` : "active"}
          </button>
        )}
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder()}
          className="min-w-0 flex-1 rounded-md border border-edge bg-bg-inset px-3 py-1.5 font-mono text-[12.5px] text-ink-hi outline-none transition placeholder:text-ink-dim focus:border-accent/60"
        />
        <button
          onClick={sendCompose}
          disabled={!canSend || !text.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition hover:bg-accent-hover active:scale-[0.97] disabled:pointer-events-none disabled:opacity-30"
        >
          <CornerDownLeft size={13} />
          Send
        </button>
      </div>

      {manageOpen && <QuickCommandsModal onClose={() => setManageOpen(false)} />}
      {macrosOpen && (
        <MacrosModal
          onClose={() => setMacrosOpen(false)}
          runTargets={paneIds}
          runWhere={paneWhere}
        />
      )}
    </div>
  );
}
