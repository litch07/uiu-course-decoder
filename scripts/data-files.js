// The data files installed copies download, read the way git stores them (LF line endings).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOG_FILE, META_FILE, sha256 } from "../src/shared/data-feed.js";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));

export const readText = (path, root = ROOT) => readFileSync(root + path, "utf8").replace(/\r\n/g, "\n");

/** { path: { sha256, bytes } } for courses.json and every JSON file in data/ except meta.json itself. */
export async function describeFiles(root = ROOT) {
  const data = existsSync(root + "data") ? readdirSync(root + "data", { recursive: true }) : [];
  const paths = [CATALOG_FILE, ...data.map(name => "data/" + name.replaceAll("\\", "/"))
    .filter(path => path.endsWith(".json") && path !== META_FILE).sort()];
  const files = {};
  for (const path of paths) {
    const bytes = new TextEncoder().encode(readText(path, root));
    files[path] = { sha256: await sha256(bytes), bytes: bytes.length };
  }
  return files;
}
