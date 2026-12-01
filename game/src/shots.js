// Screenshot scenes: each one plays the real rules forward from a fresh
// world for a fixed stretch, steered by a simple autopilot, so the frame is
// what a real game looks like at that moment and the same seed always gives
// the same frame. ?shot=cover|night|build|storm (with &seed=N) stages the
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for the screenshot tool.
import { DAY, LANTERN, PLAYER, RECIPES, STEP } from './config.js';
import { resetWorld, stepWorld } from './world.js';
import { craft, refuel } from './crafting.js';
import { SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;

/** The nearest living node of any kind, however far away. */
function nearestAliveNode(player, nodes) {
  let best = null;
  let bestD = Infinity;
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

/** Steer the keeper: gather the nearest node by day, hold the light by night. */
function autopilot(world) {
  const p = world.player;
  const night = world.phase === 'night' || world.phase === 'dusk';
  if (night) {
    // Stand just inside the light and swing at anything that comes close.
    const dx = LANTERN.x - p.x;
    const dy = LANTERN.y - p.y;
    const d = Math.hypot(dx, dy);
    let move = { x: 0, y: 0 };
    if (d > 130) move = { x: dx / d, y: dy / d };
    let swing = null;
    let nearest = null;
    let nearestD = PLAYER.swingRange + 20;
    for (const c of world.creatures) {
      if (c.state === 'dying') continue;
      const cd = Math.hypot(c.x - p.x, c.y - p.y);
      if (cd < nearestD) {
        nearestD = cd;
        nearest = c;
      }
    }
    if (nearest) swing = Math.atan2(nearest.y - p.y, nearest.x - p.x);
    return { move, gathering: false, swing };
  }
  const node = nearestAliveNode(p, world.island.nodes);
  if (!node) return { move: { x: 0, y: 0 }, gathering: false, swing: null };
  const dx = node.x - p.x;
  const dy = node.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < PLAYER.gatherRange * 0.8) return { move: { x: 0, y: 0 }, gathering: true, swing: null };
  return { move: { x: dx / d, y: dy / d }, gathering: false, swing: null };
}

/** Keeper chores at the lantern: press oil, feed the flame, cook a clam. */
function lanternChores(world) {
  const p = world.player;
  const near = Math.hypot(p.x - LANTERN.x, p.y - LANTERN.y) < 190;
  if (!near) return;
  if (p.inv.kelp >= 6) craft(world, RECIPES.oil);
  if (world.fuel < 75 && (p.inv.oil ?? 0) > 0) refuel(world);
  if (p.inv.clam >= 1 && p.hunger < 70) craft(world, RECIPES.cook);
}

/** Step the world for `seconds` under the autopilot, doing lantern chores on the way. */
function runFor(world, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    const pilot = autopilot(world);
    stepWorld(world, SAMPLE, pilot.move, pilot.gathering, pilot.swing);
    if (world.over) break;
    lanternChores(world);
  }
}

/** Walk the keeper to a spot (used to frame the shot after simulating). */
function walkTo(world, x, y, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    const p = world.player;
    const dx = x - p.x;
    const dy = y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) break;
    stepWorld(world, SAMPLE, { x: dx / d, y: dy / d }, false, null);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * The scenes, in screenshot order: cover (day, gathering at the lantern),
 * night (the light holding back the Drowned), build (spikes and a raised
 * lantern), storm (rain at dusk, torch lit, a Drowned closing in).
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'night') {
    runFor(world, DAY.dawn + DAY.day + DAY.dusk + 22);
    world.fuel = 55;
    walkTo(world, LANTERN.x + 110, LANTERN.y + 70, 4);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'build') {
    // Stage a well-stocked keeper, then let the autopilot do the building.
    const p = world.player;
    p.inv.wood = 16;
    p.inv.stone = 12;
    p.inv.kelp = 8;
    p.inv.clam = 4;
    p.inv.oil = 2;
    walkTo(world, LANTERN.x + 60, LANTERN.y + 40, 6);
    craft(world, RECIPES.upgrade);
    for (let i = 0; i < 4; i += 1) {
      p.facing = (i / 4) * Math.PI * 2;
      craft(world, RECIPES.spike);
    }
    craft(world, RECIPES.oil);
    refuel(world);
    runFor(world, 12);
    walkTo(world, LANTERN.x + 120, LANTERN.y + 90, 4);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'storm') {
    runFor(world, DAY.dawn + DAY.day + DAY.dusk + 14);
    // Light the torch after the simulation: its 70 seconds would otherwise
    // burn out before the frame is painted.
    const p = world.player;
    p.inv.wood = 4;
    p.inv.kelp = 4;
    walkTo(world, LANTERN.x + 60, LANTERN.y + 40, 5);
    craft(world, RECIPES.torch);
    // Stage the weather after the simulation: the in-world weather timer
    // would otherwise clear the rain before the frame is painted.
    world.weather = 'rain';
    world.rainToday = true;
    world.fuel = 30;
    return { screen: SCREEN_PLAY };
  }
  // Cover: a bright morning of gathering around the lantern.
  runFor(world, 42);
  world.fuel = 82;
  walkTo(world, LANTERN.x + 130, LANTERN.y + 80, 5);
  return { screen: SCREEN_PLAY };
}
