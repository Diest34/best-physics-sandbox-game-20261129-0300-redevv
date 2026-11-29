// Sound, synthesised with WebAudio: no audio files, no network. A low thud when
// something lands hard, a snap when a beam breaks, a pop when a part spawns, and a
// little chime arpeggio when the star is collected. M starts muted; the M key and
// the mute button toggle it.
export function createSound() {
  let ctx = null;
  let muted = false;

  function audio() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + when;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, when = 0) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + when;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g);
    g.connect(ac.destination);
    src.start(t);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    thud() {
      tone(90, 0.12, 'sine', 0.18);
      noise(0.06, 0.08);
    },
    snap() {
      noise(0.09, 0.22);
      tone(320, 0.07, 'square', 0.06);
    },
    pop() {
      tone(520, 0.07, 'sine', 0.1);
    },
    blast() {
      noise(0.35, 0.3);
      tone(60, 0.3, 'sine', 0.25);
    },
    star() {
      tone(660, 0.12, 'sine', 0.14);
      tone(880, 0.12, 'sine', 0.14, 0.09);
      tone(1320, 0.2, 'sine', 0.14, 0.18);
    },
  };
}
