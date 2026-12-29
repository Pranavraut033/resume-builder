import { strFromU8, unzipSync } from "fflate";
import { expect, it } from "vitest";

import { pluginFiles, pluginZip } from "./chatPlugin";

const LINK = "https://calm-fox.trycloudflare.com/mcp/abc";
const files = pluginFiles(LINK, "---\nname: resume-mcp\n---\nÜber");

it("zips exactly the files shown, plus the icon", () => {
  const zip = unzipSync(pluginZip(files, new Uint8Array([1, 2, 3])));
  expect(Object.keys(zip).sort()).toEqual(
    [...Object.keys(files), ".claude-plugin/icon.png"].sort()
  );
  for (const [path, text] of Object.entries(files))
    expect(strFromU8(zip[path])).toBe(text);
});

it("keeps the link in one file only", () => {
  expect(JSON.parse(files[".mcp.json"]).mcpServers.udaan).toEqual({
    type: "http",
    url: LINK,
  });
  expect(files[".claude-plugin/plugin.json"]).not.toContain(LINK);
});
