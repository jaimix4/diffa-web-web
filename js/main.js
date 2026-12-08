/* Hover a row -> its graphic plays; leave -> it pauses on the current frame.
 *
 * Each row (<article class="group">) has one graphic, chosen by data-kind:
 *   loop  <video>  plays and loops while hovered (micro-turbulence, Gkeyll run 00101)
 *   once  <video>  plays to the end and holds the last frame; the next hover restarts it
 *   model <canvas> live pellet-injection model (js/pellet.js)
 */
(function () {
"use strict";

const VIDEO_RATE = { loop: 1.0, once: 1.0 };       // playback speed per kind

function videoController(video, kind) {
  video.muted = true;                               // needed to start without a click
  video.loop = kind === "loop";
  video.playbackRate = VIDEO_RATE[kind];
  return {
    play() {
      if (kind === "once" && video.ended) video.currentTime = 0;
      video.play().catch(() => {});                 // ignore interrupted play() promises
    },
    pause() { video.pause(); },
  };
}

function modelController(canvas) {
  const view = new PelletView(canvas, { seed: 7, warmup: 1.2, lineWidth: 3 });   // 1.5 × the 2 px grid rule
  return { play: () => view.play(), pause: () => view.pause() };
}

for (const row of document.querySelectorAll(".group")) {
  const el = row.querySelector("[data-kind]");
  const kind = el.dataset.kind;
  const ctl = kind === "model" ? modelController(el) : videoController(el, kind);
  row.addEventListener("mouseenter", ctl.play);
  row.addEventListener("mouseleave", ctl.pause);
  row.addEventListener("focusin", ctl.play);        // keyboard users: tab onto a row
  row.addEventListener("focusout", ctl.pause);
}
})();
