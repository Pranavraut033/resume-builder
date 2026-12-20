"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";

/**
 * Mount while a page has unsaved edits to confirm before the user reloads,
 * closes the window, or clicks away to another in-app route.
 */
export function UnsavedChangesGuard({ isDirty }: { isDirty: boolean }) {
  const { isPending, message, confirmLeave, cancelLeave } = useUnsavedGuard(
    isDirty,
    "Your changes to this profile haven't been saved."
  );

  return (
    <ConfirmDialog
      isOpen={isPending}
      title="Leave without saving?"
      message={message}
      confirmLabel="Leave"
      cancelLabel="Stay"
      onConfirm={confirmLeave}
      onCancel={cancelLeave}
    />
  );
}
