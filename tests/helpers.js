import { createCatalogService } from "../src/background/catalog-service.js";

/** A catalog service with in-memory storage. Returns the service, the stored state and every write. */
export function testService(initial = {}, { bundled = {}, shared = {} } = {}) {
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
  const service = createCatalogService({
    storage,
    loadBundled: async () => structuredClone(bundled),
    fetchShared: async () => JSON.stringify(shared),
    log: {}
  });
  return { service, state, writes, send: message => service.handle(message) };
}
