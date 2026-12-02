"use client";

type Props = {
  value: boolean;
  onChange: (v: boolean) => void;
};

export default function StreetMapOverlaySwitch({ value, onChange }: Props) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur transition hover:bg-white">
      <input
        type="checkbox"
        className="h-3.5 w-3.5 accent-slate-900"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      Street basemap
    </label>
  );
}
