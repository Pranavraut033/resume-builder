// Counted from the app's own code at build time, so the number on the site can't go stale.
import server from "../../../src/mcp/server.ts?raw";

export const toolCount = server.match(/server\.registerTool\(/g)?.length ?? 0;
if (!toolCount)
  throw new Error("No registerTool calls found in src/mcp/server.ts");
