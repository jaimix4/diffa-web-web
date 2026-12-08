/* Pellet injection into a tokamak pressure profile — a deliberately simple 1D model.
 *
 *   rho in [0, 1] (core -> edge), cylindrical, cell-centred finite volumes.
 *   n = n0 + dn,  T = T0 + dT,  drawn quantity p = n T (normalised, p0(0) = 1).
 *
 *   d(dn)/dt = (1/rho) d/drho (rho D   d(dn)/drho) - dn / tau_n
 *   d(dT)/dt = (1/rho) d/drho (rho chi d(dT)/drho) - dT / tau_T     dn = dT = 0 at rho = 1
 *
 * The background (n0, T0) is the steady state kept by sources we do not model; the
 * perturbations diffuse and relax back to it. chi > D and tau_T < tau_n: temperature
 * recovers faster than the deposited density leaves, so after the initial cooling the
 * pressure rises above the background before relaxing (as seen in experiments).
 *
 * Pellet: enters at rho = 1 with speed v and ablates with the neutral-gas-shielding
 * scaling  dr/dt ~ -n^(1/3) T^(5/3) r^(-2/3), so most material is deposited near the end
 * of its path where the plasma is hot. Each deposit is a Gaussian (width w) at the pellet
 * position and cools the plasma there adiabatically: n T is kept, minus a small ionisation
 * loss (fraction eps of the deposited fraction).
 *
 * Time is "display seconds": the numbers are tuned to read well on screen, not to a device.
 * Plain script (no ES modules) so index.html also works from file://.
 */
(function () {
"use strict";

const P = {
  N: 120,            // radial cells
  D: 0.004,          // particle diffusivity [1/s]
  chi: 0.015,        // heat diffusivity [1/s]
  tauN: 1.8,         // density relaxation [s]
  tauT: 0.3,         // temperature relaxation (heating) [s]
  period: 1.5,       // time between pellets [s]
  jitter: 0.35,      // +- relative jitter of the period
  v: 3.5,            // pellet speed [rho/s]
  k: 30,              // ablation constant (sets the penetration depth)
  size: 1.0,         // peak dn/n0 if the whole pellet were deposited at rho = 0.65
  sizeJitter: 0.25,
  w: 0.045,          // deposition width
  eps: 0.5,          // ionisation loss
  pTop: 0.8,         // p0(0) sits at this fraction of the height (sketch: 0.8)
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class PelletModel {
  constructor(seed = 7, params = {}) {
    const p = this.p = Object.assign({}, P, params);
    const N = p.N, h = this.h = 1 / N;
    this.rho = Float64Array.from({ length: N }, (_, i) => (i + 0.5) * h);
    // Background: n0 mildly peaked; T0 chosen so p0 = (1 - rho^1.5)^1.1, the sketch's shape
    // (almost straight from the top-left to the bottom-right corner, slightly convex).
    this.n0 = this.rho.map(r => 0.4 + 0.6 * (1 - r * r));
    const p0 = this.rho.map(r => Math.max(0.004, Math.pow(1 - Math.pow(r, 1.5), 1.1)));
    this.T0 = p0.map((v, i) => v / this.n0[i]);
    this.dn = new Float64Array(N);
    this.dT = new Float64Array(N);
    this.tmp = new Float64Array(N);
    this.rand = mulberry32(seed);
    this.t = 0;
    this.nextPellet = 0.25;
    this.pellet = null;            // { rho, r, amp } while ablating
    const dtMax = 0.4 * h * h / Math.max(p.D, p.chi);
    this.dtSub = dtMax;
    const nRef = this.at(this.n0, 0.65);
    this.ampRef = p.size * nRef;   // dn peak for a full pellet deposited at one spot
  }

  at(arr, r) {                     // linear interpolation on the cell centres
    const x = r / this.h - 0.5, i = Math.max(0, Math.min(this.p.N - 2, Math.floor(x)));
    const f = Math.max(0, Math.min(1, x - i));
    return arr[i] * (1 - f) + arr[i + 1] * f;
  }

  diffuse(u, kappa, tau, dt) {
    const N = this.p.N, h = this.h, rho = this.rho, out = this.tmp;
    let Fin = 0;                                         // flux through rho = 0
    for (let i = 0; i < N; i++) {
      const rf = (i + 1) * h;                            // outer face of cell i
      const grad = i < N - 1 ? (u[i + 1] - u[i]) / h : (0 - u[i]) / (0.5 * h);
      const Fout = -kappa * rf * grad;
      out[i] = u[i] + dt * ((Fin - Fout) / (rho[i] * h) - u[i] / tau);
      Fin = Fout;
    }
    u.set(out);
  }

  launch() {
    const p = this.p, R = this.rand;
    this.pellet = { rho: 1, r: 1, amp: this.ampRef * (1 + p.sizeJitter * (2 * R() - 1)),
                    v: p.v * (1 + 0.15 * (2 * R() - 1)) };
    this.nextPellet = this.t + p.period * (1 + p.jitter * (2 * R() - 1));
  }

  ablate(dt) {
    const p = this.p, pel = this.pellet, N = p.N;
    const n = this.at(this.n0, pel.rho) + this.at(this.dn, pel.rho);
    const T = Math.max(0, this.at(this.T0, pel.rho) + this.at(this.dT, pel.rho));
    const drdt = -p.k * Math.cbrt(n) * Math.pow(T, 5 / 3) * Math.pow(pel.r, -2 / 3);
    const r1 = Math.max(0, pel.r + drdt * dt);
    const dV = pel.r ** 3 - r1 ** 3;                    // fraction of the pellet ablated
    pel.r = r1;
    // Gaussian deposit, normalised so that dV = 1 at one spot gives a peak of amp.
    const s2 = 2 * p.w * p.w, i0 = Math.floor((pel.rho - 4 * p.w) * N), i1 = Math.ceil((pel.rho + 4 * p.w) * N);
    for (let i = Math.max(0, i0); i < Math.min(N, i1); i++) {
      const add = pel.amp * dV * Math.exp(-((this.rho[i] - pel.rho) ** 2) / s2);
      const nOld = this.n0[i] + this.dn[i], TOld = this.T0[i] + this.dT[i];
      const nNew = nOld + add, frac = add / nNew;
      this.dn[i] += add;
      this.dT[i] = TOld * (nOld / nNew) * (1 - p.eps * frac) - this.T0[i];
    }
    pel.rho -= pel.v * dt;
    if (pel.r <= 1e-3 || pel.rho <= 0.02) this.pellet = null;
  }

  step(dt) {                       // advance by dt display-seconds (sub-stepped)
    const p = this.p;
    let left = dt;
    while (left > 1e-12) {
      const h = Math.min(this.dtSub, left);
      if (!this.pellet && this.t >= this.nextPellet) this.launch();
      if (this.pellet) this.ablate(h);
      this.diffuse(this.dn, p.D, p.tauN, h);
      this.diffuse(this.dT, p.chi, p.tauT, h);
      this.t += h; left -= h;
    }
  }

  pressure(out) {                  // p = n T, normalised so p0(0) = 1
    for (let i = 0; i < this.p.N; i++)
      out[i] = (this.n0[i] + this.dn[i]) * Math.max(0, this.T0[i] + this.dT[i]);
    return out;
  }
}

/* Canvas view: one black line, nothing else. Paused = frozen where it was. */
class PelletView {
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d");
    this.model = new PelletModel(opts.seed ?? 7, opts.params);
    this.model.step(opts.warmup ?? 1.2);          // static frame: shortly after a pellet
    this.p = new Float64Array(this.model.p.N);
    this.running = false; this.last = 0;
    this.speed = opts.speed ?? 1;
    this.lineWidth = opts.lineWidth ?? 2;
    this.ink = opts.ink ?? getComputedStyle(canvas).color;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    this.dpr = dpr; this.draw();
  }
  draw() {
    const c = this.ctx, W = this.cv.width, H = this.cv.height, m = this.model, N = m.p.N;
    const p = m.pressure(this.p), scale = m.p.pTop * H;
    c.clearRect(0, 0, W, H);
    c.beginPath();
    c.moveTo(0, H - scale * p[0]);                     // rho = 0 at the left edge
    for (let i = 0; i < N; i++) c.lineTo(m.rho[i] * W, H - scale * p[i]);
    c.lineTo(W, H);                                    // edge: p -> 0 at the corner
    c.lineWidth = this.lineWidth * this.dpr; c.lineJoin = c.lineCap = "round";
    c.strokeStyle = this.ink; c.stroke();
  }
  frame(ts) {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.last) / 1000);  // clamp after tab switches
    this.last = ts;
    this.model.step(dt * this.speed);
    this.draw();
    requestAnimationFrame(t => this.frame(t));
  }
  play() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(t => { this.last = t; this.frame(t); });
  }
  pause() { this.running = false; }
}

if (typeof window !== "undefined") Object.assign(window, { PelletModel, PelletView });
if (typeof module !== "undefined") module.exports = { PelletModel, PelletView };
})();
