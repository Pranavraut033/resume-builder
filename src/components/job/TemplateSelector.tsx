"use client";

import React, { useState } from "react";

import cn from "@/lib/cn";
import {
  TemplateType,
  AVAILABLE_TEMPLATES,
  Template,
  TEMPLATE_CATEGORIES,
  resolveTemplateId,
} from "@/types/customization";

import { TemplateThumbnail } from "./TemplateThumbnail";
import { Icon } from "../ui";

interface TemplateSelectorProps {
  selectedTemplate: TemplateType;
  onSelectTemplate: (template: Template) => void;
}

const categoryLabel = (t: Template) =>
  TEMPLATE_CATEGORIES.find((c) => c.id === t.category)!.label;

const matches = (t: Template, query: string) =>
  [t.name, categoryLabel(t), t.bestFor, ...t.features]
    .join(" ")
    .toLowerCase()
    .includes(query);

const TemplateSelector: React.FC<TemplateSelectorProps> = ({
  selectedTemplate: rawSelected,
  onSelectTemplate,
}) => {
  const [query, setQuery] = useState("");
  const selectedTemplate = resolveTemplateId(rawSelected);
  const selected = AVAILABLE_TEMPLATES.find((t) => t.id === selectedTemplate);
  const q = query.trim().toLowerCase();
  // ponytail: one flat grid in category order; the filter matches category names.
  const order = (t: Template) =>
    TEMPLATE_CATEGORIES.findIndex((c) => c.id === t.category);
  const templates = AVAILABLE_TEMPLATES.filter((t) => !q || matches(t, q)).sort(
    (x, y) => order(x) - order(y)
  );

  return (
    <div className="flex flex-col gap-2">
      {selected ? (
        <p
          className="text-agent-on-surface-variant truncate text-xs"
          title={`${selected.features.join(" | ")} — Best for: ${selected.bestFor}`}
        >
          <span className="text-agent-on-surface font-semibold">
            {selected.name}
          </span>
          {" · "}
          {categoryLabel(selected)} · {selected.fontFamily}
        </p>
      ) : (
        <p className="text-agent-on-surface-variant text-xs">
          Pick a template style before exporting.
        </p>
      )}

      <div className="relative">
        <Icon
          name="search"
          size={13}
          className="text-agent-outline pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name, style or role…"
          aria-label="Filter templates"
          className="border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface placeholder:text-agent-outline focus:border-agent-primary w-full rounded-lg border py-1.5 pr-2 pl-8 text-xs focus:outline-none"
        />
      </div>

      <div>
        {templates.length === 0 && (
          <p className="text-agent-on-surface-variant py-6 text-center text-xs">
            No templates match &ldquo;{query.trim()}&rdquo;.
          </p>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          {templates.map((t) => {
            const isSelected = selectedTemplate === t.id;

            return (
              <button
                key={t.id}
                aria-label={t.name}
                aria-pressed={isSelected}
                title={`${t.name} · ${categoryLabel(t)}`}
                onClick={() => onSelectTemplate(t)}
                className={cn(
                  "relative flex flex-col gap-1 rounded-md border p-1 text-left transition-all",
                  isSelected
                    ? "border-agent-primary bg-agent-primary-container text-agent-on-primary-container"
                    : "text-agent-on-surface hover:border-agent-outline-variant border-transparent"
                )}
              >
                {isSelected && (
                  <div className="bg-agent-primary text-agent-on-primary absolute top-1.5 right-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full">
                    <Icon name="check" className="h-2.5 w-2.5" />
                  </div>
                )}
                <TemplateThumbnail templateId={t.id} />
                <span className="truncate text-xs leading-tight">{t.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TemplateSelector;
