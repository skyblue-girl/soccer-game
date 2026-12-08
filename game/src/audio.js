// Sunset Strikers — all sound is synthesised in WebAudio. No audio files,
// no network: a kick is a filtered noise thump, the whistle is two tones,
// the goal is a rising cheer built from noise and voices, and the crowd is
// a low bed that swells when the ball is near a goal or goes in.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;
  let enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function noiseBuffer(seconds) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function thump(when, freq, dur, vol) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.35), when + dur);
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function noiseBurst(when, dur, vol, filterFreq, type = 'bandpass') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(when);
    src.stop(when + dur + 0.05);
  }

  function tone(when, freq, dur, vol, type = 'square') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, when);
    gain.gain.setValueAtTime(vol, when + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function startCrowd() {
    if (!ensure() || crowdNodes) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.035;
    src.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    src.start();
    crowdNodes = { src };
  }

  return {
    unlock() {
      resume();
      startCrowd();
    },
    setEnabled(v) {
      enabled = !!v;
      if (master) master.gain.value = enabled ? 0.5 : 0;
    },
    kick() {
      if (!enabled || !ensure()) return;
      resume();
      const t = ctx.currentTime;
      thump(t, 170, 0.12, 0.7);
      noiseBurst(t, 0.06, 0.25, 900);
    },
    pass() {
      if (!enabled || !ensure()) return;
      resume();
      thump(ctx.currentTime, 210, 0.08, 0.4);
    },
    tackle() {
      if (!enabled || !ensure()) return;
      resume();
      noiseBurst(ctx.currentTime, 0.09, 0.3, 500);
    },
    post() {
      if (!enabled || !ensure()) return;
      resume();
      const t = ctx.currentTime;
      tone(t, 620, 0.16, 0.25, 'triangle');
      tone(t, 930, 0.12, 0.18, 'triangle');
    },
    whistle(long) {
      if (!enabled || !ensure()) return;
      resume();
      const t = ctx.currentTime;
      const blow = (start, dur) => {
        tone(start, 2350, dur, 0.16);
        tone(start, 2510, dur, 0.1);
      };
      if (long) {
        blow(t, 0.5);
        blow(t + 0.6, 0.5);
        blow(t + 1.2, 0.9);
      } else {
        blow(t, 0.28);
      }
    },
    goal() {
      if (!enabled || !ensure()) return;
      resume();
      const t = ctx.currentTime;
      // A rising cheer: noise swelling up, then a whistle over it.
      noiseBurst(t, 1.6, 0.5, 700);
      noiseBurst(t + 0.1, 1.4, 0.35, 1400);
      tone(t + 0.15, 523, 0.5, 0.14, 'triangle');
      tone(t + 0.15, 659, 0.5, 0.14, 'triangle');
      tone(t + 0.15, 784, 0.6, 0.16, 'triangle');
      this.roar(1.4);
    },
    roar(seconds) {
      if (!enabled || !ensure() || !crowdGain) return;
      resume();
      const t = ctx.currentTime;
      const g = crowdGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.22, t + 0.12);
      g.linearRampToValueAtTime(0.035, t + Math.max(0.4, seconds));
    },
    setCrowd(level) {
      if (!ensure() || !crowdGain) return;
      const t = ctx.currentTime;
      crowdGain.gain.setTargetAtTime(0.02 + 0.06 * Math.max(0, Math.min(1, level)), t, 0.4);
    },
  };
}
