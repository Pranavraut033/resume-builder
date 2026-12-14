// Adapted from Resumify (https://github.com/Afif718/Resumify)
// Copyright (c) 2025 M. H. A. Afif
// Licensed under MIT License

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
import { Card } from "../ui/Card";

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
  const groups = TEMPLATE_CATEGORIES.map((category) => ({
    ...category,
    templates: AVAILABLE_TEMPLATES.filter(
      (t) => t.category === category.id && (!q || matches(t, q))
    ),
  })).filter((g) => g.templates.length > 0);

  return (
    <Card padding="sm">
      <h3 className="text-agent-on-surface mb-1 text-sm font-semibold">
        Template
      </h3>
      {/* Compact, dynamic — swaps to the selected template's own info so it
          reads correctly without needing to scroll the grid below. */}
      {selected ? (
        <div className="text-agent-on-surface-variant mb-3 flex flex-col gap-0.5 text-xs">
          <span
            className="truncate"
            title={`${categoryLabel(selected)} · ${selected.fontFamily} — ${selected.features.join(" | ")}`}
          >
            <span className="text-agent-primary font-semibold">
              {categoryLabel(selected)}
            </span>
            {" · "}
            <span className="text-agent-on-surface font-semibold">
              {selected.fontFamily}
            </span>
            {" · "}
            {selected.features.join(" | ")}
          </span>
          <span className="line-clamp-2" title={selected.bestFor}>
            <span className="font-medium">Best for:</span> {selected.bestFor}
          </span>
        </div>
      ) : (
        <p className="text-agent-on-surface-variant mb-3 text-xs">
          Pick a template style before exporting.
        </p>
      )}

      <div className="relative mb-2">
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

      <div className="max-h-96 overflow-y-auto overscroll-contain pr-1.5">
        {groups.length === 0 && (
          <p className="text-agent-on-surface-variant py-6 text-center text-xs">
            No templates match &ldquo;{query.trim()}&rdquo;.
          </p>
        )}
        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`template-group-${group.id}`}
            className="mb-3 last:mb-0"
          >
            <div className="bg-agent-surface sticky top-0 z-20 pt-0.5 pb-1.5">
              <h4
                id={`template-group-${group.id}`}
                className="text-agent-on-surface text-xs font-semibold tracking-wide uppercase"
              >
                {group.label}
                <span className="text-agent-outline ml-1.5 font-normal normal-case">
                  {group.templates.length}
                </span>
              </h4>
              <p className="text-agent-on-surface-variant text-xs">
                {group.blurb}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {group.templates.map((t) => {
                const isSelected = selectedTemplate === t.id;

                return (
                  <button
                    key={t.id}
                    aria-label={t.name}
                    aria-pressed={isSelected}
                    onClick={() => onSelectTemplate(t)}
                    className={cn(
                      "relative flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-all",
                      isSelected
                        ? "border-agent-primary bg-agent-primary-container text-agent-on-primary-container"
                        : "bg-agent-surface-container border-agent-outline-variant text-agent-on-surface hover:border-agent-outline"
                    )}
                  >
                    {isSelected && (
                      <div className="absolute top-2 right-2 z-10">
                        <div className="bg-agent-primary text-agent-on-primary flex h-5 w-5 items-center justify-center rounded-full">
                          <Icon name="check" className="h-3 w-3" />
                        </div>
                      </div>
                    )}
                    <TemplateThumbnail templateId={t.id} />
                    <span className="line-clamp-1 px-0.5 text-xs font-medium">
                      {t.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Card>
  );
};

export default TemplateSelector;
