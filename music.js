// Generative music, synthesised with Web Audio: no samples, no libraries.
// A soft pad starts with the sound. Each word you hover adds a part to the
// groove for a few bars, so wandering around the page builds a track:
// kick, hats, sub bass, an acid line, FM bells, and chaos-driven glitches.

const BPM = 118;
const SIXTEENTH = 60 / BPM / 4;
const SWING = 0.12;                  // every other 16th lands a little late
const BARS = 8;                      // how long a part plays after a hover

// Four chords, four bars each. root: bass note; pad: the voicing above it.
const CHORDS = [
    { root: 45, pad: [60, 64, 67, 71] },   // Am9
    { root: 41, pad: [57, 60, 64, 67] },   // Fmaj9
    { root: 48, pad: [59, 62, 64, 67] },   // Cmaj9
    { root: 43, pad: [57, 59, 62, 64] },   // G6/9
];
const BELLS = [69, 72, 74, 76, 79, 81, 84, 86, 88];   // A minor pentatonic, up high
const EUCLID = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0];   // five hits spread over sixteen
const RIFF = [0, 0, 12, 3, 7, 10, 12, 5, 15];

const mtof = m => 440 * 2 ** ((m - 69) / 12);

export function createMusic({ onKick } = {}) {
    let ctx = null, out, pump, verb, echo, noise, padOscs = [];
    let timer = 0, live = false, step = 0, next = 0;
    let acid = riff(), chaos = 0.41, tone = 0.5, bell = 4;
    const until = { bells: 0, kick: 0, hats: 0, bass: 0, acid: 0, glitch: 0 };

    // ---------- wiring ----------

    function build() {
        ctx = new AudioContext();
        out = gain(0.0001);
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        out.connect(comp).connect(ctx.destination);

        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const n = noise.getChannelData(0);
        for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

        // A long reverb from decaying noise, and a dotted-eighth echo that darkens as it repeats.
        verb = ctx.createConvolver();
        verb.buffer = impulse(3.5);
        verb.connect(gain(0.45)).connect(out);
        echo = ctx.createDelay(1);
        echo.delayTime.value = SIXTEENTH * 3;
        const damp = filter('lowpass', 2200), feedback = gain(0.4);
        echo.connect(damp).connect(feedback).connect(echo);
        echo.connect(gain(0.35)).connect(out);

        // The pad and bass run through here, so the kick can make them breathe.
        pump = gain(1);
        pump.connect(out);
        pad();
    }

    function impulse(seconds) {
        const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = buf.getChannelData(c);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
        }
        return buf;
    }

    function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
    function filter(type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
    function osc(type, f, t, stop) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(stop); return o; }

    // A gain that rises fast and falls away: the shape of every note.
    function env(t, peak, len) {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        return g;
    }

    function route(node, { to = out, wet = 0, echoes = 0 } = {}) {
        node.connect(to);
        if (wet) node.connect(gain(wet)).connect(verb);
        if (echoes) node.connect(gain(echoes)).connect(echo);
    }

    // ---------- instruments ----------

    function pad() {
        const lp = filter('lowpass', 800), lfo = ctx.createOscillator(), depth = gain(350), level = gain(0.035);
        lfo.frequency.value = 0.05;
        lfo.connect(depth).connect(lp.frequency);
        lfo.start();
        lp.connect(level);
        route(level, { to: pump, wet: 0.6 });
        padOscs = CHORDS[0].pad.flatMap(m => [-7, 7].map((cents) => {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = mtof(m);
            o.detune.value = cents;
            o.connect(lp);
            o.start();
            return o;
        }));
    }

    function retune(chord, t) {
        padOscs.forEach((o, i) => o.frequency.setTargetAtTime(mtof(chord.pad[i >> 1]), t, 0.5));
    }

    function kick(t) {
        const o = osc('sine', 160, t, t + 0.45), g = env(t, 0.9, 0.42);
        o.frequency.setValueAtTime(160, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        o.connect(g).connect(out);
        pump.gain.cancelScheduledValues(t);
        pump.gain.setValueAtTime(0.35, t);
        pump.gain.linearRampToValueAtTime(1, t + 0.3);
        if (onKick) setTimeout(onKick, Math.max(0, (t - ctx.currentTime) * 1000));
    }

    function hat(t, open) {
        const s = ctx.createBufferSource(), g = env(t, open ? 0.11 : 0.08, open ? 0.3 : 0.05);
        s.buffer = noise;
        s.connect(filter('highpass', 7500)).connect(g);
        route(g, { echoes: 0.15 });
        s.start(t, Math.random() * 0.5);
        s.stop(t + 0.35);
    }

    function bass(t, m) {
        const len = SIXTEENTH * 1.7, saw = osc('sawtooth', mtof(m), t, t + len), sub = osc('sine', mtof(m), t, t + len);
        const lp = filter('lowpass', 600, 4), g = env(t, 0.22, len);
        lp.frequency.setValueAtTime(700, t);
        lp.frequency.exponentialRampToValueAtTime(140, t + 0.15);
        saw.connect(lp).connect(g);
        sub.connect(g);
        route(g, { to: pump });
    }

    // A squelchy resonant line; the pointer's position opens the filter.
    function squelch(t, m, accent) {
        const o = osc('sawtooth', mtof(m), t, t + 0.25), lp = filter('lowpass', 400, 13), g = env(t, accent ? 0.1 : 0.06, 0.22);
        lp.frequency.setValueAtTime((400 + tone * 2600) * (accent ? 1.4 : 1), t);
        lp.frequency.exponentialRampToValueAtTime(180, t + 0.16);
        o.connect(lp).connect(g);
        route(g, { wet: 0.1, echoes: 0.3 });
    }

    function chime(t, m) {
        const f = mtof(m), c = osc('sine', f, t, t + 1.5), mod = osc('sine', f * 3.5, t, t + 1.5), index = ctx.createGain();
        index.gain.setValueAtTime(f * 2.2, t);
        index.gain.exponentialRampToValueAtTime(1, t + 0.6);
        mod.connect(index).connect(c.frequency);
        const g = env(t, 0.07, 1.4);
        c.connect(g);
        route(g, { wet: 0.5, echoes: 0.35 });
    }

    // Clicks, grains and zaps, placed left to right by the same chaos that picks them.
    function glitch(t, x) {
        const pan = ctx.createStereoPanner(), g = env(t, 0.1, 0.06);
        pan.pan.value = x * 2 - 1;
        const kind = (x * 31) % 3 | 0;
        if (kind === 0) {
            osc('square', 900 + x * 3000, t, t + 0.04).connect(g);
        } else if (kind === 1) {
            const s = ctx.createBufferSource();
            s.buffer = noise;
            s.connect(filter('bandpass', 500 + x * 6000, 8)).connect(g);
            s.start(t, Math.random() * 0.5);
            s.stop(t + 0.04);
        } else {
            const o = osc('sine', 2400, t, t + 0.08);
            o.frequency.exponentialRampToValueAtTime(80, t + 0.07);
            o.connect(g);
        }
        g.connect(pan);
        route(pan, { echoes: 0.3 });
    }

    // A dub-techno chord stab, for the memory cards.
    function stab(t, chord) {
        const lp = filter('lowpass', 1600, 2), g = env(t, 0.05, 0.6);
        lp.frequency.setValueAtTime(2400, t);
        lp.frequency.exponentialRampToValueAtTime(500, t + 0.4);
        chord.pad.forEach(m => [-9, 9].forEach((cents) => {
            const o = osc('sawtooth', mtof(m - 12), t, t + 0.7);
            o.detune.value = cents;
            o.connect(lp);
        }));
        lp.connect(g);
        route(g, { wet: 0.6, echoes: 0.5 });
    }

    function riffNote() {
        return Math.random() < 0.3 ? null : { note: RIFF[(Math.random() * RIFF.length) | 0] + 12, accent: Math.random() < 0.25 };
    }

    function riff() { return Array.from({ length: 16 }, riffNote); }

    // ---------- the sequencer ----------

    function schedule() {
        while (next < ctx.currentTime + 0.12) {
            play(step, next);
            next += SIXTEENTH * (step % 2 ? 1 - SWING : 1 + SWING);
            step++;
        }
    }

    function play(s, t) {
        const n = s % 16, bar = (s / 16) | 0, chord = CHORDS[((bar / 4) | 0) % 4];
        const on = part => until[part] > t;

        if (n === 0 && bar % 4 === 0) {
            retune(chord, t);
            // the acid line mutates a little every four bars
            for (let k = 0; k < 3; k++) acid[(Math.random() * 16) | 0] = riffNote();
        }
        if (on('kick') && n % 4 === 0) kick(t);
        if (on('hats')) {
            if (n % 4 === 2) hat(t, n === 14 && bar % 2 === 1);
            else if (Math.random() < 0.18) hat(t, false);
        }
        if (on('bass') && (n % 4 === 2 || n === 15)) bass(t, chord.root - 12 + (n === 10 ? 12 : 0));
        if (on('acid') && acid[n]) squelch(t, chord.root + acid[n].note, acid[n].accent);
        if (on('bells') && EUCLID[n]) {
            bell = Math.max(0, Math.min(BELLS.length - 1, bell + ((Math.random() * 5) | 0) - 2));
            chime(t, BELLS[bell]);
        }
        if (on('glitch')) {
            chaos = 3.91 * chaos * (1 - chaos);          // the logistic map: deterministic, never repeats
            if (chaos > 0.62) glitch(t, chaos);
        }
    }

    // ---------- what the page calls ----------

    return {
        // Must run inside a click or key press the first time: browsers insist.
        wake() {
            if (!ctx) build();
            ctx.resume();
            if (live) return;
            live = true;
            next = ctx.currentTime + 0.1;
            timer = setInterval(schedule, 25);
            out.gain.cancelScheduledValues(ctx.currentTime);
            out.gain.setTargetAtTime(0.8, ctx.currentTime, 0.6);
        },
        sleep() {
            if (!ctx || !live) return;
            live = false;
            clearInterval(timer);
            out.gain.cancelScheduledValues(ctx.currentTime);
            out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
            setTimeout(() => { if (!live) ctx.suspend(); }, 400);
        },
        // Bring a part in (or keep it going) for the next few bars.
        add(part) {
            if (!live || !(part in until)) return;
            const fresh = until[part] < ctx.currentTime;
            until[part] = ctx.currentTime + BARS * 16 * SIXTEENTH;
            if (part === 'acid' && fresh) acid = riff();
            if (part === 'bells') chime(next, BELLS[bell]);      // answer the hover right away
            if (part === 'glitch') glitch(next, Math.random());
        },
        card(i) {
            if (live) stab(next, CHORDS[i % CHORDS.length]);
        },
        setTone(x) { tone = x; },
        get live() { return live; },
    };
}
