import { flexRender } from "@tanstack/react-table";
import { useRouter } from "next/navigation";

import { JobRecord } from "@/actions/job";

import type { Table as ReactTableType } from "@tanstack/react-table";

export default function JobsTable({
  table,
}: {
  table: ReactTableType<JobRecord>;
}) {
  const router = useRouter();

  return (
    <div className="bg-agent-surface-lowest shadow-agent-card border-agent-outline-variant overflow-x-auto rounded-xl border">
      <table className="w-full text-left text-sm">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-agent-outline-variant border-b">
              {hg.headers.map((header) => (
                <th
                  key={header.id}
                  className="text-agent-on-surface-variant px-4 py-3 text-xs font-semibold tracking-wide uppercase"
                >
                  {header.isPlaceholder ? null : (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-70"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                      {{
                        asc: "↑",
                        desc: "↓",
                      }[header.column.getIsSorted() as string] || null}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="stagger-in">
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => router.push(`/job/${row.original.id}`)}
              className="border-agent-outline-variant hover:bg-agent-surface-low cursor-pointer border-t transition-colors duration-150 ease-out"
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-4 py-3 align-top">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
