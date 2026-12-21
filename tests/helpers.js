import { readFileSync } from "node:fs";
import { createCatalogService } from "../src/background/catalog-service.js";
import { createDataUpdates } from "../src/background/data-updates.js";
import { sha256 } from "../src/shared/data-feed.js";

export const fixture = name => readFileSync(new URL("fixtures/" + name, import.meta.url), "utf8");

/** In-memory chrome.storage.local. Returns the storage, its state and every write. */
export function testStorage(initial = {}) {
  const state = structuredClone(initial);
  const writes = [];
  const storage = {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      return structuredClone(Object.fromEntries(list.filter(key => key in state).map(key => [key, state[key]])));
    },
    async set(values) { writes.push(structuredClone(values)); Object.assign(state, structuredClone(values)); },
    async remove(keys) { for (const key of [].concat(keys)) delete state[key]; }
  };
  return { storage, state, writes };
}

/** Stands in for GitHub: publish() makes a catalog and its data list available, files can be changed directly. */
export function testRemote() {
  const files = {};
  const requests = [];
  return {
    files, requests,
    async publish(catalog, { announcement = null, ...more } = {}) {
      files["courses.json"] = JSON.stringify(catalog);
      const bytes = new TextEncoder().encode(files["courses.json"]);
      files["data/meta.json"] = JSON.stringify({
        schema: 1, updated: "2027-01-10", term: "271", announcement,
        files: { "courses.json": { sha256: await sha256(bytes), bytes: bytes.length } }, ...more
      });
    },
    async fetchBytes(path) {
      requests.push(path);
      if (!(path in files)) throw new Error("HTTP 404");
      return new TextEncoder().encode(files[path]);
    }
  };
}

/** The catalog and update services on in-memory storage. */
export function testService(initial = {}, { bundled = {}, now = () => 1000 } = {}) {
  const { storage, state, writes } = testStorage(initial);
  const remote = testRemote();
  const service = createCatalogService({ storage, loadBundled: async () => structuredClone(bundled), now, log: {} });
  const updates = createDataUpdates({ storage, catalog: service, fetchBytes: remote.fetchBytes, now, log: {} });
  const send = message => [service, updates].find(item => item.handles(message.type)).handle(message);
  return { service, updates, remote, state, writes, send };
}
