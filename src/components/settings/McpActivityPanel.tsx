"use client";

import { useCallback, useEffect, useState } from "react";

import { clearMcpCalls, listMcpCalls, McpCallRow } from "@/actions/mcpPrivacy";
import { Button } from "@/components/ui";
import { createLogger } from "@/lib/logger";

const logger = createLogger("McpActivityPanel");

export function McpActivityPanel() {
  const [calls, setCalls] = useState<McpCallRow[]>([]);

  const load = useCallback(() => {
    listMcpCalls()
      .then(setCalls)
      .catch((err) => logger.error("Error loading MCP calls", { err }));
  }, []);

  useEffect(load, [load]);

  const handleClear = async () => {
    try {
      await clearMcpCalls();
      setCalls([]);
    } catch (err) {
      logger.error("Error clearing MCP calls", { err });
    }
  };

  return (
    <details
      className="group"
      onToggle={(event) => event.currentTarget.open && load()}
    >
      <summary className="text-agent-on-surface cursor-pointer text-sm font-semibold">
        What your assistant has read
      </summary>
      <div className="mt-3 space-y-3">
        {calls.length === 0 ? (
          <p className="text-agent-on-surface-variant text-sm">Nothing yet.</p>
        ) : (
          <>
            <ul className="divide-agent-outline-variant max-h-72 divide-y overflow-y-auto">
              {calls.map((call) => (
                <li
                  key={call.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <span className="text-agent-on-surface-variant shrink-0">
                    {new Date(call.createdAt).toLocaleString()}
                  </span>
                  <code className="text-agent-on-surface min-w-0 flex-1 truncate font-mono">
                    {call.tool}
                  </code>
                  <span className="text-agent-on-surface-variant shrink-0">
                    {(call.bytes / 1024).toFixed(1)} KB
                  </span>
                  <span className="text-agent-on-surface-variant shrink-0">
                    contact details {call.redacted ? "hidden" : "shared"}
                  </span>
                </li>
              ))}
            </ul>
            <Button variant="secondary" size="sm" onClick={handleClear}>
              Clear
            </Button>
          </>
        )}
      </div>
    </details>
  );
}
