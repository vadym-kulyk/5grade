// Снігопад на сторінках сайту (взимку). У 3D-школі сніг свій, тож там цей шар ховаємо.
let cv = null, raf = 0, flakes = [];

function frame() {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height, t = performance.now() / 1000;
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#fff";
  for (const f of flakes) {
    f.y += f.v; f.x += Math.sin(t * f.w + f.p) * 0.4;
    if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
    if (f.x < -6) f.x = W + 6; else if (f.x > W + 6) f.x = -6;
    g.globalAlpha = f.a; g.beginPath(); g.arc(f.x, f.y, f.r, 0, Math.PI * 2); g.fill();
  }
  raf = requestAnimationFrame(frame);
}

function resize() {
  const k = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * k; cv.height = innerHeight * k;
  const n = Math.round(Math.min(140, (innerWidth * innerHeight) / 9000));
  flakes = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: (1 + Math.random() * 2.4) * k, v: (0.4 + Math.random() * 0.9) * k, w: 0.5 + Math.random(), p: Math.random() * 6, a: 0.55 + Math.random() * 0.4 }));
}

export function setSnow(on) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) on = false;
  if (on && !cv) {
    cv = document.createElement("canvas");
    cv.className = "snowfall";
    document.body.appendChild(cv);
    resize(); addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
  } else if (!on && cv) {
    cancelAnimationFrame(raf); removeEventListener("resize", resize);
    cv.remove(); cv = null; flakes = [];
  }
}
