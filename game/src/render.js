// All drawing: the island, the sea, the lantern's light, the Drowned, the
// keeper, the weather, and the HUD — health, hunger, fuel, inventory and
// crafting — painted in the same hand-drawn art so the HUD reads as part of
// the world. Nothing here changes state; it only paints what the world holds.
import { DAY_TOTAL, ISLAND, LANTERN, PLAYER, WORLD } from './config.js';
import { daylightAt } from './world.js';
import { islandFactor, terrainAt } from './island.js';
import { canAfford, recipeList } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#1d2433';
const PARCHMENT = '#f4e8c8';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHeart(ctx, x, y, size, filled, ghost) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(8, 14);
  ctx.bezierCurveTo(0, 8, 1, 2, 4, 2);
  ctx.bezierCurveTo(6, 2, 7, 4, 8, 5);
  ctx.bezierCurveTo(9, 4, 10, 2, 12, 2);
  ctx.bezierCurveTo(15, 2, 16, 8, 8, 14);
  ctx.closePath();
  ctx.fillStyle = filled ? '#e5484d' : ghost ? 'rgba(229,72,77,0.25)' : 'rgba(20,24,36,0.55)';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(20,24,36,0.7)';
  ctx.stroke();
  ctx.restore();
}

/** Small pictogram for an inventory item, drawn at (x, y) in a box of `size`. */
function drawItemIcon(ctx, kind, x, y, size) {
  const s = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(20,24,36,0.75)';
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2b';
    roundRect(ctx, -s * 0.42, -s * 0.16, s * 0.84, s * 0.32, s * 0.14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c89b5a';
    ctx.beginPath();
    ctx.arc(s * 0.42, 0, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'kelp') {
    ctx.strokeStyle = '#2e7d4f';
    ctx.lineWidth = s * 0.09;
    ctx.lineCap = 'round';
    for (const off of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.moveTo(off * s, s * 0.42);
      ctx.quadraticCurveTo(off * s + s * 0.16, 0, off * s, -s * 0.42);
      ctx.stroke();
    }
  } else if (kind === 'clam') {
    ctx.fillStyle = '#d9a7c7';
    ctx.beginPath();
    ctx.arc(0, s * 0.08, s * 0.36, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,24,36,0.5)';
    ctx.lineWidth = 1.4;
    for (const a of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * s * 0.1, s * 0.08);
      ctx.lineTo(Math.sin(a) * s * 0.3, -s * 0.22);
      ctx.stroke();
    }
  } else if (kind === 'stone') {
    ctx.fillStyle = '#8b93a3';
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, s * 0.2);
    ctx.lineTo(-s * 0.28, -s * 0.26);
    ctx.lineTo(s * 0.12, -s * 0.36);
    ctx.lineTo(s * 0.38, s * 0.05);
    ctx.lineTo(s * 0.2, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'oil') {
    ctx.fillStyle = '#3f7d5a';
    roundRect(ctx, -s * 0.2, -s * 0.3, s * 0.4, s * 0.62, s * 0.08);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c89b5a';
    ctx.fillRect(-s * 0.1, -s * 0.44, s * 0.2, s * 0.16);
  } else if (kind === 'cooked') {
    ctx.fillStyle = '#e8b04b';
    ctx.beginPath();
    ctx.arc(0, s * 0.1, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9a7c7';
    ctx.beginPath();
    ctx.arc(-s * 0.08, s * 0.02, s * 0.16, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  let view = { w: 1280, h: 720, scale: 1 };
  let lastCam = { x: 0, y: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
    view = { w, h, scale: dpr };
  }
  resize();
  window.addEventListener('resize', resize);

  function camera(state) {
    const p = state.player;
    const shakeX = state.shake > 0 ? Math.sin(state.time * 61) * state.shake * 14 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 53) * state.shake * 14 : 0;
    const x = Math.max(0, Math.min(WORLD.width - view.w, p.x - view.w / 2 + shakeX));
    const y = Math.max(0, Math.min(WORLD.height - view.h, p.y - view.h / 2 + shakeY));
    return { x, y };
  }

  function drawWater(cam, t) {
    ctx.fillStyle = '#1d6f8e';
    ctx.fillRect(0, 0, view.w, view.h);
    // Slow rolling swell, drawn as long soft bands.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i += 1) {
      const baseY = ((i * 173 + t * 12) % (view.h + 120)) - 60;
      ctx.beginPath();
      for (let x = -20; x <= view.w + 20; x += 40) {
        const y = baseY + Math.sin((x + cam.x) * 0.012 + i * 1.7 + t * 0.7) * 9;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Foam where the sea meets the sand.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.08) {
      const r = 1 + Math.sin(a * 3 + t * 0.9) * 0.012;
      const x = ISLAND.cx + Math.cos(a) * ISLAND.rx * r - cam.x;
      const y = ISLAND.cy + Math.sin(a) * ISLAND.ry * r - cam.y;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  function drawIsland(cam, state) {
    const t = state.time;
    // Sand ring, then grass, painted as two ellipses.
    ctx.fillStyle = '#e0c078';
    ctx.beginPath();
    ctx.ellipse(ISLAND.cx - cam.x, ISLAND.cy - cam.y, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7fae56';
    ctx.beginPath();
    ctx.ellipse(ISLAND.cx - cam.x, ISLAND.cy - cam.y, ISLAND.rx * 0.86, ISLAND.ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    // Grass mottling.
    ctx.fillStyle = 'rgba(90,140,60,0.35)';
    for (let i = 0; i < 60; i += 1) {
      const a = i * 2.39996;
      const r = Math.sqrt(((i * 37) % 100) / 100);
      const x = ISLAND.cx + Math.cos(a) * ISLAND.rx * 0.8 * r - cam.x;
      const y = ISLAND.cy + Math.sin(a) * ISLAND.ry * 0.8 * r - cam.y;
      ctx.beginPath();
      ctx.arc(x, y, 26 + (i % 5) * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tide pools.
    for (const pool of state.island.pools) {
      ctx.fillStyle = '#4fa8c9';
      ctx.beginPath();
      ctx.ellipse(pool.x - cam.x, pool.y - cam.y, pool.r, pool.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.ellipse(pool.x - cam.x - pool.r * 0.2, pool.y - cam.y - pool.r * 0.2, pool.r * 0.5, pool.r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Decoration: tufts, shells, pebbles, flowers.
    for (const d of state.island.decor) {
      const x = d.x - cam.x;
      const y = d.y - cam.y;
      if (x < -20 || x > view.w + 20 || y < -20 || y > view.h + 20) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = '#5d8f3e';
        ctx.lineWidth = 2;
        const sway = Math.sin(t * 1.4 + d.phase) * 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4 + sway, y - 10 * d.size);
        ctx.moveTo(x, y);
        ctx.lineTo(x + sway, y - 13 * d.size);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 4 + sway, y - 10 * d.size);
        ctx.stroke();
      } else if (d.kind === 'shell') {
        ctx.fillStyle = '#f2e3d0';
        ctx.beginPath();
        ctx.arc(x, y, 4 * d.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'pebble') {
        ctx.fillStyle = '#9aa1ad';
        ctx.beginPath();
        ctx.arc(x, y, 3.5 * d.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#e86a8a';
        ctx.beginPath();
        ctx.arc(x, y, 3.5 * d.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4e8c8';
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawNodes(cam, state) {
    for (const node of state.island.nodes) {
      if (!node.alive) continue;
      const x = node.x - cam.x;
      const y = node.y - cam.y;
      if (x < -40 || x > view.w + 40 || y < -40 || y > view.h + 40) continue;
      const bob = Math.sin(state.time * 2 + node.id) * 2;
      if (node.kind === 'wood') {
        ctx.fillStyle = '#8a5a2b';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(0.5 + node.id * 0.13);
        roundRect(ctx, -20, -6, 40, 12, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,36,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#c89b5a';
        ctx.beginPath();
        ctx.arc(20, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (node.kind === 'kelp') {
        ctx.strokeStyle = '#2e7d4f';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        for (const off of [-9, 0, 9]) {
          ctx.beginPath();
          ctx.moveTo(x + off, y + 8);
          ctx.quadraticCurveTo(x + off + 8, y - 10, x + off + Math.sin(state.time + node.id) * 4, y - 26 + bob);
          ctx.stroke();
        }
      } else if (node.kind === 'clam') {
        ctx.fillStyle = '#d9a7c7';
        ctx.beginPath();
        ctx.arc(x, y + bob * 0.4, 11, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,36,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#8b93a3';
        ctx.beginPath();
        ctx.moveTo(x - 13, y + 7);
        ctx.lineTo(x - 10, y - 9);
        ctx.lineTo(x + 5, y - 13);
        ctx.lineTo(x + 14, y + 2);
        ctx.lineTo(x + 7, y + 11);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,36,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // A soft glint so a gatherable reads at a glance.
      ctx.fillStyle = 'rgba(255,240,170,0.85)';
      ctx.beginPath();
      ctx.arc(x, y - 24, 2.5 + Math.sin(state.time * 3 + node.id) * 1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gather progress ring over the node being worked.
    const p = state.player;
    if (p.gatherTarget && p.gatherIn > 0) {
      const n = p.gatherTarget;
      const x = n.x - cam.x;
      const y = n.y - cam.y;
      ctx.strokeStyle = 'rgba(20,24,36,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(x, y, 24, -Math.PI / 2, -Math.PI / 2 + (p.gatherIn / PLAYER.gatherSeconds) * Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawLantern(cam, state) {
    const x = LANTERN.x - cam.x;
    const y = LANTERN.y - cam.y;
    const flicker = state.fuel > 0
      ? 1 + Math.sin(state.time * 9) * 0.03 + Math.sin(state.time * 23) * 0.02
      : 1;
    // Stone base and iron post.
    ctx.fillStyle = '#7d838f';
    ctx.beginPath();
    ctx.ellipse(x, y + 26, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(x - 5, y - 58, 10, 84);
    // The lamp room: warm glass while fuel lasts, cold dark when it is out.
    const glow = state.fuel > LANTERN.flickerBelow ? '#ffd94d' : state.fuel > 0 ? '#ff9d45' : '#2c3242';
    ctx.fillStyle = glow;
    ctx.save();
    ctx.translate(x, y - 66);
    ctx.scale(flicker, flicker);
    ctx.beginPath();
    ctx.moveTo(-16, 8);
    ctx.lineTo(-11, -14);
    ctx.lineTo(11, -14);
    ctx.lineTo(16, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2c3242';
    ctx.beginPath();
    ctx.moveTo(-19, -78);
    ctx.lineTo(19, -78);
    ctx.lineTo(12, -92);
    ctx.lineTo(-12, -92);
    ctx.closePath();
    ctx.fill();
    // Level pips on the post.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < state.lanternLevel ? '#ffd94d' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(x + (i - 1) * 14, y + 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.fuel > 0) {
      ctx.fillStyle = 'rgba(255,217,77,0.16)';
      ctx.beginPath();
      ctx.arc(x, y - 66, state.lanternRadius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSpikes(cam, state) {
    for (const s of state.spikes) {
      const x = s.x - cam.x;
      const y = s.y - cam.y;
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8dde6';
      ctx.strokeStyle = 'rgba(20,24,36,0.6)';
      ctx.lineWidth = 1.5;
      for (const [ox, oy, h] of [[-10, 0, 22], [0, -4, 28], [10, 0, 22]]) {
        ctx.beginPath();
        ctx.moveTo(x + ox - 5, y + oy + 6);
        ctx.lineTo(x + ox, y + oy - h);
        ctx.lineTo(x + ox + 5, y + oy + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function drawCreatures(cam, state) {
    for (const c of state.creatures) {
      const x = c.x - cam.x;
      const y = c.y - cam.y;
      if (x < -60 || x > view.w + 60 || y < -60 || y > view.h + 60) continue;
      const fade = c.state === 'dying' ? Math.max(0, c.dyingIn / 0.7) : 1;
      const bob = Math.sin(state.time * 3 + c.wobble) * 3;
      ctx.save();
      ctx.globalAlpha = fade;
      // Shadow body.
      ctx.fillStyle = c.kind === 'tidewraith' ? '#232a3d' : '#161b28';
      ctx.beginPath();
      ctx.ellipse(x, y + bob * 0.3, c.radius, c.radius * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ragged cloak hem.
      ctx.beginPath();
      ctx.moveTo(x - c.radius, y + 6);
      for (let i = 0; i <= 4; i += 1) {
        ctx.lineTo(x - c.radius + (i * c.radius * 2) / 4, y + 16 + (i % 2 === 0 ? 6 : 0));
      }
      ctx.lineTo(x + c.radius, y + 6);
      ctx.closePath();
      ctx.fill();
      // Eyes: two cold glints, the one thing that shines in the dark.
      const eyeColor = c.state === 'hunt' ? '#ff5a4d' : '#9fe8ff';
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(x - 6, y - 4 + bob * 0.3, 3.2, 0, Math.PI * 2);
      ctx.arc(x + 6, y - 4 + bob * 0.3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Health ticks over a hurt creature.
      if (c.hp < c.maxHp && c.state !== 'dying') {
        ctx.fillStyle = 'rgba(20,24,36,0.6)';
        ctx.fillRect(x - 16, y - c.radius - 14, 32, 5);
        ctx.fillStyle = '#e5484d';
        ctx.fillRect(x - 16, y - c.radius - 14, 32 * (c.hp / c.maxHp), 5);
      }
      ctx.restore();
    }
    // Embers left by banished Drowned.
    for (const e of state.embers) {
      const x = e.x - cam.x;
      const y = e.y - cam.y;
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.life / 0.8);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(x, y, 6 + Math.sin(state.time * 8) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer(cam, state) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const walk = p.moving ? Math.sin(state.time * 12) * 3 : 0;
    ctx.save();
    if (p.hurtFlash > 0) ctx.globalAlpha = 0.55 + Math.sin(state.time * 30) * 0.3;
    // Shadow.
    ctx.fillStyle = 'rgba(20,24,36,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#3f6fb5';
    ctx.beginPath();
    ctx.moveTo(x, y - 20 + walk * 0.3);
    ctx.quadraticCurveTo(x + 15, y - 4, x + 12, y + 14);
    ctx.lineTo(x - 12, y + 14);
    ctx.quadraticCurveTo(x - 15, y - 4, x, y - 20 + walk * 0.3);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#2c4f86';
    ctx.beginPath();
    ctx.arc(x, y - 18 + walk * 0.3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 3, y - 17 + walk * 0.3 + Math.sin(p.facing) * 3, 6, 0, Math.PI * 2);
    ctx.fill();
    // The keeper's hand lantern: a warm dot that swings with the walk.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 16, y + 2 + walk, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Hook swing arc.
    if (p.swingIn > 0.2) {
      const progress = 1 - p.swingIn / PLAYER.swingCooldown;
      ctx.strokeStyle = 'rgba(255,217,77,0.9)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER.swingRange * 0.8, p.swingAngle - 0.9 + progress * 1.2, p.swingAngle + 0.9 + progress * 1.2);
      ctx.stroke();
    }
    // Torch glow ring while a torch burns.
    if (p.torchIn > 0) {
      ctx.strokeStyle = 'rgba(255,180,80,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 26 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLighting(cam, state) {
    const daylight = daylightAt(state.clock);
    const darkness = 1 - daylight;
    if (darkness <= 0.02 && state.weather !== 'rain') return;
    lightCtx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, view.w, view.h);
    const baseAlpha = darkness * 0.82 + (state.weather === 'rain' ? 0.08 : 0);
    lightCtx.fillStyle = `rgba(8,12,28,${Math.min(0.88, baseAlpha)})`;
    lightCtx.fillRect(0, 0, view.w, view.h);
    lightCtx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, radius, strength) => {
      const x = wx - cam.x;
      const y = wy - cam.y;
      const g = lightCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(x, y, radius, 0, Math.PI * 2);
      lightCtx.fill();
    };
    const flicker = state.fuel > 0 ? 1 + Math.sin(state.time * 9) * 0.02 : 1;
    if (state.fuel > 0) punch(LANTERN.x, LANTERN.y - 66, state.lanternRadius * flicker, 0.96);
    const p = state.player;
    punch(p.x, p.y, 90, 0.55);
    if (p.torchIn > 0) punch(p.x, p.y, 150, 0.75);
    ctx.drawImage(lightCanvas, 0, 0, view.w, view.h);
    // Fog softens everything at dawn.
    if (state.fogToday && state.phase === 'dawn') {
      ctx.fillStyle = 'rgba(220,228,238,0.20)';
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function drawWeather(state) {
    if (state.weather !== 'rain') return;
    ctx.strokeStyle = 'rgba(180,200,220,0.5)';
    ctx.lineWidth = 1.5;
    const t = state.time;
    for (let i = 0; i < 70; i += 1) {
      const x = ((i * 173.3 + t * 420) % (view.w + 40)) - 20;
      const y = ((i * 97.7 + t * 640) % (view.h + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 18);
      ctx.stroke();
    }
  }

  function bar(ctx2, x, y, w, h, ratio, fill, back) {
    ctx2.fillStyle = back;
    roundRect(ctx2, x, y, w, h, h / 2);
    ctx2.fill();
    if (ratio > 0) {
      ctx2.fillStyle = fill;
      roundRect(ctx2, x + 2, y + 2, Math.max(4, (w - 4) * ratio), h - 4, (h - 4) / 2);
      ctx2.fill();
    }
    ctx2.strokeStyle = 'rgba(20,24,36,0.65)';
    ctx2.lineWidth = 2;
    roundRect(ctx2, x, y, w, h, h / 2);
    ctx2.stroke();
  }

  function drawHUD(state, best, muted) {
    const p = state.player;
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    // Top-left parchment panel: day, phase, light dial, score.
    const panelW = 300;
    ctx.fillStyle = 'rgba(244,232,200,0.94)';
    roundRect(ctx, 14, 12, panelW, 96, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 21px Georgia, serif';
    ctx.textBaseline = 'alphabetic';
    const phaseName = state.phase === 'night' ? 'Night' : state.phase === 'dusk' ? 'Dusk' : state.phase === 'dawn' ? 'Dawn' : 'Day';
    ctx.fillText(`Day ${state.day} — ${phaseName}`, 28, 40);
    // Sun/moon dial: a dot travelling the arc of the day.
    const dialX = 268;
    const dialY = 40;
    ctx.strokeStyle = 'rgba(20,24,36,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY + 8, 16, Math.PI, 0);
    ctx.stroke();
    const frac = state.clock / DAY_TOTAL;
    const a = Math.PI + frac * Math.PI;
    const dotX = dialX + Math.cos(a) * 16;
    const dotY = dialY + 8 + Math.sin(a) * 16;
    ctx.fillStyle = state.phase === 'night' ? '#c9d4e8' : '#f2a541';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
    ctx.fill();
    // Hearts: one heart per 20 health.
    const hearts = 5;
    for (let i = 0; i < hearts; i += 1) {
      const hpForHeart = Math.max(0, Math.min(20, p.hp - i * 20));
      drawHeart(ctx, 34 + i * 26, 66, 20, hpForHeart >= 20, hpForHeart > 0);
    }
    // Hunger bar beside the hearts.
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('FOOD', 168, 71);
    bar(ctx, 214, 58, 86, 14, p.hunger / 100, p.hunger < 25 ? '#e5484d' : '#e8a33d', 'rgba(20,24,36,0.25)');
    // Fuel gauge on its own parchment strip, so it reads at night too.
    ctx.fillStyle = 'rgba(244,232,200,0.94)';
    roundRect(ctx, 14, 112, 344, 32, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('LANTERN', 28, 133);
    const fuelColor = state.fuel <= LANTERN.flickerBelow ? '#e5484d' : '#ffb347';
    bar(ctx, 96, 122, 250, 14, state.fuel / 100, fuelColor, 'rgba(20,24,36,0.25)');
    if (state.fuel <= LANTERN.flickerBelow && state.fuel > 0 && Math.sin(state.time * 6) > 0) {
      ctx.fillStyle = '#e5484d';
      ctx.font = 'bold 14px Georgia, serif';
      ctx.fillText('FUEL LOW — press R', 366, 134);
    }
    // Score, top right.
    ctx.fillStyle = 'rgba(244,232,200,0.94)';
    roundRect(ctx, view.w - 214, 12, 200, 56, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,36,0.5)';
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(`Score ${state.score}`, view.w - 200, 36);
    ctx.font = '13px Georgia, serif';
    ctx.fillText(`Best ${best}   •   Banished ${state.banished}`, view.w - 200, 56);
    if (muted) {
      ctx.fillStyle = INK;
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('MUTED (M)', view.w - 200, 88);
    }

    // Bottom inventory strip: six slots, counts big enough to read small.
    const items = [
      ['wood', 'Wood', p.inv.wood],
      ['kelp', 'Kelp', p.inv.kelp],
      ['clam', 'Clam', p.inv.clam],
      ['stone', 'Stone', p.inv.stone],
      ['oil', 'Oil', p.inv.oil],
      ['cooked', 'Meals', p.cooked],
    ];
    const slot = 62;
    const stripW = items.length * slot + 12;
    const stripX = (view.w - stripW) / 2;
    const stripY = view.h - 74;
    ctx.fillStyle = 'rgba(29,36,51,0.88)';
    roundRect(ctx, stripX, stripY, stripW, slot, 10);
    ctx.fill();
    items.forEach(([kind, label, count], i) => {
      const cx = stripX + 6 + i * slot + slot / 2;
      drawItemIcon(ctx, kind, cx, stripY + 22, 26);
      ctx.fillStyle = count > 0 ? '#f4e8c8' : 'rgba(244,232,200,0.45)';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(count), cx, stripY + 52);
      ctx.restore();
      ctx.save();
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    });
    ctx.textAlign = 'left';

    // Crafting bar above the inventory: key, name, cost; dim when unaffordable.
    // The panel sizes itself to the text, so nothing ever runs off the edge.
    const recipes = recipeList();
    const craftY = view.h - 116;
    ctx.font = 'bold 13px Georgia, serif';
    const segments = ['Craft @ lantern:'];
    for (const recipe of recipes) {
      const costText = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
      segments.push(`[${recipe.key}] ${recipe.name} (${costText})`);
    }
    const gap = 18;
    const segWidths = segments.map((s) => ctx.measureText(s).width);
    const craftW = Math.min(view.w - 28, segWidths.reduce((a, b) => a + b, 0) + gap * (segments.length - 1) + 24);
    const craftX = (view.w - craftW) / 2;
    ctx.fillStyle = 'rgba(244,232,200,0.92)';
    roundRect(ctx, craftX, craftY, craftW, 34, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,36,0.5)';
    ctx.stroke();
    let cx = craftX + 12;
    ctx.fillStyle = INK;
    ctx.fillText(segments[0], cx, craftY + 22);
    cx += segWidths[0] + gap;
    for (let i = 0; i < recipes.length; i += 1) {
      const recipe = recipes[i];
      const afford = canAfford(state, recipe);
      ctx.fillStyle = afford.ok ? INK : 'rgba(29,36,51,0.4)';
      ctx.fillText(segments[i + 1], cx, craftY + 22);
      cx += segWidths[i + 1] + gap;
    }

    // Toast message, centre top.
    if (state.message && state.messageIn > 0) {
      ctx.font = 'bold 17px Georgia, serif';
      const w = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = 'rgba(29,36,51,0.88)';
      roundRect(ctx, (view.w - w) / 2, 120, w, 34, 9);
      ctx.fill();
      ctx.fillStyle = '#f4e8c8';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, view.w / 2, 143);
      ctx.textAlign = 'left';
    }
    // Controls hint, bottom right, small.
    ctx.fillStyle = 'rgba(244,232,200,0.85)';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · E gather · Space hook · R refuel · F eat · P pause', view.w - 14, view.h - 14);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.fillStyle = 'rgba(10,14,26,0.45)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('TIDEKEEPER', view.w / 2, view.h / 2 - 90);
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('Last Light of the Shallows', view.w / 2, view.h / 2 - 52);
    ctx.font = '17px Georgia, serif';
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText('Keep the lantern burning. Gather by day, hold the light by night,', view.w / 2, view.h / 2 + 6);
    ctx.fillText('and do not let the Drowned take the dark.', view.w / 2, view.h / 2 + 30);
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('Press Space or click to begin', view.w / 2, view.h / 2 + 78);
    ctx.font = '14px Georgia, serif';
    ctx.fillStyle = 'rgba(244,232,200,0.85)';
    ctx.fillText('WASD move · E gather · Space swing the hook · 1–5 craft at the lantern · R refuel · F eat', view.w / 2, view.h / 2 + 108);
    if (best > 0) {
      ctx.fillText(`Best score: ${best}`, view.w / 2, view.h / 2 + 132);
    }
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.fillStyle = 'rgba(10,14,26,0.6)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('Paused', view.w / 2, view.h / 2);
    ctx.font = '17px Georgia, serif';
    ctx.fillText('Press P or Space to keep the watch.', view.w / 2, view.h / 2 + 34);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawOver(state, best) {
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.fillStyle = 'rgba(10,14,26,0.72)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('The light goes out.', view.w / 2, view.h / 2 - 70);
    ctx.font = 'italic 21px Georgia, serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('The Drowned take the shallows.', view.w / 2, view.h / 2 - 34);
    ctx.font = '19px Georgia, serif';
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText(`You kept the light for ${state.day} day${state.day === 1 ? '' : 's'} · Banished ${state.banished} Drowned · Score ${state.score}`, view.w / 2, view.h / 2 + 12);
    ctx.fillText(`Best score: ${best}`, view.w / 2, view.h / 2 + 42);
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('Press Space to keep another watch', view.w / 2, view.h / 2 + 88);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  return {
    resize,
    view() {
      return { w: view.w, h: view.h };
    },
    /** The world point under a canvas point (CSS pixels), for mouse aiming. */
    worldPoint(sx, sy) {
      return { x: sx + lastCam.x, y: sy + lastCam.y };
    },
    /** Paint one frame: the world, its light, its weather, the HUD, the screen over it. */
    draw(state, screen, best, muted) {
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      const cam = camera(state);
      lastCam = cam;
      drawWater(cam, state.time);
      drawIsland(cam, state);
      drawNodes(cam, state);
      drawSpikes(cam, state);
      drawLantern(cam, state);
      drawCreatures(cam, state);
      drawPlayer(cam, state);
      drawLighting(cam, state);
      drawWeather(state);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
      } else if (screen === SCREEN_PAUSED) {
        drawHUD(state, best, muted);
        drawPaused();
      } else if (screen === SCREEN_OVER) {
        drawHUD(state, best, muted);
        drawOver(state, best);
      } else {
        drawHUD(state, best, muted);
      }
    },
  };
}
