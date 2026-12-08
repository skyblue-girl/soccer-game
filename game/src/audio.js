// Sunset Strikers — every sound is synthesised with WebAudio: a kick thump, the
// referee's whistle, and the crowd's roar when the ball crosses the line. No
// audio files, nothing to load, nothing over the network.
export function createAudio() {
  let context = null;
  let crowdGain = null;
  let crowdSource = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      // A looped wash of filtered noise is the crowd bed; its gain follows excitement.
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      crowdSource = context.createBufferSource();
      crowdSource.buffer = buffer;
      crowdSource.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.0;
      crowdSource.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(context.destination);
      crowdSource.start();
    } catch {
      context = null;
    }
    return context;
  }

  function resume() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  /** The crowd bed rises with `level` (0 quiet, 1 roaring). */
  function setCrowd(level) {
    if (!context || !crowdGain) return;
    crowdGain.gain.setTargetAtTime(0.015 + level * 0.16, context.currentTime, 0.4);
  }

  function thump() {
    const ctx = ensure();
    if (!ctx) return;
    resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  }

  function whistle(blasts) {
    const ctx = ensure();
    if (!ctx) return;
    resume();
    const notes = blasts === 3 ? [0, 0.22, 0.44] : [0];
    const lengths = blasts === 3 ? [0.16, 0.16, 0.5] : [0.7];
    notes.forEach((start, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + start + 0.02);
      gain.gain.setValueAtTime(0.12, ctx.currentTime + start + lengths[i] - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + lengths[i]);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + lengths[i] + 0.05);
    });
  }

  function cheer() {
    const ctx = ensure();
    if (!ctx) return;
    resume();
    setCrowd(1);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  }

  return { resume, setCrowd, thump, whistle, cheer };
}
