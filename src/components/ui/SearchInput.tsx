import { cn } from "@/lib/cn";

import { Icon } from "./Icon";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  label = "Search",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "border-agent-outline-variant bg-agent-surface-low focus-within:ring-agent-primary flex items-center gap-2 rounded-lg border px-3 py-2 transition-shadow duration-150 ease-out focus-within:ring-2",
        className
      )}
    >
      <Icon
        name="search"
        size={16}
        className="text-agent-on-surface-variant shrink-0"
      />
      <span className="sr-only">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="text-agent-on-surface placeholder:text-agent-on-surface-variant min-w-0 flex-1 border-none bg-transparent text-sm focus:outline-none"
      />
    </label>
  );
}
