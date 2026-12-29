/**
 * The plugin people upload to Claude instead of filling in its connector form:
 * the private link, the skill and the name. No resume data. Layout:
 * https://claude.com/docs/plugins/build
 */
import { strToU8, zipSync } from "fflate";

import packageJson from "../../../package.json";

const SITE = "https://udaan.pranavraut.dev";
const json = (value: unknown) => JSON.stringify(value, null, 2);

/** Every text file in it, by path; the screen shows these before the download. */
export function pluginFiles(
  link: string,
  skill: string
): Record<string, string> {
  return {
    ".mcp.json": json({ mcpServers: { udaan: { type: "http", url: link } } }),
    ".claude-plugin/plugin.json": json({
      // Not "udaan": claude.ai plugins also reach Claude Code, where that name
      // is the plugin from the marketplace.
      name: "udaan-web",
      displayName: "Udaan",
      version: packageJson.version,
      description:
        "Tailor your resume and cover letter to each job with Udaan, on your own computer.",
      author: { name: "Pranav Raut", url: SITE },
      homepage: SITE,
    }),
    "skills/resume-mcp/SKILL.md": skill,
  };
}

export function pluginZip(files: Record<string, string>, icon: Uint8Array) {
  const texts = Object.entries(files).map(([path, text]) => [
    path,
    strToU8(text),
  ]);
  return zipSync({
    ...Object.fromEntries(texts),
    ".claude-plugin/icon.png": icon,
  });
}

async function get(path: string): Promise<Response> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

/** The skill is copied from skills/resume-mcp by `predev` and `prebuild`. */
export async function loadPluginParts() {
  const [skill, icon] = await Promise.all([
    get("/resume-mcp-skill.md").then((r) => r.text()),
    get("/logo.png").then((r) => r.arrayBuffer()),
  ]);
  return { skill, icon: new Uint8Array(icon) };
}
