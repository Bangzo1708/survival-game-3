// Tuning and constants for Tidekeeper: Last Light of the Shallows.
// One place for every number the game balances on, so a balance pass edits
// this file and nothing else.
export const WORLD = { width: 2560, height: 1920 };
export const BEST_KEY = 'tidekeeper-best-score';
export const ISLAND = { cx: 1280, cy: 960, rx: 1060, ry: 770 };
export const STEP = 1 / 60;

// A full tide-day: dawn, day, dusk, night, in seconds. Night is when the
// Drowned come; day is when the keeper gathers and builds.
export const DAY = { dawn: 10, day: 90, dusk: 10, night: 60 };
export const DAY_TOTAL = DAY.dawn + DAY.day + DAY.dusk + DAY.night;

export const PLAYER = {
  radius: 16,
  speed: 235,
  maxHp: 100,
  maxHunger: 100,
  // Hunger drains to empty in about four minutes of play.
  hungerPerSecond: 100 / 240,
  // Health comes back slowly only while well fed.
  regenPerSecond: 1.6,
  regenHungerAbove: 55,
  starveDamagePerSecond: 3,
  gatherRange: 64,
  gatherSeconds: 0.8,
  swingRange: 78,
  swingArc: 1.9,
  swingCooldown: 0.45,
  swingDamage: 16,
};

export const LANTERN = {
  x: 1280,
  y: 960,
  maxFuel: 100,
  // Fuel burns through in about two and a half minutes of daylight,
  // much faster at night, faster still in rain.
  burnPerSecondDay: 100 / 150,
  burnPerSecondNight: 100 / 80,
  rainBurnMultiplier: 1.45,
  // Below this the light flickers and the Drowned dare to cross it.
  flickerBelow: 18,
  baseRadius: 265,
  radiusPerLevel: 65,
  maxLevel: 3,
  // Wood burns dirty and short; kelp oil is the real fuel.
  woodFuel: 12,
  oilFuel: 30,
};

// What a gather node yields, and how long until a new one grows back.
export const NODE = {
  wood: { count: 18, yield: 2, respawnSeconds: 70 },
  kelp: { count: 14, yield: 2, respawnSeconds: 65 },
  clam: { count: 14, yield: 1, respawnSeconds: 80 },
  stone: { count: 10, yield: 2, respawnSeconds: 100 },
};

export const RECIPES = {
  // key, name, cost, what it does. All crafting happens at the lantern.
  cook: { key: '1', name: 'Cook clam', cost: { clam: 1 }, hunger: 34, blurb: 'A hot meal. +34 food.' },
  oil: { key: '2', name: 'Kelp oil', cost: { kelp: 2 }, oil: 1, blurb: 'Fuel for the lantern.' },
  torch: { key: '3', name: 'Torch', cost: { wood: 1, kelp: 1 }, torchSeconds: 70, blurb: 'A small light that walks with you.' },
  spike: { key: '4', name: 'Spike trap', cost: { wood: 3, stone: 2 }, blurb: 'Hurts the Drowned that step on it.' },
  upgrade: { key: '5', name: 'Lantern up', cost: { wood: 6, stone: 4 }, blurb: 'A wider ring of light.' },
};

export const SPIKE = { max: 8, damage: 12, slowSeconds: 1.2 };
export const TORCH = { radius: 150 };
export const CREATURE = {
  baseCount: 2,
  perDay: 2,
  maxCount: 12,
  hp: 30,
  hpPerDay: 4,
  speed: 58,
  speedPerDay: 3,
  rainSpeedMultiplier: 1.12,
  radius: 17,
  touchDamage: 12,
  touchCooldown: 0.9,
  // A banished Drowned leaves an ember behind: a little fuel for the lantern.
  emberFuel: 6,
};
export const SCORE = { perDay: 100, perBanish: 10, perCraft: 5 };

export const WEATHER = {
  rainChancePerDay: 0.35,
  fogChancePerDay: 0.3,
  rainMinSeconds: 25,
  rainMaxSeconds: 55,
};
