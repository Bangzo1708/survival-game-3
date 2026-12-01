// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the world. ?shot=cover|night|build|storm (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, resetWorld, stepWorld, EVENT_BANISH, EVENT_HIT, EVENT_OVER, EVENT_PICKUP } from './world.js';
import { craft, eatCooked, recipeList, refuel } from './crafting.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
let muted = false;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest(), muted);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Day 1. Gather by day, hold the light by night.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`The light goes out. Score ${world.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleKeys() {
    const pressed = input.takePressed();
    if (screen !== SCREEN_PLAY) return;
    for (const recipe of recipeList()) {
      if (pressed.has(`Digit${recipe.key}`)) {
        const message = craft(world, recipe);
        if (message) {
          world.message = message;
          world.messageIn = 3;
          if (message.startsWith('Need') || message.startsWith('Craft at')) audio.denied();
          else audio.craft();
        }
      }
    }
    if (pressed.has('KeyR')) {
      const message = refuel(world);
      if (message) {
        world.message = message;
        world.messageIn = 3;
        if (message.startsWith('No fuel') || message.startsWith('Refuel at')) audio.denied();
        else audio.craft();
      }
    }
    if (pressed.has('KeyF')) {
      const message = eatCooked(world);
      if (message) {
        world.message = message;
        world.messageIn = 3;
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the island lives behind the title. A run that ends
      // behind the title starts over so the backdrop never freezes.
      if (world.over) resetWorld(world);
      stepWorld(world, STEP, { x: 0, y: 0 }, false, null);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const click = input.takeClick();
    let swing = null;
    if (click) {
      const point = renderer.worldPoint(click.x, click.y);
      swing = Math.atan2(point.y - world.player.y, point.x - world.player.x);
      audio.swing();
    }
    const events = stepWorld(world, STEP, input.direction(), input.gathering(), swing);
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_BANISH) audio.banish();
    if (world.phase === 'night' && world.messageIn <= 0 && world.creatures.length === 0 && world.spawnQueue === 0) {
      world.message = 'Dawn is coming. Hold on.';
      world.messageIn = 4;
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleKeys();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, muted);
  }

  // Leaving the tab pauses a running game rather than letting the night fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tidekeeper. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
