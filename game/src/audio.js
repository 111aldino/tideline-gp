// Procedural Web Audio: a low engine hum whose pitch follows the player's speed, short
// countdown blips, and a little finish arpeggio. No audio files, no network. Everything
// is guarded — if the browser has no AudioContext or the player never interacts, the
// game simply runs silent.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let started = false;

  /** Creates the context on first user interaction; safe to call repeatedly. */
  function ensureStarted() {
    if (started) return;
    started = true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
    } catch {
      context = null;
    }
  }

  /** Engine hum: pitch and volume follow speed; silent when stopped or paused. */
  function updateEngine(speedRatio, running) {
    if (!context || !engineOsc) return;
    try {
      const t = context.currentTime;
      const freq = 52 + speedRatio * 165;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      engineGain.gain.setTargetAtTime(running ? 0.028 + speedRatio * 0.05 : 0, t, 0.08);
    } catch {
      // Audio glitches must never stop the race.
    }
  }

  /** One short blip; `high` marks the GO light and the finish. */
  function blip(high) {
    if (!context) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'square';
      osc.frequency.value = high ? 880 : 440;
      gain.gain.setValueAtTime(0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (high ? 0.5 : 0.16));
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + (high ? 0.5 : 0.16));
    } catch {
      // Silent is fine.
    }
  }

  /** Finish jingle: three rising notes. */
  function finishJingle() {
    if (!context) return;
    try {
      [523, 659, 784].forEach((freq, i) => {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const start = context.currentTime + i * 0.13;
        gain.gain.setValueAtTime(0.07, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {
      // Silent is fine.
    }
  }

  return { ensureStarted, updateEngine, blip, finishJingle };
}
