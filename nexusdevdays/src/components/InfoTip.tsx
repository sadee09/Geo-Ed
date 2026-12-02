"use client";

type Props = {
  label: string;
  text: string;
  align?: "center" | "start" | "end";
};

function stopBubble(e: React.SyntheticEvent) {
  e.stopPropagation();
}

export default function InfoTip({ label, text, align = "center" }: Props) {
  const alignClass =
    align === "start"
      ? "left-0 translate-x-0"
      : align === "end"
        ? "right-0 left-auto translate-x-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <span
      className="group relative inline-flex"
      onClick={stopBubble}
      onMouseDown={stopBubble}
    >
      <button
        type="button"
        aria-label={label}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 text-[10px] font-semibold leading-none text-slate-400 transition hover:border-slate-400 hover:text-slate-600"
      >
        i
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-20 mt-1.5 w-56 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[10px] leading-relaxed text-slate-600 opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${alignClass}`}
      >
        {text}
      </span>
    </span>
  );
}
