/**
 * TextField Component
 * Reusable text input field for single-line text fields.
 * Used for name, title, company, etc.
 * AI generation happens at the panel level, not field level.
 */

"use client";

import { ReactNode } from "react";

import cn from "@/lib/cn";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  helpText?: string;
  icon?: ReactNode;
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  helpText,
  icon,
}: TextFieldProps) {
  return (
    <div className="space-y-2">
      <label className="text-agent-on-surface block text-sm font-medium">
        {label}
        {required && <span className="text-agent-error ml-1">*</span>}
      </label>

      <div className="relative rounded-lg">
        <div className="relative flex items-center">
          {icon && (
            <div className="text-agent-on-surface-variant absolute left-3">
              {icon}
            </div>
          )}
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            required={required}
            className={cn(
              "border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface caret-agent-primary focus:border-agent-primary focus:ring-agent-primary w-full rounded-lg border px-3 py-2 transition-colors duration-150 ease-out focus:ring-2 focus:outline-none",
              icon ? "pl-10" : ""
            )}
          />
        </div>
      </div>
      {helpText && (
        <p className="text-agent-on-surface-variant text-xs">{helpText}</p>
      )}
    </div>
  );
}
