import { expect, it } from "vitest";

import { buildServer, McpDeps } from "@/mcp/server";

// ChatGPT shows "Suspicious Instruction" before a call when a tool's
// description tells the assistant how to behave. Describe what the tool does;
// put guidance in the result (`hint`), list_flows or the skill.
it("tool descriptions describe the tool and give the assistant no orders", () => {
  const tools = (
    buildServer({} as McpDeps) as unknown as {
      _registeredTools: Record<string, { description: string }>;
    }
  )._registeredTools;
  const orders = Object.entries(tools).filter(([, { description }]) =>
    /\b(always|you|yourself|never (one|apply|write|call)|ask the user|tell (them|the user)|start here)\b/i.test(
      description
    )
  );
  expect(orders.map(([name, tool]) => `${name}: ${tool.description}`)).toEqual(
    []
  );
});
