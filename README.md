# Research groups: data-driven banners

**Live demo: [jaimecaballero.com/diffa-web-web](https://jaimecaballero.com/diffa-web-web/)**

A small demo for the [DIFFER](https://www.differ.nl) website: what the research-groups page could look like if each group's banner were made from real data. Each row shows a still graphic. Hovering over it starts the animation, and moving away pauses it.

**Design and concept:** Jaime Caballero. The implementation was written with the help of an AI assistant (Claude); all design and conceptual decisions are Jaime's.

To view it, open `index.html` in a browser.

## Plasma micro-turbulence

Turbulence at the edge of the TCV tokamak, from a 3D full-f gyrokinetic simulation with [Gkeyll](https://gkeyll.readthedocs.io) by Antoine Hoffmann. The video shows the ion-density fluctuations at the outboard midplane, from the hot core (left) into the scrape-off layer (right). The blobs that break off and travel outward are one of the ways heat and particles reach the wall. The data behind this video can be explored in full (both density species, the potential and a poloidal cross-section, frame by frame) in the [Gkeyll turbulence viewer](https://jaimecaballero.com/gkeyll-sim-viewer/).

- A. C. D. Hoffmann, T. N. Bernard, M. Francisquez, G. W. Hammett, A. Hakim, *High-throughput full-f gyrokinetics of the tokamak boundary*, [arXiv:2605.01117](https://doi.org/10.48550/arXiv.2605.01117) (2026). Run 00101 (κ = 1.4, δ = −0.45).
- Dataset: [doi:10.5281/zenodo.20146930](https://doi.org/10.5281/zenodo.20146930).

## Integrated modelling

A deliberately simple 1D transport model of a frozen fuel pellet injected into a tokamak, drawn as the plasma pressure profile p = nT from the core (left) to the edge (right). The pellet ablates on its way in and deposits density, cooling the plasma locally. Temperature recovers faster than the extra density diffuses away, so the pressure builds a shoulder before relaxing. The model runs live in the browser:

$$
\frac{\partial n}{\partial t} = \frac{1}{\rho}\frac{\partial}{\partial \rho}\left(\rho D \frac{\partial n}{\partial \rho}\right) - \frac{n-n_0}{\tau_n} + S_\mathrm{pellet},
\qquad
\frac{dr_p}{dt} \propto -\,n^{1/3}\,T^{5/3}\,r_p^{-2/3}
$$

T follows the same equation with χ and τ_T in place of D and τ_n. The pellet radius r_p shrinks by the neutral-gas-shielding ablation law (second equation), which sets where the source S_pellet deposits its particles.

- P. B. Parks, R. J. Turnbull, *Effect of transonic flow in the ablation cloud on the lifetime of a solid hydrogen pellet in a plasma*, Phys. Fluids **21**, 1735 (1978).
- [Pellet fuelling of tokamaks](https://www.europhysicsnews.org/articles/epn/pdf/1988/09/epn19881909p115.pdf), Europhysics News (1988).
- [Pellet injection during RF heating on the HT-7 tokamak](https://www-pub.iaea.org/mtcd/publications/pdf/csp_008c/pdf/exp5_12.pdf), IAEA.
- [Particle transport after pellet injection in the TJ-II stellarator](https://arxiv.org/abs/1601.08153), arXiv:1601.08153.

## Plasma surface-interaction

A video of a plasma in [Upgraded Pilot-PSI (UPP)](https://www.differ.nl/facilities/upgraded-pilot-psi), a linear plasma device at [DIFFER](https://www.differ.nl).

## For web developers: how to put this on the site

**The website never handles simulation data.** The data work happens once, offline. A script reads the simulation output, draws every time step as an image and saves the sequence as an ordinary MP4 video, plus one still image (the "poster"). The end of each video is blended into its start, so it loops without a visible jump. What reaches the website is a video file and a JPG, the same as any other media.

**Hover to play is a few lines of JavaScript.** Each card holds a standard HTML `<video>` element showing its poster. The script listens for the mouse entering and leaving the card and calls the video's own `play()` and `pause()`. Pausing keeps the current frame on screen, so the card shows a still image again.

```html
<article class="group">
  <h2>Plasma micro-turbulence</h2>
  <video src="turbulence.mp4" poster="turbulence.jpg" muted loop playsinline preload="metadata"></video>
</article>

<script>
  for (const card of document.querySelectorAll(".group")) {
    const video = card.querySelector("video");
    card.addEventListener("mouseenter", () => video.play());
    card.addEventListener("mouseleave", () => video.pause());
  }
</script>
```

**What the site needs:**
- **CMS:** two media fields per research group, a video and a poster image. Nothing else is data-specific.
- **Video format:** H.264 MP4 (8-bit, `yuv420p`), no audio track, `faststart`, so it plays in every browser and starts before it has fully downloaded. These are 1200 × 1000 px (aspect 6:5) and 2–9 MB each. Shown with `object-fit: cover`, they fill any card shape.
- **The attributes matter:**
  - `muted`: browsers only allow `play()` without a click when the video is muted.
  - `playsinline`: stops iOS opening the video fullscreen.
  - `loop`: repeats it.
  - `preload="metadata"`: avoids downloading every video on page load.
- **No hover on touch screens:** on phones and tablets, play on tap, or when the card scrolls into view (`IntersectionObserver`), or show only the poster.
- **Reduced motion:** visitors with `prefers-reduced-motion` set may prefer the poster only.

**The integrated-modelling row is the one exception.** Here the pressure line is computed live, in about 200 lines of plain JavaScript (`js/pellet.js`) drawing on a `<canvas>`, with no data files and no libraries. If the site should handle only videos, this row can also be exported as a video and works exactly like the others.

---

Technical notes (how the videos were made, model parameters): [`docs/NOTES.md`](docs/NOTES.md).
