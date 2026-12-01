// The world: one state object and one step function. The loop calls step()
// in fixed 1/60 s slices; step() advances the tide-day, the weather, the
// lantern's fuel, hunger and health, the Drowned, and every timer. Nothing
// here touches the DOM, so the same step can run in a browser or in a test.
import {
  CREATURE,
  DAY,
  DAY_TOTAL,
  LANTERN,
  NODE,
  PLAYER,
  SCORE,
  WEATHER,
} from './config.js';
import { createRandom } from './random.js';
import { buildIsland } from './island.js';
import { creaturesForNight, hurtCreature, spawnCreature, stepCreature } from './creatures.js';
import { createPlayer, gatherStep, movePlayer, swingHook } from './player.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_PICKUP = 4;
export const EVENT_BANISH = 8;
export const EVENT_DAWN = 16;

/** Phase of the tide-day at clock time t (seconds into the day). */
export function phaseAt(t) {
  if (t < DAY.dawn) return 'dawn';
  if (t < DAY.dawn + DAY.day) return 'day';
  if (t < DAY.dawn + DAY.day + DAY.dusk) return 'dusk';
  return 'night';
}

/** 0 = deep night, 1 = full day. Drives the renderer's light and sky. */
export function daylightAt(t) {
  const phase = phaseAt(t);
  if (phase === 'day') return 1;
  if (phase === 'night') return 0;
  if (phase === 'dawn') return t / DAY.dawn;
  const duskT = t - DAY.dawn - DAY.day;
  return 1 - duskT / DAY.dusk;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const island = buildIsland(rng);
  return {
    seed,
    rng,
    time: 0,
    day: 1,
    clock: DAY.dawn, // start at first light: morning of day one
    phase: 'day',
    weather: 'clear',
    weatherIn: rng.range(50, 90),
    rainToday: rng.chance(WEATHER.rainChancePerDay),
    fogToday: rng.chance(WEATHER.fogChancePerDay),
    player: createPlayer(),
    island,
    creatures: [],
    spikes: [],
    embers: [],
    fuel: 78,
    lanternLevel: 0,
    lanternRadius: LANTERN.baseRadius,
    score: 0,
    banished: 0,
    gathered: 0,
    crafted: 0,
    over: false,
    message: '',
    messageIn: 0,
    spawnQueue: 0,
    spawnIn: 0,
    nextCreatureId: 1,
    shake: 0,
  };
}

/** Start a fresh run on the same seed (title screen attract mode, restarts). */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

function setMessage(world, text, seconds = 4) {
  world.message = text;
  world.messageIn = seconds;
}

function rollWeather(world) {
  world.rainToday = world.rng.chance(WEATHER.rainChancePerDay);
  world.fogToday = world.rng.chance(WEATHER.fogChancePerDay);
  world.weather = 'clear';
  world.weatherIn = world.rng.range(50, 90);
}

function startNight(world) {
  world.spawnQueue = creaturesForNight(world.day);
  world.spawnIn = 1.5;
  setMessage(world, `Night ${world.day} falls. The Drowned are rising from the sea.`, 5);
}

function startDay(world) {
  world.day += 1;
  world.score += SCORE.perDay;
  rollWeather(world);
  setMessage(world, `Day ${world.day}. The tide is out — gather, build, and keep the light fed.`, 5);
}

/** Regrow a gathered node after its rest time, somewhere near where it was. */
function regrowNodes(world, dt) {
  for (const node of world.island.nodes) {
    if (node.alive) continue;
    node.regrowIn -= dt;
    if (node.regrowIn > 0) continue;
    node.alive = true;
    node.amount = NODE[node.kind].yield;
    node.x += world.rng.range(-30, 30);
    node.y += world.rng.range(-30, 30);
  }
}

function burnFuel(world, dt) {
  const night = world.phase === 'night' || world.phase === 'dusk';
  let rate = night ? LANTERN.burnPerSecondNight : LANTERN.burnPerSecondDay;
  if (world.weather === 'rain') rate *= LANTERN.rainBurnMultiplier;
  world.fuel = Math.max(0, world.fuel - rate * dt);
  if (world.fuel <= 0 && world.phase === 'night') {
    // A dead lantern at night is how runs end: the dark comes in.
    world.player.hp -= 2 * dt;
  }
}

/**
 * Advance the world one fixed step. `move` is a normalised {x, y} direction,
 * `gathering` holds E, `swing` is a swing request (or null). Returns an event
 * bitmask: hit, over, pickup, banish, dawn.
 */
export function stepWorld(world, dt, move, gathering, swingAngle) {
  if (world.over) return EVENT_NONE;
  let events = EVENT_NONE;
  world.time += dt;
  world.clock += dt;
  world.messageIn = Math.max(0, world.messageIn - dt);
  world.shake = Math.max(0, world.shake - dt * 3);

  const phase = phaseAt(world.clock);
  if (phase !== world.phase) {
    const was = world.phase;
    world.phase = phase;
    if (phase === 'night' && was === 'dusk') startNight(world);
    if (phase === 'dawn' && was === 'night') {
      events |= EVENT_DAWN;
      world.creatures.length = 0;
    }
    if (phase === 'day' && was === 'dawn') startDay(world);
  }
  if (world.clock >= DAY_TOTAL) {
    world.clock -= DAY_TOTAL;
  }

  // Weather: rain comes and goes inside a day; fog hangs over dawn.
  world.weatherIn -= dt;
  if (world.weatherIn <= 0) {
    if (world.weather === 'clear' && world.rainToday && world.phase !== 'night') {
      world.weather = 'rain';
      world.weatherIn = world.rng.range(WEATHER.rainMinSeconds, WEATHER.rainMaxSeconds);
      setMessage(world, 'Rain. The flame burns faster in the wet.', 4);
    } else {
      world.weather = 'clear';
      world.weatherIn = world.rng.range(50, 110);
    }
  }

  const player = world.player;
  player.swingIn = Math.max(0, player.swingIn - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.torchIn = Math.max(0, player.torchIn - dt);
  if (swingAngle !== null && swingAngle !== undefined) {
    const banished = swingHook(world, swingAngle);
    if (banished > 0) events |= EVENT_BANISH;
  }

  // Movement and gathering.
  movePlayer(player, move.x, move.y, dt, world.island.pools);
  if (gathering) {
    const node = gatherStep(player, world.island.nodes, dt);
    if (node) {
      node.alive = false;
      node.regrowIn = NODE[node.kind].respawnSeconds;
      player.inv[node.kind] = (player.inv[node.kind] ?? 0) + node.amount;
      world.gathered += node.amount;
      events |= EVENT_PICKUP;
    }
  } else {
    player.gatherTarget = null;
    player.gatherIn = 0;
  }

  // Hunger, health, and the slow cost of staying alive.
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerPerSecond * dt);
  if (player.hunger <= 0) player.hp -= PLAYER.starveDamagePerSecond * dt;
  else if (player.hunger > PLAYER.regenHungerAbove && player.hp < PLAYER.maxHp) {
    player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.regenPerSecond * dt);
  }

  burnFuel(world, dt);
  regrowNodes(world, dt);

  // Night spawns, one at a time so the player sees them rise.
  if (world.phase === 'night' && world.spawnQueue > 0) {
    world.spawnIn -= dt;
    if (world.spawnIn <= 0) {
      world.creatures.push(spawnCreature(world.rng, world.day, world.nextCreatureId += 1));
      world.spawnQueue -= 1;
      world.spawnIn = world.rng.range(1.2, 2.6);
    }
  }

  // The Drowned move, and spike traps bite the ones that step on them.
  for (let i = world.creatures.length - 1; i >= 0; i -= 1) {
    const c = world.creatures[i];
    const result = stepCreature(c, dt, world, world.rng);
    if (result === 'hit') {
      player.hp -= CREATURE.touchDamage;
      player.hurtFlash = 0.5;
      world.shake = 0.35;
      events |= EVENT_HIT;
    }
    if (result === 'banished') {
      world.creatures.splice(i, 1);
      world.banished += 1;
      continue;
    }
    for (const spike of world.spikes) {
      if (Math.hypot(c.x - spike.x, c.y - spike.y) < c.radius + 14 && c.state !== 'dying') {
        spike.hp -= 1;
        c.slowIn = 1.2;
        if (hurtCreature(c, 12, spike.x, spike.y)) {
          world.banished += 1;
          world.score += SCORE.perBanish;
          events |= EVENT_BANISH;
        }
        if (spike.hp <= 0) world.spikes.splice(world.spikes.indexOf(spike), 1);
        break;
      }
    }
  }

  for (let i = world.embers.length - 1; i >= 0; i -= 1) {
    world.embers[i].life -= dt;
    if (world.embers[i].life <= 0) world.embers.splice(i, 1);
  }

  if (player.hp <= 0) {
    player.hp = 0;
    world.over = true;
    events |= EVENT_OVER;
  }
  return events;
}
