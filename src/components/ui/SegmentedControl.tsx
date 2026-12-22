"use client";

import { ReactNode } from "react";

import { cn } from "@/lib/cn";

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Rendered after the label */
  badge?: ReactNode;
}

// Full literal class strings so Tailwind can see them; keyed by option count.
const PILL_WIDTHS: Record<number, string> = {
  2: "w-[calc((100%-0.5rem)/2)]",
  3: "w-[calc((100%-0.5rem)/3)]",
  4: "w-[calc((100%-0.5rem)/4)]",
  5: "w-[calc((100%-0.5rem)/5)]",
};

const PILL_OFFSETS = [
  "translate-x-0",
  "translate-x-full",
  "translate-x-[200%]",
  "translate-x-[300%]",
  "translate-x-[400%]",
];

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible group label */
  ariaLabel?: string;
  className?: string;
}

/**
 * Inline segmented tab control for mutually exclusive options.
 * Commonly used for theme selectors, view toggles, etc.
 *
 * @example
 * <SegmentedControl
 *   ariaLabel="Theme"
 *   value={theme}
 *   onChange={setTheme}
 *   options={[
 *     { value: "light", label: "Light", icon: <SunIcon /> },
 *     { value: "dark",  label: "Dark",  icon: <MoonIcon /> },
 *     { value: "system", label: "System", icon: <MonitorIcon /> },
 *   ]}
 * />
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const activeIndex = options.findIndex((opt) => opt.value === value);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "bg-agent-surface-container relative inline-grid auto-cols-fr grid-flow-col rounded-xl p-1",
        className
      )}
    >
      {activeIndex >= 0 && (
        <span
          aria-hidden
          className={cn(
            "bg-agent-surface-lowest shadow-agent-card pointer-events-none absolute inset-y-1 left-1 rounded-lg transition-transform duration-200 ease-out",
            PILL_WIDTHS[options.length],
            PILL_OFFSETS[activeIndex]
          )}
        />
      )}
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={isActive}
            className={cn(
              "relative z-10 flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-out",
              isActive
                ? "text-agent-on-surface"
                : "text-agent-on-surface-variant hover:text-agent-on-surface"
            )}
          >
            {opt.icon && (
              <span className="flex shrink-0 items-center">{opt.icon}</span>
            )}
            {opt.label}
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}
