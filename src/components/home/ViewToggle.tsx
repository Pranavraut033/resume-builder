import { SegmentedControl } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";

import type { ViewMode } from "./JobTableClient";

export default function ViewToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <SegmentedControl<ViewMode>
      ariaLabel="View"
      value={value}
      onChange={onChange}
      options={[
        {
          value: "card",
          label: "Card",
          icon: <Icon name="grid" size={16} />,
        },
        {
          value: "table",
          label: "Table",
          icon: <Icon name="list" size={16} />,
        },
      ]}
    />
  );
}
