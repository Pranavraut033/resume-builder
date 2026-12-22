/**
 * TextAreaField Component
 * Reusable textarea field for multi-line content (summary, descriptions, etc.)
 * AI generation happens at the panel level, not field level.
 */

"use client";

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  rows?: number;
  helpText?: string;
}

export function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  rows = 5,
  helpText,
}: TextAreaFieldProps) {
  return (
    <div className="space-y-2">
      <label className="text-agent-on-surface block text-sm font-medium">
        {label}
        {required && <span className="text-agent-error ml-1">*</span>}
      </label>

      <div className="relative rounded-lg">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          required={required}
          className="border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface caret-agent-primary focus:border-agent-primary focus:ring-agent-primary w-full rounded-lg border px-3 py-2 transition-colors duration-150 ease-out focus:ring-2 focus:outline-none"
        />
      </div>
      {helpText && (
        <p className="text-agent-on-surface-variant text-xs">{helpText}</p>
      )}
    </div>
  );
}
