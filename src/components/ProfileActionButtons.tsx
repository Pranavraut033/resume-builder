"use client";

import { Menu, MenuButton, MenuItems, MenuItem } from "@headlessui/react";

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

interface ProfileActionButtonsProps {
  onNewProfile: () => void;
  onDeleteProfile: () => void;
  /** False while deleting or when this is the only profile. */
  canDelete: boolean;
  onImportResume: () => void;
  onImportJSON: () => void;
  onExportJSON: () => void;
  onExportTXT: () => void;
}

export function ProfileActionButtons({
  onNewProfile,
  onDeleteProfile,
  canDelete,
  onImportResume,
  onImportJSON,
  onExportJSON,
  onExportTXT,
}: ProfileActionButtonsProps) {
  const items: { label: string; onClick: () => void; disabled?: boolean }[] = [
    { label: "New profile", onClick: onNewProfile },
    { label: "Import from Resume", onClick: onImportResume },
    { label: "Import from JSON", onClick: onImportJSON },
    { label: "Export as JSON", onClick: onExportJSON },
    { label: "Export as TXT", onClick: onExportTXT },
    {
      label: "Delete profile",
      onClick: onDeleteProfile,
      disabled: !canDelete,
    },
  ];

  return (
    <Menu as="div" className="relative inline-flex text-left">
      <MenuButton as={Button} variant="secondary">
        Actions
      </MenuButton>

      <MenuItems className="border-agent-outline-variant bg-agent-surface absolute right-0 z-10 mt-2 w-48 origin-top-right rounded-lg border shadow-(--shadow-agent-card) focus:outline-none">
        <div className="py-1">
          {items.map(({ label, onClick, disabled }) => (
            <MenuItem key={label} disabled={disabled}>
              {({ active }) => (
                <button
                  onClick={onClick}
                  disabled={disabled}
                  className={cn(
                    "block w-full px-4 py-2 text-left text-sm whitespace-nowrap disabled:opacity-40",
                    active
                      ? "bg-agent-surface-low text-agent-on-surface"
                      : "text-agent-on-surface-variant"
                  )}
                >
                  {label}
                </button>
              )}
            </MenuItem>
          ))}
        </div>
      </MenuItems>
    </Menu>
  );
}
