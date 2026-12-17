import { createMusic } from './music.js';

const doc = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const booting = doc.classList.contains('boot');
const t0 = performance.now();

// The Buddhabrot fills this part of the complex plane (the worker uses the same).
const RE0 = -2.05, RE1 = 0.86, IM1 = 1.4;

// ---------- clock, in Bengaluru ----------

const clock = document.querySelector('.clock');
const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit', hour12: false,
});
const tick = () => {
    const p = Object.fromEntries(when.formatToParts(new Date()).map(x => [x.type, x.value]));
    clock.textContent = `${p.weekday} ${p.day} ${p.month} · ${p.hour}:${p.minute} IST`;
};
tick();
setInterval(tick, 15000);

console.log(
    '%cHi.%c\nThe particles settle on the Buddhabrot, traced live from escaping orbits of z → z² + c.\n'
    + 'Move over it to see the Julia set of each point. Hover the underlined words: each one\n'
    + 'reshapes the particles and brings in a part of the music.',
    'font: 20px sans-serif; color: #7aa8ff', 'font: 12px monospace',
);

// ---------- shapes ----------
// build(n) gives each particle a spot (y down); animate(t, f, raw), if present,
// moves those spots every frame; follow speeds particles up for shapes that move
// fast. Every shape is then scaled into the same box, so none crowds the screen.

const SIZE = 0.62;                               // half the box, as a share of the figure's half-height

const SHAPES = {
    sierpinski: {
        build(n) {
            const o = new Float32Array(n * 2), v = [[0, -0.92], [-1.02, 0.84], [1.02, 0.84]];
            let x = 0, y = 0;
            for (let k = -20; k < n; k++) {
                const [vx, vy] = v[(Math.random() * 3) | 0];
                x = (x + vx) / 2; y = (y + vy) / 2;
                if (k >= 0) { o[k * 2] = x; o[k * 2 + 1] = y; }
            }
            return o;
        },
    },
    phyllotaxis: {
        build(n) {
            const o = new Float32Array(n * 2);
            for (let k = 0; k < n; k++) {
                const r = 0.95 * Math.sqrt((k + 0.5) / n), a = k * 2.399963;
                o[k * 2] = Math.cos(a) * r; o[k * 2 + 1] = Math.sin(a) * r;
            }
            return o;
        },
    },
    scope: {                                     // an oscilloscope's 3:4 Lissajous figure
        build(n) {
            const o = new Float32Array(n * 2);
            for (let k = 0; k < n; k++) {
                const t = (k / n) * Math.PI * 2;
                o[k * 2] = Math.sin(3 * t + Math.PI / 2) * 0.95;
                o[k * 2 + 1] = Math.sin(4 * t) * 0.8;
            }
            return o;
        },
    },
    tree: trumpetTree(),
    lorenz: lorenzFlow(),
    early: rollercoaster(),
};

// Bengaluru's pink trumpet tree: bare branches, a canopy of blossom, petals
// drifting down onto a pink carpet underneath.
function trumpetTree() {
    let bark = 0, falling = [0, 0], tips = [];
    return {
        get split() { return bark; },
        accent: [150, 104, 118],                 // the bark, drawn in its own colour
        build(n) {
            const segs = [];
            tips = [];
            (function grow(x, y, a, len, depth) {
                const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
                segs.push([x, y, x2, y2, len, depth]);
                if (!depth) { tips.push([x2, y2]); return; }
                const spread = 0.38 + Math.random() * 0.24;
                grow(x2, y2, a - spread, len * (0.7 + Math.random() * 0.1), depth - 1);
                grow(x2, y2, a + spread, len * (0.7 + Math.random() * 0.1), depth - 1);
            })(0, 0.92, -Math.PI / 2, 0.42, 6);

            const o = new Float32Array(n * 2);
            bark = Math.round(n * 0.24);
            const drift = Math.round(n * 0.08), carpet = Math.round(n * 0.06), bloom = n - bark - drift - carpet;
            const weight = g => g[4] * (1 + g[5] * 0.5), total = segs.reduce((s, g) => s + weight(g), 0);
            let k = 0;
            for (; k < bark; k++) {                                   // branches, thicker near the trunk
                let r = Math.random() * total, g = segs[0];
                for (const s of segs) { r -= weight(s); if (r <= 0) { g = s; break; } }
                const u = Math.random(), w = (Math.random() - 0.5) * (0.006 + g[5] * 0.007);
                o[k * 2] = g[0] + (g[2] - g[0]) * u + w;
                o[k * 2 + 1] = g[1] + (g[3] - g[1]) * u;
            }
            for (; k < bark + bloom; k++) {                           // clusters of blossom at the tips
                const [tx, ty] = tips[(Math.random() * tips.length) | 0];
                const r = Math.sqrt(Math.random()) * 0.1, a = Math.random() * Math.PI * 2;
                o[k * 2] = tx + Math.cos(a) * r * 1.25;
                o[k * 2 + 1] = ty + Math.sin(a) * r - 0.02;
            }
            falling = [k, k + drift];
            for (; k < falling[1]; k++) {                             // petals on their way down
                o[k * 2] = (Math.random() - 0.5) * 1.4;
                o[k * 2 + 1] = Math.random() * 0.9;
            }
            for (; k < n; k++) {                                      // the carpet on the ground
                const g = (Math.random() + Math.random() + Math.random() - 1.5) * 0.6;
                o[k * 2] = g;
                o[k * 2 + 1] = 0.93 + Math.random() * 0.03;
            }
            return o;
        },
        animate(t, f, T) {
            for (let k = falling[0]; k < falling[1]; k++) {
                let x = T[k * 2] + Math.sin(t * 0.0013 + k) * 0.003 * f;
                let y = T[k * 2 + 1] + 0.0035 * f * (0.6 + (k % 7) / 10);
                if (y > 0.93) { [x, y] = tips[(Math.random() * tips.length) | 0]; }
                T[k * 2] = x; T[k * 2 + 1] = y;
            }
        },
    };
}

// The Lorenz attractor, alive: every particle rides the flow around both wings
// while the whole thing turns slowly in 3D.
function lorenzFlow() {
    let X, Y, Z;
    const project = (o, th) => {
        const c = Math.cos(th), s = Math.sin(th);
        for (let k = 0; k < X.length; k++) {
            o[k * 2] = (X[k] * c - Y[k] * s) / 24;
            o[k * 2 + 1] = -(Z[k] - 25) / 26;
        }
    };
    return {
        follow: 3,
        build(n) {
            X = new Float32Array(n); Y = new Float32Array(n); Z = new Float32Array(n);
            let x = 0.1, y = 0, z = 0;
            const step = (dt) => {
                const dx = 10 * (y - x), dy = x * (28 - z) - y, dz = x * y - (8 / 3) * z;
                x += dx * dt; y += dy * dt; z += dz * dt;
            };
            for (let k = 0; k < 1500; k++) step(0.006);
            for (let k = 0; k < n; k++) {
                step(0.006); step(0.006); step(0.006);
                X[k] = x; Y[k] = y; Z[k] = z;
            }
            const o = new Float32Array(n * 2);
            project(o, 0);
            return o;
        },
        animate(t, f, T) {
            const steps = Math.ceil(f), dt = (0.0042 * f) / steps;
            for (let k = 0; k < X.length; k++) {
                let x = X[k], y = Y[k], z = Z[k];
                for (let j = 0; j < steps; j++) {
                    const dx = 10 * (y - x), dy = x * (28 - z) - y, dz = x * y - (8 / 3) * z;
                    x += dx * dt; y += dy * dt; z += dz * dt;
                }
                X[k] = x; Y[k] = y; Z[k] = z;
            }
            project(T, t * 0.00022);
        },
    };
}

// Early: the start of a rollercoaster. A train clicks slowly up the lift hill,
// hangs at the crest, drops, runs the loop and comes round to do it again.
function rollercoaster() {
    const M = 1200, X = new Float32Array(M), Y = new Float32Array(M);   // the track, evenly spaced
    const CARS = 5;
    let supports = 0, rails = 0, length = 0, head = 0, hang = 0;
    let liftAt = 0, crestAt = 0, homeAt = 0, crestY = 0, along, lift;

    // a closed circuit: station, lift hill, crest, the drop, a loop, then the run home
    const KNOTS = [
        [-0.95, 0.62], [-0.75, 0.62], [-0.45, 0.05], [-0.25, -0.45], [-0.14, -0.6], [-0.02, -0.5],
        [0.12, 0.15], [0.28, 0.56], [0.52, 0.56], [0.7, 0.32], [0.7, 0.04], [0.52, -0.1], [0.36, 0.04],
        [0.36, 0.3], [0.55, 0.5], [0.85, 0.6], [0.98, 0.7], [0.85, 0.78], [0.2, 0.8], [-0.6, 0.8],
        [-0.95, 0.76], [-1.02, 0.68],
    ];

    function track() {
        const pts = [], K = KNOTS.length;
        for (let i = 0; i < K; i++) {                                   // closed Catmull-Rom spline
            const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(d => KNOTS[(i + d + K) % K]);
            for (let j = 0; j < 40; j++) {
                const t = j / 40, t2 = t * t, t3 = t2 * t;
                pts.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
                    + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)));
            }
        }
        const cum = [0];
        for (let i = 1; i <= pts.length; i++) {
            const [a, b] = [pts[i - 1], pts[i % pts.length]];
            cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
        }
        length = cum[cum.length - 1];
        for (let k = 0, i = 0; k < M; k++) {                            // resample by distance
            const d = (k / M) * length;
            while (cum[i + 1] < d) i++;
            const u = (d - cum[i]) / (cum[i + 1] - cum[i]), a = pts[i], b = pts[(i + 1) % pts.length];
            X[k] = a[0] + (b[0] - a[0]) * u; Y[k] = a[1] + (b[1] - a[1]) * u;
        }
        const nearest = (x, y) => { let best = 0, bd = Infinity; for (let k = 0; k < M; k++) { const d = (X[k] - x) ** 2 + (Y[k] - y) ** 2; if (d < bd) { bd = d; best = k; } } return best; };
        liftAt = nearest(-0.75, 0.62);
        homeAt = nearest(0.85, 0.6);
        crestAt = 0;
        for (let k = 0; k < M; k++) if (Y[k] < Y[crestAt]) crestAt = k;
        crestY = Y[crestAt];
    }

    // a point on the track, pushed `up` along its normal
    function on(i, up, out, k) {
        const a = ((i % M) + M) % M, i0 = a | 0, i1 = (i0 + 1) % M;
        const tx = X[i1] - X[i0], ty = Y[i1] - Y[i0], l = Math.hypot(tx, ty) || 1;
        out[k * 2] = X[i0] + (ty / l) * up;
        out[k * 2 + 1] = Y[i0] - (tx / l) * up;
    }

    return {
        follow: 3,
        get split() { return supports; },
        accent: [120, 140, 195],                 // the steel supports
        build(n) {
            track();
            const o = new Float32Array(n * 2);
            supports = Math.round(n * 0.12); rails = Math.round(n * 0.58);
            // supports: posts from the ride down to the ground
            const posts = [];
            for (let k = liftAt; k < homeAt; k += 28) {
                const inLoop = X[k] > 0.3 && X[k] < 0.75 && Y[k] < 0.45;
                if (Y[k] < 0.5 && !inLoop) posts.push([X[k], Y[k]]);
            }
            for (let k = 0; k < supports; k++) {
                const [x, y] = posts[k % posts.length];
                o[k * 2] = x; o[k * 2 + 1] = y + Math.random() * (0.82 - y);
            }
            // two rails, side by side
            for (let k = 0; k < rails; k++) on((k / rails) * M, k % 2 ? 0.012 : -0.012, o, supports + k);
            // the train's cars: each particle sits in one car, at a fixed spot inside it
            const riders = n - supports - rails;
            along = new Float32Array(riders); lift = new Float32Array(riders);
            for (let k = 0; k < riders; k++) { along[k] = Math.random(); lift[k] = 0.02 + Math.random() * 0.03; }
            head = liftAt;
            this.animate(0, 0, o);
            return o;
        },
        animate(t, f, raw) {
            // slow and steady up the chain lift, a breath at the top, then gravity
            const dt = f / 60;
            let v;
            if (head >= liftAt && head < crestAt) v = 0.22;
            else if (hang > 0) { v = 0.03; hang -= dt; }
            else if (head >= crestAt && head < homeAt) v = 0.25 + 2.4 * Math.sqrt(Math.max(0, Y[head | 0] - crestY));
            else v = 0.5;
            const before = head;
            head = (head + (v * dt * M) / length) % M;
            if (before < crestAt && head >= crestAt) hang = 0.6;
            const riders = along.length, carLen = (0.06 * M) / length, gap = (0.075 * M) / length;
            for (let k = 0; k < riders; k++) {
                const car = k % CARS;
                on(head - car * gap - along[k] * carLen, lift[k], raw, supports + rails + k);
            }
        },
    };
}

const TINT = {
    fog: [122, 168, 255], buddha: [122, 168, 255], julia: [175, 225, 255], early: [255, 214, 120],
    sierpinski: [242, 140, 40], phyllotaxis: [245, 204, 79], tree: [255, 135, 196], scope: [120, 220, 255],
    lorenz: [255, 96, 72],
};

// Which part of the music each word brings in.
const PART = { early: 'bells', sierpinski: 'kick', phyllotaxis: 'hats', tree: 'bass', scope: 'acid', lorenz: 'glitch' };

// ---------- particles ----------

const canvas = document.querySelector('.field');
const glow = document.querySelector('.glow');
const cval = document.querySelector('.cval');
const ctx = canvas.getContext('2d');
const N = coarse ? 2200 : 4200;
const P = new Float32Array(N * 2);        // positions
const V = new Float32Array(N * 2);        // velocity, for the boot burst
const T = new Float32Array(N * 2);        // targets
const K = new Float32Array(N);            // how eagerly each particle follows
for (let i = 0; i < N; i++) K[i] = 0.045 + Math.random() * 0.05;

let W = 0, H = 0, cx = 0, cy = 0, scale = 1, aspect = 2.8 / 2.91;
let mode = 'fog', prev = 0, energy = 0, split = 0;
const shapes = {}, tint = TINT.fog.slice();
let tintTo = TINT.fog, accent = TINT.fog;

function resize() {
    // Phones resize the viewport as the address bar slides; ignore that.
    if (W && innerWidth === W && Math.abs(innerHeight - H) < 160) return;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Wide screens: the figure takes the space right of the text column (33rem
    // plus page padding). Narrower ones stack it above the text, like a phone.
    const wide = W >= 1000;
    const textRight = Math.min(Math.max(20, W * 0.05), 56) + 33 * 16 + 24, room = W - textRight - 24;
    cx = wide ? textRight + room / 2 : W * 0.5;
    cy = wide ? H * 0.5 : H * 0.27;
    scale = wide ? Math.min((room / 2) * 0.95, H * 0.42) : Math.min(W * 0.4, H * 0.19);
    placeGlow();
    if (still) draw();
}
addEventListener('resize', resize);
resize();

if (booting) {
    // Everything starts in the spark at the centre of the screen, then bursts into fog.
    const sx = (W / 2 - cx) / scale, sy = (H / 2 - cy) / scale;
    for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2, v = 0.01 + Math.random() * 0.05;
        P[i * 2] = sx; P[i * 2 + 1] = sy;
        V[i * 2] = Math.cos(a) * v; V[i * 2 + 1] = Math.sin(a) * v;
    }
    const skip = () => { doc.classList.add('skip'); settle(); };
    addEventListener('keydown', skip, { once: true });
    addEventListener('pointerdown', skip, { once: true });
} else {
    for (let i = 0; i < N; i++) {
        P[i * 2] = (Math.random() * 2 - 1) * 1.5;
        P[i * 2 + 1] = (Math.random() * 2 - 1) * 1.2;
    }
}

function morph(name) {
    if (name === 'buddha' && !shapes.buddha) name = 'fog';
    if (name === mode) return;
    mode = name;
    const shape = SHAPES[name];
    if (shape) {
        shapes[name] ||= shape.build(N);
        fits[name] ||= fitOf(shapes[name]);
        place(name);
    } else if (name === 'buddha') T.set(shapes.buddha);
    else if (name === 'julia') juliaTargets();
    split = shape?.split || 0;
    accent = shape?.accent || TINT[name];
    tintTo = TINT[name];
    glow.classList.toggle('on', name === 'buddha');
    cval.classList.toggle('on', name === 'julia');
    if (still) { P.set(T); tint.splice(0, 3, ...tintTo); draw(); }
}

// Scale and centre a shape so its larger side fills the standard box.
const fits = {};
function fitOf(raw) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < raw.length; i += 2) {
        x0 = Math.min(x0, raw[i]); x1 = Math.max(x1, raw[i]);
        y0 = Math.min(y0, raw[i + 1]); y1 = Math.max(y1, raw[i + 1]);
    }
    const s = SIZE / Math.max((x1 - x0) / 2, (y1 - y0) / 2);
    return { s, ox: (-(x0 + x1) / 2) * s, oy: (-(y0 + y1) / 2) * s };
}

function place(name) {
    const raw = shapes[name], { s, ox, oy } = fits[name];
    for (let i = 0; i < raw.length; i += 2) { T[i] = raw[i] * s + ox; T[i + 1] = raw[i + 1] * s + oy; }
}

function frame(t) {
    // Motion is measured in 60 Hz frames, so it looks the same at any refresh rate.
    const f = prev ? Math.min(4, (t - prev) / 16.67) : 1;
    prev = t;
    if (SHAPES[mode]?.animate) { SHAPES[mode].animate(t, f, shapes[mode]); place(mode); }
    if (mode === 'julia' && juliaMoved) juliaTargets();
    step(t, f);
    draw();
    requestAnimationFrame(frame);
}

function step(t, f) {
    const ease = 1 - Math.pow(0.94, f), drag = Math.pow(0.95, f), jitter = 0.0016 * f;
    const follow = SHAPES[mode]?.follow || 1;
    for (let c = 0; c < 3; c++) tint[c] += (tintTo[c] - tint[c]) * ease;
    energy *= Math.pow(0.88, f);
    const fog = mode === 'fog';
    for (let i = 0; i < N; i++) {
        const a = i * 2;
        let x = P[a], y = P[a + 1];
        if (fog) {
            V[a] *= drag; V[a + 1] *= drag;
            x += (V[a] + Math.sin(t * 0.0003 + i) * 0.0015) * f;
            y += (V[a + 1] + Math.cos(t * 0.00037 + i * 1.3) * 0.0012) * f;
        } else {
            const k = 1 - Math.pow(1 - Math.min(0.9, K[i] * follow), f);
            x += (T[a] - x) * k + Math.sin(t * 0.0013 + i * 1.7) * jitter;
            y += (T[a + 1] - y) * k + Math.cos(t * 0.0011 + i * 2.3) * jitter;
        }
        P[a] = x; P[a + 1] = y;
    }
}

function draw() {
    // Fade the last frame instead of clearing it: soft trails.
    if (still) ctx.clearRect(0, 0, W, H);
    else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'lighter';
    const size = coarse ? 1.7 : 1.4, lift = 1 + energy * 0.7;   // the figure flares on each kick
    const alphas = [0.3, 0.5, 0.85];
    for (let grp = 0; grp < 3; grp++) {
        const alpha = Math.min(1, alphas[grp] * lift);
        // a shape can draw its first particles in a second colour (the tree's bark)
        if (split) {
            ctx.fillStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},${alpha})`;
            for (let i = grp; i < split; i += 3) ctx.fillRect(cx + P[i * 2] * scale, cy + P[i * 2 + 1] * scale, size, size);
        }
        ctx.fillStyle = `rgba(${tint[0] | 0},${tint[1] | 0},${tint[2] | 0},${alpha})`;
        for (let i = split + ((grp - (split % 3) + 3) % 3); i < N; i += 3) ctx.fillRect(cx + P[i * 2] * scale, cy + P[i * 2 + 1] * scale, size, size);
    }
}

// ---------- Julia sets: every point of the figure has one ----------
// Each particle keeps its own starting point and its own choice of square-root
// branches, and is pulled backwards through z → z² + c onto the Julia set of c.
// As c moves, every particle's spot moves smoothly with it.

const ZR = new Float32Array(N), ZI = new Float32Array(N), BRANCH = new Uint16Array(N);
for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 1.5;
    ZR[i] = Math.cos(a) * r; ZI[i] = Math.sin(a) * r; BRANCH[i] = (Math.random() * 65536) | 0;
}
let julia = [-0.75, 0.1], juliaMoved = false;

function juliaTargets() {
    const [cr, ci] = julia;
    juliaMoved = false;
    for (let i = 0; i < N; i++) {
        let x = ZR[i], y = ZI[i];
        for (let j = 0; j < 14; j++) {
            const a = x - cr, b = y - ci, m = Math.sqrt(a * a + b * b);
            let sr = Math.sqrt((m + a) / 2), si = Math.sqrt(Math.max(0, (m - a) / 2));
            if (b < 0) si = -si;
            if ((BRANCH[i] >> j) & 1) { sr = -sr; si = -si; }
            x = sr; y = si;
        }
        // drawn like the Buddhabrot: real axis vertical, negative at the top
        T[i * 2] = y / 2.6; T[i * 2 + 1] = x / 2.6;             // about the same size as the other shapes
    }
}

// The point of the figure under (px, py), or null when it's off the figure.
function pointAt(px, py) {
    const fx = (px - cx) / scale, fy = (py - cy) / scale;
    if (Math.abs(fx) > aspect * 0.8 || fy < -0.97 || fy > 0.95) return null;
    return [RE0 + ((fy + 1) / 2) * (RE1 - RE0), (fx / aspect) * IM1];
}

function explore(px, py) {
    if (hovered || focused || !shapes.buddha) return;           // a word has the stage
    const c = pointAt(px, py);
    if (c && (mode === 'buddha' || mode === 'julia')) {
        julia = c;
        juliaMoved = true;
        const n = v => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(3)}`;
        cval.textContent = `Julia set of c = ${n(c[0])} ${c[1] < 0 ? '−' : '+'} ${Math.abs(c[1]).toFixed(3)}i`;
        morph('julia');
        if (still) { juliaTargets(); P.set(T); draw(); }
    } else if (!c && mode === 'julia') morph('buddha');
}

addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') explore(e.clientX, e.clientY); }, { passive: true });
addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') explore(e.clientX, e.clientY); }, { passive: true });
doc.addEventListener('mouseleave', () => { if (mode === 'julia') morph('buddha'); });

// ---------- the Buddhabrot, from the worker ----------

// Place particles where orbits pass most often: weight each cell by its
// density, clipped at the 99.5th percentile so a few hot cells don't hog them.
function fromDensity({ density, gw, gh }) {
    const lit = [];
    for (let i = 0; i < density.length; i += 7) if (density[i] > 0) lit.push(density[i]);
    lit.sort((a, b) => a - b);
    const top = lit[Math.floor(lit.length * 0.995)] || 1, floor = top * 0.05;
    const cdf = new Float64Array(density.length);
    let acc = 0;
    for (let i = 0; i < density.length; i++) {
        const v = density[i];
        if (v > floor) acc += Math.pow(Math.min(v, top), 1.3);
        cdf[i] = acc;
    }
    const o = new Float32Array(N * 2);
    for (let k = 0; k < N; k++) {
        const r = Math.random() * acc;
        let lo = 0, hi = cdf.length - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
        o[k * 2] = (((lo % gw) + Math.random()) / gw - 0.5) * 2 * aspect;
        o[k * 2 + 1] = ((((lo / gw) | 0) + Math.random()) / gh - 0.5) * 2;
    }
    return o;
}

// The glow image spans the same figure units as the particles; the Julia readout sits under it.
function placeGlow() {
    Object.assign(glow.style, {
        left: `${cx - scale * aspect}px`, top: `${cy - scale}px`,
        width: `${2 * scale * aspect}px`, height: `${2 * scale}px`,
    });
    Object.assign(cval.style, { left: `${cx}px`, top: `${Math.min(H - 70, cy + scale + 14)}px` });
}

let settled = false;
function settle() {
    if (settled || !shapes.buddha) return;
    settled = true;
    if (mode === 'fog') morph('buddha');
}

if (window.Worker) {
    const worker = new Worker('worker.js');
    worker.onmessage = ({ data }) => {
        aspect = data.aspect;
        shapes.buddha = fromDensity(data);
        glow.width = data.gw; glow.height = data.gh;
        glow.getContext('2d').putImageData(new ImageData(data.glow, data.gw, data.gh), 0, 0);
        placeGlow();
        if (settled && mode === 'buddha') {
            T.set(shapes.buddha);
            if (still) { P.set(T); draw(); }
        }
        if (!settled) {
            const wait = booting ? Math.max(0, 1300 - (performance.now() - t0)) : 0;
            setTimeout(settle, doc.classList.contains('skip') ? 0 : wait);
        }
        if (data.done) worker.terminate();
    };
    worker.postMessage({ target: coarse ? 8e6 : 2e7, deadline: coarse ? 4000 : 3000 });
}
if (!still) requestAnimationFrame(frame);

// ---------- music: on by default, once the browser lets it play ----------

const button = document.querySelector('.sound');
const waves = button.querySelector('.waves');
const prompt = document.querySelector('.prompt');
const music = createMusic({
    onKick: () => {
        energy = 1;
        waves.animate([{ opacity: 1, transform: 'translateX(1.5px)' }, { opacity: 0.6, transform: 'none' }], { duration: 300, easing: 'ease-out' });
    },
});
let soundOn = localStorage.getItem('sound') !== 'off', unlocked = false;
if (coarse) prompt.textContent = 'Tap anywhere';

function showSound() {
    button.setAttribute('aria-pressed', String(soundOn));
    prompt.hidden = !soundOn || unlocked;
}
showSound();

function toggleSound() {
    soundOn = !soundOn;
    unlocked = true;
    localStorage.setItem('sound', soundOn ? 'on' : 'off');
    if (soundOn) music.wake(); else music.sleep();
    showSound();
}
button.addEventListener('click', toggleSound);

// Keys, like a console menu: arrows move between things, Enter opens, M mutes.
// (Registered before the unlock below, so the first M press wakes the sound rather than muting it.)
addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'm' || e.key === 'M') { if (unlocked) toggleSound(); return; }
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    const list = [...document.querySelectorAll('[data-shape], .card, .contact a')];
    const i = list.indexOf(document.activeElement);
    if (i < 0 && document.activeElement !== document.body) return;
    e.preventDefault();
    list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length].focus();
});

// Browsers only start audio after a click, tap or key press, so the first one wakes it.
const GESTURES = ['pointerup', 'keydown', 'touchend'];
function unlock(e) {
    if (button.contains(e.target)) return;         // the button handles itself
    unlocked = true;
    GESTURES.forEach(g => removeEventListener(g, unlock));
    if (soundOn) music.wake();
    showSound();
}
GESTURES.forEach(g => addEventListener(g, unlock));

document.addEventListener('visibilitychange', () => {
    if (document.hidden) music.sleep();
    else if (soundOn && unlocked) music.wake();
});

if (!coarse) addEventListener('pointermove', (e) => music.setTone(e.clientX / innerWidth), { passive: true });

// ---------- the words: reshape the particles, bring in a part ----------

let hovered = null, focused = null;
const update = () => {
    const el = hovered || focused, name = el ? el.dataset.shape : 'buddha';
    if (el) music.add(PART[name]);
    morph(name);
    dimOnScroll();
};
for (const el of document.querySelectorAll('[data-shape]')) {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovered = el; update(); } });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hovered = null; update(); } });
    el.addEventListener('mousedown', (e) => e.preventDefault());   // a mouse click shouldn't pin it
    el.addEventListener('focus', () => { focused = el; update(); });
    el.addEventListener('blur', () => { focused = null; update(); });
}

// On phones, fade the figure once the text scrolls over it.
function dimOnScroll() {
    doc.classList.toggle('dim', W < 1000 && scrollY > H * 0.3 && mode === 'buddha');
}
addEventListener('scroll', dimOnScroll, { passive: true });

// ---------- memory cards: a dub chord when you pick one up ----------

document.querySelectorAll('.card').forEach((card, i) => {
    card.addEventListener('pointerenter', () => music.card(i));
    card.addEventListener('focus', () => music.card(i));
});
