// All pitches are MIDI notes. A short lookahead keeps the pulse off the render clock.
(() => {
  const chords = [
    [33, 52, 57, 60, 67, 71],
    [29, 48, 57, 60, 64, 67],
    [36, 52, 55, 60, 64, 74],
    [31, 50, 55, 57, 62, 69]
  ];
  const melody = [69, 72, 76, 79, 81, 84, 88, 91];
  const arpeggios = [
    [1,3,2,4,1,3,5,2], [1,2,3,5,4,3,2,4], [3,2,1,3,4,5,2,1],
    [1,4,3,5,2,4,1,3], [1,3,5,4,3,5,2,3]
  ];
  let ctx, music, effects, timer, next, hat, step = 0, chapter = 0;
  let enabled = true, active = false, boosted = false;
  let impact, nextWarning = 0;

  function bus() {
    const node = ctx.createGain();
    node.connect(ctx.destination);
    return node;
  }

  function fade(node) {
    node.gain.setTargetAtTime(0, ctx.currentTime, .009);
    setTimeout(() => node.disconnect(), 100);
  }

  function note(out, start, pitch, volume, length, type = 'sine', slide = 0, attack = .008) {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    if (slide) {
      osc.detune.setValueAtTime(0, start);
      osc.detune.linearRampToValueAtTime(slide * 100, start + length * .65);
    }
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(volume, start + attack);
    amp.gain.exponentialRampToValueAtTime(.00005, start + length);
    osc.connect(amp).connect(out);
    osc.start(start);
    osc.stop(start + length + .01);
  }

  function hiHat(start, volume) {
    // Reuse a short high-frequency noise burst across all beats.
    if (!hat) {
      hat = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .075), ctx.sampleRate);
      const data = hat.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < data.length; i++) {
        const noise = Math.random() - .5;
        const t = i / ctx.sampleRate;
        data[i] = (noise - prev) * Math.min(1, t * 850) * Math.exp(-t * 85);
        prev = noise;
      }
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = hat;
    gain.gain.value = volume;
    src.connect(gain).connect(music);
    src.start(start);
  }

  function schedule() {
    const now = ctx.currentTime;
    const eighth = 30 / (104 + chapter * 2);
    const pattern = arpeggios[chapter % arpeggios.length];
    if (next < now) next = now + .01;
    while (next < now + .14) {
      const chord = chords[Math.floor(step / 16)], beat = step % 8;
      if (beat === 0) {
        for (const n of chord.slice(1)) note(music, next, n, .022, 3.2, 'sine', 0, .38);
      }
      if (beat % 2 === 0) {
        note(music, next, 49, beat === 0 ? .11 : .087, .19, 'sine', -21, .003);
        note(music, next + .06, chord[0], .085, .63, 'triangle', 0, .045);
      } else {
        hiHat(next, beat === 3 || beat === 7 ? .033 : .022);
        if (boosted || (chapter >= 5 && beat === 7)) hiHat(next + eighth / 2, .016);
        const n = chord[pattern[(step % 16 - 1) / 2]] + 12;
        note(music, next, n, .026, .66, chapter % 2 ? 'sine' : 'triangle');
        if (chapter >= 5 || boosted) note(music, next, n + 12, .008, .22);
        note(music, next + eighth * 1.5, n, .011, .56);
      }
      next += eighth;
      step = (step + 1) % 64;
    }
  }

  function sync() {
    if (!ctx) return;
    if (enabled && active && !effects) effects = bus();
    if ((!enabled || !active) && effects) {
      fade(effects);
      effects = null;
      nextWarning = 0;
    }
    if (active && enabled && !music) {
      music = bus();
      next = ctx.currentTime + .025;
      schedule();
      timer = setInterval(schedule, 65);
    } else if ((!active || !enabled) && music) {
      clearInterval(timer);
      fade(music);
      music = null;
    }
  }

  function chime(notes, interval, length) {
    if (!effects) return;
    const now = ctx.currentTime;
    notes.forEach((n, i) => {
      const start = now + interval * i;
      note(effects, start, n, .088, length);
      note(effects, start, n + 12, .025, length * .4);
      note(effects, start + .19, n, .017, length * .75);
    });
  }

  window.synth = {
    unlock() {
      if (!enabled) return;
      try {
        ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
        sync();
      } catch { /* Audio may be unavailable in an embedded browser. */ }
    },
    enable(value) { enabled = value; sync(); },
    playing(value) { active = value; sync(); },
    stage(value) {
      chapter = Math.max(0, Math.min(9, Math.floor(value) || 0));
    },
    boost(on) {
      if (boosted === on) return;
      boosted = on;
      if (!effects || !on) return;
      const t = ctx.currentTime;
      note(effects, t, 57, .045, .28, 'triangle', 12, .025);
      note(effects, t + .045, 64, .022, .3, 'sine', 12, .03);
    },
    hit(combo = 1, perfect) {
      const n = melody[Math.max(0, combo - 1) % melody.length];
      chime(perfect ? [n, n + 7, n + 12] : [n], .048, .53);
    },
    shield() {
      if (!effects) return;
      const t = ctx.currentTime;
      note(effects, t, 49, .086, .34, 'triangle', 26, .035);
      note(effects, t, 76, .046, .42, 'sine', 11, .063);
    },
    block() {
      if (!effects) return;
      const t = ctx.currentTime;
      note(effects, t, 68, .105, .17, 'triangle', -17, .002);
      note(effects, t + .022, 84, .047, .21, 'sine', 8, .004);
    },
    warning() {
      if (!effects || ctx.currentTime < nextWarning) return;
      const t = ctx.currentTime;
      nextWarning = t + .45;
      note(effects, t, 83, .067, .13, 'triangle', -4, .005);
    },
    crash() {
      if (!effects) return;
      // Low-passed noise leaves a short rumble after the initial impact.
      if (!impact) {
        impact = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .54), ctx.sampleRate);
        const samples = impact.getChannelData(0);
        let low = 0;
        for (let i = 0; i < samples.length; i++) {
          const age = i / ctx.sampleRate;
          low += (Math.random() * 2 - 1 - low) * (.045 + .85 * Math.exp(-age * 28));
          samples[i] = low * .22 * Math.min(1, age * 800) * Math.exp(-age * 9);
        }
      }
      const src = ctx.createBufferSource(), t = ctx.currentTime;
      src.buffer = impact;
      src.connect(effects);
      src.start(t);
      note(effects, t, 48, .18, .54, 'triangle', -24, .004);
      note(effects, t, 70, .08, .23, 'triangle', -33, .002);
    },
    miss() {
      if (effects) note(effects, ctx.currentTime, 55, .13, .32, 'triangle', -12);
    },
    level() { chime([69, 76, 79, 83, 88], .082, 1); },
    over() { step = 0; chime([64, 60, 57, 52, 45], .13, 1.2); }
  };
})();
