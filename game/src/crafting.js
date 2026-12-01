// Crafting at the lantern: recipes turn what the keeper gathered into food,
// fuel, light and defences. Every recipe is a trade — the same wood that
// feeds the flame could have been a spike, the same kelp a torch or oil.
import { LANTERN, RECIPES, SCORE, SPIKE } from './config.js';

/** The recipes in HUD order, with their key bindings. */
export function recipeList() {
  return [RECIPES.cook, RECIPES.oil, RECIPES.torch, RECIPES.spike, RECIPES.upgrade];
}

/** Can the keeper afford this recipe right now? Names the missing resource. */
export function canAfford(state, recipe) {
  const inv = state.player.inv;
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((inv[item] ?? 0) < n) return { ok: false, missing: item };
  }
  if (recipe === RECIPES.upgrade && state.lanternLevel >= LANTERN.maxLevel) {
    return { ok: false, missing: 'max level' };
  }
  if (recipe === RECIPES.spike && state.spikes.length >= SPIKE.max) {
    return { ok: false, missing: 'spike limit' };
  }
  return { ok: true };
}

function pay(state, cost) {
  for (const [item, n] of Object.entries(cost)) state.player.inv[item] -= n;
}

/**
 * Run a recipe. Returns a short message for the toast line, or null when it
 * cannot run. Crafting needs the keeper near the lantern — the workbench is
 * the light itself.
 */
export function craft(state, recipe) {
  const nearLantern = Math.hypot(state.player.x - LANTERN.x, state.player.y - LANTERN.y) < 190;
  if (!nearLantern) return 'Craft at the lantern.';
  const afford = canAfford(state, recipe);
  if (!afford.ok) return `Need more ${afford.missing}.`;
  pay(state, recipe.cost);
  state.score += SCORE.perCraft;
  if (recipe === RECIPES.cook) {
    state.player.hunger = Math.min(100, state.player.hunger + recipe.hunger);
    state.player.cooked += 1;
    return 'Cooked a clam. Smells like low tide and hope.';
  }
  if (recipe === RECIPES.oil) {
    state.player.inv.oil = (state.player.inv.oil ?? 0) + recipe.oil;
    return 'Pressed a flask of kelp oil.';
  }
  if (recipe === RECIPES.torch) {
    state.player.torchIn = recipe.torchSeconds;
    return 'Torch bound. It walks with you now.';
  }
  if (recipe === RECIPES.spike) {
    const a = state.player.facing;
    state.spikes.push({
      x: state.player.x + Math.cos(a) * 44,
      y: state.player.y + Math.sin(a) * 44,
      hp: 3,
    });
    return 'Spike trap raised.';
  }
  if (recipe === RECIPES.upgrade) {
    state.lanternLevel += 1;
    state.lanternRadius = LANTERN.baseRadius + LANTERN.radiusPerLevel * state.lanternLevel;
    return `The lantern climbs higher. Its ring grows wider.`;
  }
  return null;
}

/** Pour fuel into the lantern: kelp oil first, driftwood when there is no oil. */
export function refuel(state) {
  const nearLantern = Math.hypot(state.player.x - LANTERN.x, state.player.y - LANTERN.y) < 190;
  if (!nearLantern) return 'Refuel at the lantern.';
  if (state.fuel >= LANTERN.maxFuel - 1) return 'The lantern is already full.';
  if ((state.player.inv.oil ?? 0) > 0) {
    state.player.inv.oil -= 1;
    state.fuel = Math.min(LANTERN.maxFuel, state.fuel + LANTERN.oilFuel);
    return 'Poured kelp oil into the lantern.';
  }
  if ((state.player.inv.wood ?? 0) > 0) {
    state.player.inv.wood -= 1;
    state.fuel = Math.min(LANTERN.maxFuel, state.fuel + LANTERN.woodFuel);
    return 'Fed driftwood to the flame. It burns fast and dirty.';
  }
  return 'No fuel. Kelp oil or driftwood.';
}

/** Eat a cooked clam from the pack, wherever the keeper stands. */
export function eatCooked(state) {
  if (state.player.cooked <= 0) return 'No cooked clams. Cook some at the lantern.';
  state.player.cooked -= 1;
  state.player.hunger = Math.min(100, state.player.hunger + 30);
  return 'Ate a cooked clam. +30 food.';
}
