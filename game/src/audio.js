// Tiny synthesised sound effects through WebAudio: no audio files, nothing
// to load over the network. Every sound is a short oscillator blip, so the
// game stays silent until the player first interacts (browsers require a
// gesture before audio may start).
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, seconds, type, slideTo) {
    if (muted || !ensure() || ctx.state === 'suspended') return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
      gain.gain.setValueAtTime(0.9, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + seconds + 0.02);
    } catch {
      // Audio is decoration; a failure here must never break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    pickup() { tone(660, 0.12, 'sine', 990); },
    craft() { tone(523, 0.1, 'triangle'); setTimeout(() => tone(784, 0.14, 'triangle'), 70); },
    hit() { tone(140, 0.18, 'sawtooth', 70); },
    swing() { tone(300, 0.08, 'square', 180); },
    banish() { tone(880, 0.2, 'sine', 220); },
    bell() { tone(392, 0.5, 'sine'); setTimeout(() => tone(311, 0.6, 'sine'), 180); },
    gameOver() { tone(220, 0.7, 'triangle', 110); },
    denied() { tone(180, 0.12, 'square', 140); },
  };
}
