"use client";

import { Listbox } from "@headlessui/react";
import { useQueryClient } from "@tanstack/react-query";

import { setDefaultCustomization } from "@/actions/job";
import { TemplateThumbnail } from "@/components/job/TemplateThumbnail";
import { Icon } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import cn from "@/lib/cn";
import {
  AVAILABLE_TEMPLATES,
  resolveTemplateId,
  SanitizedCustomization,
  TEMPLATE_CATEGORIES,
  Template,
} from "@/types/customization";

/**
 * The default look as a dropdown: what this page renders with and what new
 * jobs start from. Picking one writes the `isDefault` customization row.
 */
export function DefaultTemplatePanel({
  look,
}: {
  look: SanitizedCustomization;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const templateId = resolveTemplateId(look.template);
  const current = AVAILABLE_TEMPLATES.find((t) => t.id === templateId);

  const choose = async (t: Template) => {
    try {
      await setDefaultCustomization({
        ...look,
        template: t.id,
        fontFamily: t.fontFamily,
        ...(t.colors && { colors: t.colors.join(",") }),
        background: t.background ?? "none",
      });
      await queryClient.invalidateQueries({
        queryKey: ["defaultCustomization"],
      });
    } catch (err) {
      pushToast({
        title: "Couldn't change the template",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    }
  };

  return (
    <Listbox value={current} onChange={(t) => t && void choose(t)}>
      <div className="relative">
        <Listbox.Button
          aria-label="Default template"
          title="Default template for this page and new jobs"
          className="border-agent-outline-variant text-agent-on-surface hover:bg-agent-surface-container flex items-center gap-1.5 rounded-lg border py-1 pr-2 pl-1 text-sm"
        >
          <Icon
            name="layoutTemplate"
            size={14}
            className="text-agent-on-surface-variant"
          />
          <span className="max-w-40 truncate">
            {current?.name ?? "Template"}
          </span>
          <Icon
            name="chevronsUpDown"
            size={14}
            className="text-agent-on-surface-variant"
          />
        </Listbox.Button>
        <Listbox.Options className="bg-agent-surface-lowest border-agent-outline-variant shadow-agent-modal absolute left-0 z-30 mt-1 max-h-[28rem] w-80 overflow-y-auto rounded-xl border pb-1 focus:outline-none">
          {TEMPLATE_CATEGORIES.map((c) => (
            <div key={c.id} role="group" aria-label={c.label}>
              <div className="bg-agent-surface-lowest text-agent-on-surface-variant sticky top-0 z-10 px-3 pt-2 pb-1 text-xs font-semibold tracking-wide uppercase">
                {c.label}
              </div>
              {AVAILABLE_TEMPLATES.filter((t) => t.category === c.id).map(
                (t) => (
                  <Listbox.Option
                    key={t.id}
                    value={t}
                    className={({ active }) =>
                      cn(
                        "mx-1 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5",
                        active && "bg-agent-surface-container"
                      )
                    }
                  >
                    {({ selected }) => (
                      <>
                        <div className="w-14 shrink-0">
                          <TemplateThumbnail templateId={t.id} />
                        </div>
                        <span className="min-w-0 flex-1">
                          <span className="text-agent-on-surface block truncate text-sm">
                            {t.name}
                          </span>
                          <span className="text-agent-on-surface-variant block truncate text-xs">
                            {t.fontFamily}
                          </span>
                        </span>
                        {selected && (
                          <Icon
                            name="check"
                            size={14}
                            className="text-agent-primary"
                          />
                        )}
                      </>
                    )}
                  </Listbox.Option>
                )
              )}
            </div>
          ))}
        </Listbox.Options>
      </div>
    </Listbox>
  );
}
