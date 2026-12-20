"use client";

import type { ListSectionId } from "@/components/job-v2/resume/InlineEditContext";

const LABEL: Record<ListSectionId, string> = {
  experience: "Add experience",
  education: "Add education",
  projects: "Add a project",
  certifications: "Add a certification",
  publications: "Add a publication",
  volunteer: "Add volunteer experience",
  awards: "Add an award",
};

// The new entry only mounts after React re-renders and the paginator
// re-measures, so poll a few frames for its first field and click it open.
function focusFirstField(section: ListSectionId, tries = 30) {
  const field = document.querySelector<HTMLElement>(
    `[data-item-id="${section}-0"] span[role="button"]`
  );
  if (field) field.click();
  else if (tries > 0)
    requestAnimationFrame(() => focusFirstField(section, tries - 1));
}

/** Stands in for a list section the template would hide because it is empty. */
export function EmptySectionPlaceholder({
  section,
  onAdd,
}: {
  section: ListSectionId;
  onAdd: (section: ListSectionId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        onAdd(section);
        focusFirstField(section);
      }}
      className="text-agent-on-surface-variant hover:bg-agent-primary-container hover:text-agent-on-primary-container w-full rounded-md border border-dashed px-3 py-2 text-left text-xs font-medium opacity-70 transition-all hover:opacity-100"
    >
      + {LABEL[section]}
    </button>
  );
}
