/**
 * Data loader for PureDhamma Cosmos with manifest caching and lazy essay shards.
 */

export function createCosmosLoader(baseUrl = './data') {
  let corePromise = null;
  let manifestPromise = null;
  const shardPromises = new Map();

  async function fetchJson(relPath) {
    const res = await fetch(`${baseUrl}/${relPath}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${relPath}: HTTP ${res.status}`);
    }
    return res.json();
  }

  async function getManifest() {
    if (!manifestPromise) {
      manifestPromise = fetchJson('manifest.json').catch(() => null);
    }
    return manifestPromise;
  }

  async function getCore() {
    if (!corePromise) {
      corePromise = fetchJson('core.json').then((core) => {
        // Build fast lookup indexes client-side
        const essayById = new Map();
        const sectionById = new Map();
        const conceptById = new Map();
        const suttaById = new Map();
        const outboundById = new Map();
        const inboundById = new Map();

        for (const s of core.sections) sectionById.set(s.id, s);
        for (const c of core.concepts) conceptById.set(c.id, c);
        for (const su of core.suttas) suttaById.set(su.id, su);
        for (const e of core.essays) {
          essayById.set(e.id, e);
          outboundById.set(e.id, []);
          inboundById.set(e.id, []);
        }
        for (const [src, dst] of core.edges) {
          outboundById.get(src)?.push(dst);
          inboundById.get(dst)?.push(src);
        }

        return {
          ...core,
          essayById,
          sectionById,
          conceptById,
          suttaById,
          outboundById,
          inboundById,
        };
      });
    }
    return corePromise;
  }

  async function getEssay(essayId, shardName) {
    if (!shardName) throw new Error(`Missing shard name for essay ${essayId}`);
    if (!shardPromises.has(shardName)) {
      shardPromises.set(shardName, fetchJson(`essays/${shardName}`));
    }
    const shard = await shardPromises.get(shardName);
    const essay = shard.essays?.[String(essayId)];
    if (!essay) throw new Error(`Essay ${essayId} not found in ${shardName}`);
    return essay;
  }

  return { getCore, getManifest, getEssay };
}
