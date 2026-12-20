"use server";

import { prisma } from "@/lib/prisma";

// Shared with the MCP process through the same SQLite file (src/mcp/server.ts).
const SHARE_CONTACT_KEY = "mcp.shareContact";

export interface McpCallRow {
  id: number;
  createdAt: Date;
  tool: string;
  bytes: number;
  redacted: boolean;
}

export async function getShareContact(): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({
    where: { key: SHARE_CONTACT_KEY },
  });
  return row?.value === "true";
}

export async function setShareContact(value: boolean): Promise<void> {
  const stored = value ? "true" : "false";
  await prisma.appSetting.upsert({
    where: { key: SHARE_CONTACT_KEY },
    create: { key: SHARE_CONTACT_KEY, value: stored },
    update: { value: stored },
  });
}

/** Newest first. */
export async function listMcpCalls(limit = 100): Promise<McpCallRow[]> {
  return prisma.mcpCall.findMany({ orderBy: { id: "desc" }, take: limit });
}

export async function clearMcpCalls(): Promise<void> {
  await prisma.mcpCall.deleteMany();
}
