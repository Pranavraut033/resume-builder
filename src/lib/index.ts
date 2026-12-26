import type { ResumeJSON } from "@/types/resume";

type JsonPrimitive = string | number | boolean | null | Date;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

function sortObjectKeys<T extends JsonValue>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(sortObjectKeys) as T;
  }

  if (value instanceof Date) {
    return value.toISOString() as T;
  }

  if (value !== null && typeof value === "object") {
    const sortedObject = Object.keys(value)
      .sort()
      .reduce<Record<string, JsonValue>>((accumulator, key) => {
        accumulator[key] = sortObjectKeys(value[key] as JsonValue);
        return accumulator;
      }, {});

    return sortedObject as T;
  }

  return value;
}

export function toStableJsonString(value: JsonValue): string {
  return JSON.stringify(sortObjectKeys(value));
}

export function areJsonValuesEqual(a: JsonValue, b: JsonValue): boolean {
  return toStableJsonString(a) === toStableJsonString(b);
}

/**
 * What a stored profile and its open editor must agree on. A row reads back
 * with "" stored as null, no section layout and its label attached; none of
 * that is a change made elsewhere.
 */
export function comparableProfile(resume: ResumeJSON): string {
  return toStableJsonString(
    JSON.parse(
      JSON.stringify(resume, (key, value) =>
        key === "label" ||
        key === "sectionLayout" ||
        value === "" ||
        value === null ||
        (Array.isArray(value) && value.length === 0)
          ? undefined
          : value
      )
    )
  );
}

export function simpleI32HashString(input: string): number {
  let hash = 5381;

  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }

  return hash >>> 0;
}

export function formatStatus(status: string) {
  return `${status.charAt(0)}${status.slice(1).toLowerCase()}`;
}

export function formatTimestamp(value: string | Date) {
  const date = new Date(value);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
