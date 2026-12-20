"use client";

import { Listbox } from "@headlessui/react";

import { Icon } from "@/components/ui";
import cn from "@/lib/cn";

import type { ProfileSummary } from "@/actions/profile";

/** Profile picker for the profile page's top bar. */
export function ProfileSwitcher({
  profiles,
  value,
  onChange,
  onNewProfile,
}: {
  profiles: ProfileSummary[];
  value: number;
  onChange: (id: number) => void;
  onNewProfile: () => void;
}) {
  const current = profiles.find((p) => p.id === value);
  return (
    <Listbox value={value} onChange={onChange}>
      <div className="relative">
        <Listbox.Button
          aria-label="Profile"
          className="text-agent-on-surface hover:bg-agent-surface-container flex items-center gap-2 rounded-lg px-2 py-1.5 text-base font-semibold"
        >
          <Icon name="user" size={16} className="text-agent-primary" />
          <span className="max-w-40 truncate xl:max-w-64">
            {current?.label || "Unnamed profile"}
          </span>
          <Icon
            name="chevronsUpDown"
            size={14}
            className="text-agent-on-surface-variant"
          />
        </Listbox.Button>
        <Listbox.Options className="bg-agent-surface-lowest border-agent-outline-variant absolute left-0 z-30 mt-1 max-h-72 w-64 overflow-y-auto rounded-xl border p-1 shadow-(--shadow-agent-modal) focus:outline-none">
          {profiles.map((p) => (
            <Listbox.Option
              key={p.id}
              value={p.id}
              className={({ active }) =>
                cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm",
                  active
                    ? "bg-agent-surface-container text-agent-on-surface"
                    : "text-agent-on-surface-variant"
                )
              }
            >
              {({ selected }) => (
                <>
                  <span className="min-w-0 flex-1 truncate">
                    {p.label || "Unnamed profile"}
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
          ))}
          <button
            type="button"
            onClick={onNewProfile}
            className="text-agent-primary hover:bg-agent-surface-container border-agent-outline-variant mt-1 flex w-full items-center gap-2 rounded-lg border-t px-2.5 py-2 text-sm"
          >
            <Icon name="plus" size={14} />
            New profile
          </button>
        </Listbox.Options>
      </div>
    </Listbox>
  );
}
