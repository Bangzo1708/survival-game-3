// The Drowned: shadow tide-creatures that rise out of the sea at night and
// shuffle toward the light. They fear a burning lantern and will not cross
// its ring while the flame is strong; when the flame gutters, or when the
// keeper wanders out past the light, they come for the keeper instead.
import { CREATURE, ISLAND, LANTERN, WORLD } from './config.js';

/** How many Drowned rise on a given night. */
export function creaturesForNight(day) {
  return Math.min(CREATURE.baseCount + CREATURE.perDay * (day - 1), CREATURE.maxCount);
}

function spawnPoint(rng) {
  // Just offshore, somewhere around the island's rim.
  const angle = rng.range(0, Math.PI * 2);
  const reach = rng.range(1.02, 1.12);
  return {
    x: ISLAND.cx + Math.cos(angle) * ISLAND.rx * reach,
    y: ISLAND.cy + Math.sin(angle) * ISLAND.ry * reach,
  };
}

export function spawnCreature(rng, day, id) {
  const p = spawnPoint(rng);
  return {
    id,
    x: p.x,
    y: p.y,
    hp: CREATURE.hp + CREATURE.hpPerDay * (day - 1),
    maxHp: CREATURE.hp + CREATURE.hpPerDay * (day - 1),
    speed: CREATURE.speed + CREATURE.speedPerDay * (day - 1),
    radius: CREATURE.radius,
    // wander: drifting at the light's edge. hunt: closing on the keeper.
    // flee: driven back after a hard hit. dying: banished, fading out.
    state: 'wander',
    stateTime: 0,
    touchIn: 0,
    slowIn: 0,
    dyingIn: 0,
    wobble: rng.range(0, Math.PI * 2),
    kind: rng.pick(['drowned', 'drowned', 'drowned', 'tidewraith']),
  };
}

function distanceToLantern(c) {
  return Math.hypot(c.x - LANTERN.x, c.y - LANTERN.y);
}

/**
 * One step of one creature. It drifts toward the lantern, stops at the
 * light's edge while the flame holds, and hunts the keeper when the flame
 * is low or the keeper is out past the light. Returns 'banished' when a
 * dying creature has faded and should be removed.
 */
export function stepCreature(c, dt, state, rng) {
  c.stateTime += dt;
  c.touchIn = Math.max(0, c.touchIn - dt);
  c.slowIn = Math.max(0, c.slowIn - dt);
  if (c.state === 'dying') {
    c.dyingIn -= dt;
    return c.dyingIn <= 0 ? 'banished' : 'alive';
  }

  const speed = c.speed * (state.weather === 'rain' ? CREATURE.rainSpeedMultiplier : 1)
    * (c.slowIn > 0 ? 0.45 : 1);
  const lightRadius = state.lanternRadius;
  const flameStrong = state.fuel > LANTERN.flickerBelow;
  const distLight = distanceToLantern(c);
  const playerDist = Math.hypot(state.player.x - c.x, state.player.y - c.y);
  const playerOutside = Math.hypot(state.player.x - LANTERN.x, state.player.y - LANTERN.y) > lightRadius;

  // Decide what to chase.
  let tx = LANTERN.x;
  let ty = LANTERN.y;
  let hunting = false;
  if (c.state === 'flee') {
    if (c.stateTime > 0.9) {
      c.state = 'wander';
      c.stateTime = 0;
    } else {
      tx = c.x + (c.x - LANTERN.x);
      ty = c.y + (c.y - LANTERN.y);
    }
  } else if ((!flameStrong && distLight < lightRadius + 40) || (playerOutside && playerDist < 320)) {
    tx = state.player.x;
    ty = state.player.y;
    hunting = true;
    c.state = 'hunt';
  } else if (c.state === 'hunt' && playerDist > 420) {
    c.state = 'wander';
  }

  if (!hunting && flameStrong && distLight <= lightRadius + 6) {
    // Pace along the edge of the light, waiting for the flame to gutter.
    const angle = Math.atan2(c.y - LANTERN.y, c.x - LANTERN.x) + dt * 0.35;
    tx = LANTERN.x + Math.cos(angle) * (lightRadius + 14);
    ty = LANTERN.y + Math.sin(angle) * (lightRadius + 14);
  }

  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.hypot(dx, dy);
  if (d > 1) {
    const wobble = c.state === 'wander' ? Math.sin(state.time * 2 + c.wobble) * 0.3 : 0;
    const mx = dx / d;
    const my = dy / d;
    c.x += (mx + -my * wobble) * speed * dt;
    c.y += (my + mx * wobble) * speed * dt;
  }
  c.x = Math.max(20, Math.min(WORLD.width - 20, c.x));
  c.y = Math.max(20, Math.min(WORLD.height - 20, c.y));

  // A touch on the keeper hurts, then the creature needs a moment to strike again.
  if (playerDist < c.radius + 16 && c.touchIn <= 0 && c.state !== 'flee') {
    c.touchIn = CREATURE.touchCooldown;
    return 'hit';
  }
  return 'alive';
}

/** Hurt a creature; a killing blow starts its banishing fade. Returns true when it dies. */
export function hurtCreature(c, damage, fromX, fromY) {
  c.hp -= damage;
  if (c.hp <= 0) {
    c.state = 'dying';
    c.dyingIn = 0.7;
    return true;
  }
  // A solid hit drives it back toward the sea.
  const dx = c.x - fromX;
  const dy = c.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  c.x += (dx / d) * 26;
  c.y += (dy / d) * 26;
  c.state = 'flee';
  c.stateTime = 0;
  return false;
}
