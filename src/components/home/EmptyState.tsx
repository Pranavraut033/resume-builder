import { Icon } from "@/components/ui/Icon";

import FirstRunChoices from "./FirstRunChoices";

export default function EmptyState() {
  return (
    <div className="border-agent-outline-variant bg-agent-surface-low rounded-2xl border-2 border-dashed p-10 text-center">
      <Icon name="fileText" size={32} className="text-agent-outline mx-auto" />
      <div className="mt-4">
        <FirstRunChoices />
      </div>
    </div>
  );
}
