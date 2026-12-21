import { readFileSync } from "node:fs";
import { createCatalogService } from "../src/background/catalog-service.js";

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

/** A catalog service on in-memory storage. */
export function testService(initial = {}, { bundled = {}, shared = {} } = {}) {
  const { storage, state, writes } = testStorage(initial);
  const service = createCatalogService({
    storage,
    loadBundled: async () => structuredClone(bundled),
    fetchShared: async () => JSON.stringify(shared),
    log: {}
  });
  return { service, state, writes, send: message => service.handle(message) };
}
