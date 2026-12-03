// COASTAL APEX — audio.js
// One job: WebAudio synth sounds — engine hum tied to speed, skid noise,
// lap chime, finish fanfare. No asset files. Everything is created lazily
// on the first user gesture; every call is safe when audio is unavailable.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return ctx !== null;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 70;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 35;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;
      engineOsc.connect(engineGain);
      engineOsc2.connect(g2);
      g2.connect(engineGain);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a bandpass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function blip(freq, dur, type = 'sine', vol = 0.18, when = 0) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {
      /* audio is best-effort */
    }
  }

  return {
    unlock() {
      if (ensure() && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    // Call every frame with the player's speed ratio 0..1 and drift state.
    update(speedRatio, drifting) {
      if (!ctx || muted) return;
      try {
        const f = 62 + speedRatio * 175;
        engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
        engineOsc2.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.05);
        engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, ctx.currentTime, 0.08);
        skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, ctx.currentTime, 0.05);
      } catch {
        /* best-effort */
      }
    },
    lap() {
      blip(880, 0.12);
      blip(1318, 0.16, 'sine', 0.15, 0.09);
    },
    bump() {
      blip(140, 0.09, 'triangle', 0.2);
    },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.28, 'triangle', 0.2, i * 0.13));
    },
    stopEngine() {
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
  };
}
