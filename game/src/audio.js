// Ember Derby — synthesised sound, WebAudio only, no audio files.
// The context is created on the first player gesture; M mutes everything.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    if (typeof window === 'undefined' || !window.AudioContext) return false;
    ctx = new window.AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Crowd bed: looped filtered noise, quiet until excitement lifts it.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.015;
    noise.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    kick() {
      tone(140, 0.09, 'sine', 0.5, 55);
      noiseBurst(0.05, 0.25, 900);
    },
    bounce() {
      tone(95, 0.06, 'sine', 0.25, 60);
    },
    whistle(long) {
      tone(2350, long ? 0.7 : 0.22, 'square', 0.12);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.12), 260);
    },
    cheer() {
      noiseBurst(1.4, 0.5, 1100);
      noiseBurst(1.1, 0.35, 700);
    },
    click() {
      tone(660, 0.05, 'triangle', 0.2);
    },
    setCrowd(level) {
      if (!ensure()) return;
      crowdGain.gain.setTargetAtTime(0.015 + level * 0.05, ctx.currentTime, 0.4);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
  };
}
