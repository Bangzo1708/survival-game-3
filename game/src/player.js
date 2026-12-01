// The keeper: movement, gathering, and the lantern-hook swing. The player
// object holds the survival numbers (health, hunger, pack) and the momentary
// state (facing, swing, gather progress).
import { CREATURE, LANTERN, PLAYER, SCORE, WORLD } from './config.js';
import { hurtCreature } from './creatures.js';
import { terrainAt } from './island.js';

export function createPlayer() {
  return {
    x: LANTERN.x + 90,
    y: LANTERN.y + 60,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    facing: -Math.PI / 2,
    moving: false,
    inv: { wood: 0, kelp: 0, clam: 0, stone: 0, oil: 0 },
    cooked: 0,
    torchIn: 0,
    swingIn: 0,
    swingAngle: 0,
    gatherTarget: null,
    gatherIn: 0,
    hurtFlash: 0,
  };
}

/**
 * Move the keeper with a direction vector. The keeper wades slowly in the
 * sea and cannot leave the world; on land they walk at full speed.
 */
export function movePlayer(player, dx, dy, dt, pools) {
  const length = Math.hypot(dx, dy);
  player.moving = length > 0.01;
  if (!player.moving) return;
  const nx = dx / length;
  const ny = dy / length;
  player.facing = Math.atan2(ny, nx);
  const terrain = terrainAt(player.x, player.y, pools);
  const speed = PLAYER.speed * (terrain === 'sea' ? 0.55 : terrain === 'pool' ? 0.8 : 1);
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + nx * speed * dt));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y + ny * speed * dt));
  player.gatherTarget = null;
  player.gatherIn = 0;
}

/** The nearest living gather node within reach, or null. */
export function nearestNode(player, nodes) {
  let best = null;
  let bestD = PLAYER.gatherRange;
  for (const node of nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/**
 * Hold-to-gather: returns the node when its gather timer completes, so the
 * world can hand over the yield. Gathering takes a moment and stops if the
 * keeper walks away.
 */
export function gatherStep(player, nodes, dt) {
  const node = nearestNode(player, nodes);
  if (!node) {
    player.gatherTarget = null;
    player.gatherIn = 0;
    return null;
  }
  if (player.gatherTarget !== node) {
    player.gatherTarget = node;
    player.gatherIn = 0;
  }
  player.gatherIn += dt;
  if (player.gatherIn >= PLAYER.gatherSeconds) {
    player.gatherTarget = null;
    player.gatherIn = 0;
    return node;
  }
  return null;
}

/** The lantern-hook swing: hurts every Drowned inside the arc. Returns how many it banished. */
export function swingHook(state, angle) {
  const player = state.player;
  if (player.swingIn > 0) return 0;
  player.swingIn = PLAYER.swingCooldown;
  player.swingAngle = angle;
  player.facing = angle;
  let banished = 0;
  for (const c of state.creatures) {
    if (c.state === 'dying') continue;
    const d = Math.hypot(c.x - player.x, c.y - player.y);
    if (d > PLAYER.swingRange + c.radius) continue;
    const a = Math.atan2(c.y - player.y, c.x - player.x);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > PLAYER.swingArc / 2) continue;
    const died = hurtCreature(c, PLAYER.swingDamage, player.x, player.y);
    if (died) {
      banished += 1;
      state.score += SCORE.perBanish;
      state.fuel = Math.min(LANTERN.maxFuel, state.fuel + CREATURE.emberFuel);
      state.embers.push({ x: c.x, y: c.y, life: 0.8 });
    }
  }
  return banished;
}
