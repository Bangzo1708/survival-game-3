// The island itself: an ellipse of grass ringed by beach, set in a shallow
// sea with tide pools. Terrain is pure function of position plus the seed,
// so the renderer and the gather logic always agree about what is where.
import { ISLAND, NODE, WORLD } from './config.js';

/** Ellipse test: 1 at the centre, 0 at the rim, negative out in the sea. */
export function islandFactor(x, y) {
  const dx = (x - ISLAND.cx) / ISLAND.rx;
  const dy = (y - ISLAND.cy) / ISLAND.ry;
  return 1 - (dx * dx + dy * dy);
}

/** 'sea' | 'beach' | 'grass' | 'pool' — a tide pool is a shallow dip in the grass. */
export function terrainAt(x, y, pools) {
  const f = islandFactor(x, y);
  if (f <= 0) return 'sea';
  if (f < 0.14) return 'beach';
  for (let i = 0; i < pools.length; i += 1) {
    const p = pools[i];
    const dx = (x - p.x) / p.r;
    const dy = (y - p.y) / p.r;
    if (dx * dx + dy * dy < 1) return 'pool';
  }
  return 'grass';
}

function randomLandPoint(rng, minFactor, maxFactor) {
  for (let tries = 0; tries < 200; tries += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const reach = Math.sqrt(rng.range(minFactor, maxFactor));
    const x = ISLAND.cx + Math.cos(angle) * ISLAND.rx * reach;
    const y = ISLAND.cy + Math.sin(angle) * ISLAND.ry * reach;
    if (x > 40 && x < WORLD.width - 40 && y > 40 && y < WORLD.height - 40) return { x, y };
  }
  return { x: ISLAND.cx, y: ISLAND.cy };
}

function randomShorePoint(rng) {
  const angle = rng.range(0, Math.PI * 2);
  const reach = rng.range(0.86, 0.99);
  return {
    x: ISLAND.cx + Math.cos(angle) * ISLAND.rx * reach,
    y: ISLAND.cy + Math.sin(angle) * ISLAND.ry * reach,
  };
}

/**
 * Build the island for a seed: tide pools, scattered decoration (shells,
 * tufts, pebbles) and every gather node with its kind and position.
 * Wood washes up on the beach, kelp grows at the shore, clams hide in the
 * pools and on the sand, stone sits on the grass.
 */
export function buildIsland(rng) {
  const pools = [];
  for (let i = 0; i < 7; i += 1) {
    const p = randomLandPoint(rng, 0.15, 0.75);
    pools.push({ x: p.x, y: p.y, r: rng.range(46, 88) });
  }

  const decor = [];
  for (let i = 0; i < 150; i += 1) {
    const p = randomLandPoint(rng, 0.02, 0.97);
    decor.push({
      x: p.x,
      y: p.y,
      kind: rng.pick(['tuft', 'tuft', 'shell', 'pebble', 'flower']),
      phase: rng.range(0, Math.PI * 2),
      size: rng.range(0.7, 1.4),
    });
  }

  const nodes = [];
  let id = 0;
  const addNodes = (kind, count, place) => {
    for (let i = 0; i < count; i += 1) {
      const p = place();
      nodes.push({ id: id += 1, kind, x: p.x, y: p.y, amount: NODE[kind].yield, alive: true, regrowIn: 0 });
    }
  };
  addNodes('wood', NODE.wood.count, () => randomLandPoint(rng, 0.8, 0.97));
  addNodes('kelp', NODE.kelp.count, () => randomShorePoint(rng));
  addNodes('clam', NODE.clam.count, () => {
    if (rng.chance(0.5)) {
      const pool = pools[rng.int(0, pools.length - 1)];
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0, pool.r * 0.7);
      return { x: pool.x + Math.cos(a) * r, y: pool.y + Math.sin(a) * r };
    }
    return randomLandPoint(rng, 0.86, 0.97);
  });
  addNodes('stone', NODE.stone.count, () => randomLandPoint(rng, 0.1, 0.8));

  return { pools, decor, nodes };
}
