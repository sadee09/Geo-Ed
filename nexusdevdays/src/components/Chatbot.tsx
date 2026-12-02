"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { answer, type ChatAnswer } from "@/lib/chatbot/respond";

type Msg =
  | { role: "user"; text: string; id: string }
  | {
      role: "assistant";
      id: string;
      streaming: string;
      full: ChatAnswer | null;
    };

const STARTER_PROMPTS = [
  "Where are student barriers highest?",
  "How are SpEd students doing in Orleans?",
  "Which districts are improving the most?",
  "Where should we invest in new schools?",
];

export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>(() => [
    {
      role: "assistant",
      id: "intro",
      streaming:
        "Hi, I'm the Louisiana schools data assistant.",
      full: {
        body:
          "Hi, I'm the Louisiana schools data assistant.\n\nTry one of the suggestions below or ask anything in plain English.",
        citations: [],
        followups: STARTER_PROMPTS.map((p) => ({ label: p, query: p })),
      },
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open]);

  // Open with Cmd/Ctrl + K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const send = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q || busy) return;

      // Special navigation tokens from followups
      if (q.startsWith("__nav:")) {
        const url = q.slice("__nav:".length);
        window.location.href = url;
        return;
      }

      const userId = `u-${Date.now()}`;
      const asstId = `a-${Date.now()}`;
      setMessages((m) => [
        ...m,
        { role: "user", text: q, id: userId },
        { role: "assistant", id: asstId, streaming: "", full: null },
      ]);
      setInput("");
      setBusy(true);

      try {
        const result = await answer(q);
        // Type-out streaming effect (cheap, no API).
        await streamInto(asstId, result, setMessages);
      } catch (err) {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === asstId && msg.role === "assistant"
              ? {
                  ...msg,
                  streaming:
                    "Something went wrong reading the local data. Please refresh.",
                  full: {
                    body:
                      "Something went wrong reading the local data. Please refresh.",
                    citations: [],
                    followups: [],
                  },
                }
              : msg
          )
        );
        console.error(err);
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
    },
    [busy]
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className={`fixed bottom-5 right-5 z-[1000] flex h-12 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white shadow-lg shadow-slate-900/30 transition hover:bg-slate-800 ${
          open ? "scale-95" : ""
        }`}
        aria-label={open ? "Close chat" : "Ask the data"}
      >
        <SparkIcon />
        Ask the data
        <span className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider opacity-80 sm:inline">
          ⌘K
        </span>
      </button>

      {/* Panel */}
      <div
        className={`fixed bottom-20 right-5 z-[1001] flex w-[min(440px,calc(100vw-2rem))] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 transition-all duration-200 ${
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-3 opacity-0"
        }`}
        style={{ maxHeight: "calc(100vh - 6rem)" }}
        role="dialog"
        aria-label="Data assistant"
      >
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white">
              <SparkIcon />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Data Assistant
              </p>
              <p className="text-[10px] text-slate-500">
                Local Data · Cites Sources
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-4"
          style={{ minHeight: 200 }}
        >
          <div className="space-y-3">
            {messages.map((m) => (
              <MessageBubble key={m.id} m={m} onAction={send} />
            ))}
            {busy && messages[messages.length - 1]?.role === "assistant" && (
              <div className="px-3 text-[11px] text-slate-400">…thinking</div>
            )}
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="border-t border-slate-200 bg-slate-50/60 p-3"
        >
          <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 focus-within:border-slate-400">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder='Try: "Where should we invest in schools?"'
              className="max-h-32 flex-1 resize-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-40"
            >
              Ask
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400">
            Press Esc to close,
            ⌘K to toggle.
          </p>
        </form>
      </div>
    </>
  );
}

function MessageBubble({
  m,
  onAction,
}: {
  m: Msg;
  onAction: (q: string) => void;
}) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-3 py-2 text-sm text-white">
          {m.text}
        </div>
      </div>
    );
  }
  const body = m.full?.body ?? m.streaming;
  const citations = m.full?.citations ?? [];
  const followups = m.full?.followups ?? [];
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800">
        <div className="prose prose-slate prose-sm max-w-none whitespace-pre-wrap text-sm">
          <Markdown text={body} />
        </div>
        {m.full && citations.length > 0 && (
          <div className="mt-2 border-t border-slate-100 pt-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Sources
            </p>
            <ul className="mt-1 space-y-0.5">
              {citations.map((c, i) => (
                <li key={i}>
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-indigo-600 hover:underline"
                  >
                    {c.label} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {m.full && followups.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {followups.map((f, i) => (
              <button
                key={i}
                onClick={() => onAction(f.query)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function SparkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M12 3v3" />
      <path d="M12 18v3" />
      <path d="M3 12h3" />
      <path d="M18 12h3" />
      <path d="M5.5 5.5l2 2" />
      <path d="M16.5 16.5l2 2" />
      <path d="M5.5 18.5l2-2" />
      <path d="M16.5 7.5l2-2" />
    </svg>
  );
}

/**
 * Stream the answer body characters into the assistant message.
 * No external service — purely for a conversational feel.
 */
async function streamInto(
  id: string,
  result: ChatAnswer,
  setMessages: React.Dispatch<React.SetStateAction<Msg[]>>
) {
  const body = result.body;
  const total = body.length;
  // Tune speed: ~3-6 chars per tick, ~12ms tick → completes in <1s for typical answer.
  const chunk = Math.max(6, Math.ceil(total / 80));
  let i = 0;
  while (i < total) {
    i = Math.min(total, i + chunk);
    const slice = body.slice(0, i);
    setMessages((m) =>
      m.map((msg) =>
        msg.id === id && msg.role === "assistant"
          ? { ...msg, streaming: slice }
          : msg
      )
    );
    await new Promise((r) => setTimeout(r, 12));
  }
  // Reveal citations + followups by setting `full`.
  setMessages((m) =>
    m.map((msg) =>
      msg.id === id && msg.role === "assistant"
        ? { ...msg, streaming: body, full: result }
        : msg
    )
  );
}

/**
 * Tiny markdown renderer — supports the subset we use:
 * headings, bold (**), italics (*), lists, blockquotes, line breaks, code, tables.
 * Avoids pulling react-markdown into the bundle.
 */
function Markdown({ text }: { text: string }) {
  const html = renderMarkdown(text);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderInline(s: string): string {
  let out = escapeHtml(s);
  // bold
  out = out.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  // italics (underscores or single asterisks)
  out = out.replace(/(^|\W)_([^_]+)_(?=\W|$)/g, "$1<em>$2</em>");
  out = out.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
  // inline code
  out = out.replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1 py-0.5 text-[12px]">$1</code>');
  return out;
}

function renderMarkdown(src: string): string {
  const lines = src.split("\n");
  const out: string[] = [];
  let inList = false;
  let inTable = false;
  let tableHeader: string[] = [];

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
      tableHeader = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Table detection
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (!inTable) {
        // Need to look ahead for separator row
        const next = lines[i + 1]?.trim();
        if (next && /^\|[\s:|-]+\|$/.test(next)) {
          inTable = true;
          tableHeader = cells;
          out.push(
            `<table class="my-1 w-full border-collapse text-[12px]"><thead><tr>` +
              cells
                .map(
                  (c) =>
                    `<th class="border-b border-slate-200 px-2 py-1 text-left font-semibold">${renderInline(
                      c
                    )}</th>`
                )
                .join("") +
              `</tr></thead><tbody>`
          );
          i++; // skip separator
          continue;
        }
      } else {
        out.push(
          `<tr>` +
            cells
              .map(
                (c) =>
                  `<td class="border-b border-slate-100 px-2 py-1 align-top">${renderInline(
                    c
                  )}</td>`
              )
              .join("") +
            `</tr>`
        );
        continue;
      }
    } else {
      closeTable();
    }

    if (!trimmed) {
      closeList();
      out.push("");
      continue;
    }

    // Headings
    const h = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 2, 6); // shrink: ### → h5
      const tag = `h${level}`;
      const cls =
        level === 3
          ? "text-base font-semibold text-slate-900 mt-2 mb-1"
          : level === 4
          ? "text-sm font-semibold text-slate-900 mt-2 mb-1"
          : "text-sm font-semibold text-slate-900 mt-1 mb-0.5";
      out.push(`<${tag} class="${cls}">${renderInline(h[2])}</${tag}>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      closeList();
      out.push(
        `<blockquote class="my-1 border-l-2 border-slate-300 pl-2 text-[12px] italic text-slate-600">${renderInline(
          trimmed.slice(2)
        )}</blockquote>`
      );
      continue;
    }

    // List item
    if (/^-\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul class="my-1 list-disc space-y-0.5 pl-5">');
        inList = true;
      }
      out.push(`<li>${renderInline(trimmed.slice(2))}</li>`);
      continue;
    }

    // Default paragraph
    closeList();
    out.push(`<p class="my-1">${renderInline(trimmed)}</p>`);
  }

  closeList();
  closeTable();
  return out.join("\n");
}
