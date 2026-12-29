/**
 * Streamable HTTP transport entry point, for hosts that want a URL instead
 * of a stdio subprocess. `./db` must be imported first — see stdio.ts/db.ts.
 *
 * Security (non-negotiable): this is a DB-mutating local port, reachable by
 * any page's JavaScript via fetch() unless guarded. Binding to 127.0.0.1
 * keeps it off the network; rejecting any request whose Origin isn't
 * localhost-derived (or absent, e.g. curl/MCP Inspector) closes the
 * DNS-rebinding/CSRF gap bind-only leaves open.
 *
 * Tunnel mode (`MCP_TUNNEL_TOKEN` set — the desktop app's "Connect claude.ai"
 * spawns a second copy of this on its own port behind a Cloudflare quick
 * tunnel): the public URL is the only credential, so every request must hit
 * `/mcp/<token>` exactly or it gets a 404. The Origin check is skipped there
 * (requests come from the chat provider's servers; a web page can't know the
 * token). Tunnel mode answers in JSON: quick tunnels don't carry SSE.
 *
 * Both modes are stateless: a host may re-initialize per conversation, and
 * drafts live at module level in `./draft`, so a fresh server per request
 * loses nothing.
 */
import http from "node:http";

import "./db";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { buildServer } from "./server";
import { hasTunnelToken } from "./tunnelToken";

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 39217;
const TUNNEL_TOKEN = process.env.MCP_TUNNEL_TOKEN;

// One server per request: a single shared session accepts only the first
// client until a restart.
async function handleMcpRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse
) {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return ["localhost", "127.0.0.1", "::1"].includes(hostname);
  } catch {
    return false;
  }
}

async function main() {
  if (TUNNEL_TOKEN) {
    http
      .createServer((req, res) => {
        if (!hasTunnelToken(req.url, TUNNEL_TOKEN)) {
          res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
          return;
        }
        handleMcpRequest(req, res).catch((err) => {
          console.error("[mcp/http] tunnel request failed:", err);
          if (!res.headersSent) res.writeHead(500).end();
        });
      })
      .listen(PORT, HOST, () => {
        console.error(`[mcp/http] tunnel mode on http://${HOST}:${PORT}`);
      });
    return;
  }

  const httpServer = http.createServer((req, res) => {
    if (!isAllowedOrigin(req.headers.origin)) {
      res
        .writeHead(403, { "Content-Type": "text/plain" })
        .end("Origin not allowed");
      return;
    }
    handleMcpRequest(req, res).catch((err) => {
      console.error("[mcp/http] request failed:", err);
      if (!res.headersSent) res.writeHead(500).end();
    });
  });

  httpServer.listen(PORT, HOST, () => {
    console.error(`[mcp/http] listening on http://${HOST}:${PORT}`);
  });
}

main().catch((err) => {
  console.error("[mcp/http] fatal error:", err);
  process.exit(1);
});
