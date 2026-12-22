import Link from "next/link";
import { ReactNode } from "react";

export function IconButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      className="bg-agent-surface-container text-agent-on-surface-variant rounded-lg p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={label}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export function IconLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      onClick={(event) => event.stopPropagation()}
      className="bg-agent-surface-container text-agent-on-surface-variant rounded-lg p-2 transition-colors"
    >
      {children}
    </Link>
  );
}
