// Buddhabrot sampler.
// Traces escaping orbits of z -> z^2 + c and posts the density grid back, so
// the page can settle its particles onto the figure, plus a soft glow image
// of the figure to sit underneath them.

const GW = 256, GH = 266;          // density grid
const X0 = -1.4, X1 = 1.4;         // imaginary axis, left to right
const Y0 = -2.05, Y1 = 0.86;       // real axis, top to bottom (-2 at the top)
const SX = GW / (X1 - X0), SY = GH / (Y1 - Y0);
const MAX = 800;
const MIN = 30;                    // only orbits this long: they trace the figure's outline and folds

const density = new Float32Array(GW * GH);
const zr = new Float64Array(MAX), zi = new Float64Array(MAX);

onmessage = ({ data }) => run(data.target, data.deadline);

function run(target, deadline) {
    const t0 = performance.now();
    let samples = 0, posted = false;

    while (samples < target && performance.now() - t0 < deadline) {
        for (let s = 0; s < 20000; s++) {
            const cr = Math.random() * 3 - 2, ci = Math.random() * 3 - 1.5;

            // Skip the main cardioid and the period-2 bulb: they never escape.
            const q = (cr - 0.25) * (cr - 0.25) + ci * ci;
            if (q * (q + cr - 0.25) < 0.25 * ci * ci) continue;
            if ((cr + 1) * (cr + 1) + ci * ci < 0.0625) continue;

            let x = 0, y = 0, n = 0, escaped = false;
            for (; n < MAX; n++) {
                const t = x * x - y * y + cr;
                y = 2 * x * y + ci;
                x = t;
                zr[n] = x; zi[n] = y;
                if (x * x + y * y > 4) { escaped = true; break; }
            }
            if (!escaped || n < MIN) continue;

            // Plot the orbit and its mirror image across the real axis.
            for (let k = 0; k < n; k++) {
                const py = ((zr[k] - Y0) * SY) | 0;
                if (py < 0 || py >= GH) continue;
                const u = (zi[k] - X0) * SX, m = (-zi[k] - X0) * SX;
                if (u >= 0 && u < GW) density[py * GW + (u | 0)]++;
                if (m >= 0 && m < GW) density[py * GW + (m | 0)]++;
            }
        }
        samples += 20000;

        // One early pass so the particles can start gathering.
        if (!posted && performance.now() - t0 > 250) {
            posted = true;
            send(false);
        }
    }
    send(true);
}

function send(done) {
    const copy = density.slice(), glow = paint();
    postMessage({ gw: GW, gh: GH, aspect: (X1 - X0) / (Y1 - Y0), density: copy, glow, done }, [copy.buffer, glow.buffer]);
}

// Blue light that whitens where orbits crowd; brightness is stored as alpha.
function paint() {
    const lit = [];
    for (let i = 0; i < density.length; i += 5) if (density[i] > 0) lit.push(density[i]);
    lit.sort((a, b) => a - b);
    const top = lit[Math.floor(lit.length * 0.995)] || 1;
    const out = new Uint8ClampedArray(density.length * 4);
    for (let i = 0, j = 0; i < density.length; i++, j += 4) {
        const v = Math.pow(Math.min(1, density[i] / top), 0.8), w = v * v;
        out[j] = 122 + 133 * w; out[j + 1] = 168 + 87 * w; out[j + 2] = 255; out[j + 3] = 255 * v;
    }
    return out;
}
