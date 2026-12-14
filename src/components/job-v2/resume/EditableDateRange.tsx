"use client";

import { Fragment } from "react";

import {
  DateFormat,
  formatDateRange,
  formatMonthYear,
  isValidDateRange,
} from "@/lib/date";

import { useInlineEdit } from "./InlineEditContext";
import { InlineField } from "./InlineField";

interface EditableDateRangeProps {
  startDate: string | null;
  endDate: string | null;
  dateFormat: DateFormat;
  onCommitStart: (value: string) => void;
  onCommitEnd: (value: string) => void;
  className?: string;
}

/** Start/end month-year pair, rendered as native date pickers when editable
 * and as a locale/format-aware string otherwise. Shared by experience,
 * project, and education entries. */
export function EditableDateRange({
  startDate,
  endDate,
  dateFormat,
  onCommitStart,
  onCommitEnd,
  className,
}: EditableDateRangeProps) {
  const { editable } = useInlineEdit();

  // Each half stays on one line, so a narrow date column (entryStyle
  // "date-column") wraps only after the separator: "Jan 2019 -" / "Jun 2020",
  // never "Jan 2019 - Jun" / "2020". Mirror: `noBreakHalves` in pdf/sections.
  if (!editable) {
    return (
      <>
        {formatDateRange(startDate, endDate, dateFormat)
          .split(" - ")
          .map((half, i) => (
            <Fragment key={i}>
              {i > 0 && " - "}
              <span className="whitespace-nowrap">{half}</span>
            </Fragment>
          ))}
      </>
    );
  }

  const valid = isValidDateRange(startDate, endDate);

  return (
    <span className={className}>
      <InlineField
        value={startDate ?? ""}
        onChange={onCommitStart}
        fieldType="date"
        placeholder="Start"
        renderDisplay={(v) =>
          v ? (
            <span className="whitespace-nowrap">
              {formatMonthYear(v, dateFormat)}
            </span>
          ) : (
            <span className="italic opacity-50">Start</span>
          )
        }
      />
      {" - "}
      <InlineField
        value={endDate ?? ""}
        onChange={onCommitEnd}
        fieldType="date"
        placeholder="Present"
        renderDisplay={(v) =>
          v ? (
            <span className="whitespace-nowrap">
              {formatMonthYear(v, dateFormat)}
            </span>
          ) : (
            <span className="italic opacity-50">Present</span>
          )
        }
      />
      {!valid && (
        <span className="mt-0.5 block text-xs text-red-500">
          End date must be after start date
        </span>
      )}
    </span>
  );
}
