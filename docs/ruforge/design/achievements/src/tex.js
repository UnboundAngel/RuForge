// Canvas textures behind every achievement face, plus the flat white mark. Shared by the mockup and the promo.
(function () {
  const { GLYPHS } = window.Art;
  const DPR = window.devicePixelRatio || 1;
  const TAU = Math.PI * 2;

  let seed = 7;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // The glyph's cut-outs become real holes through a mask, so the texture shows through the mark.
  let uid = 0;
  function mark(family) {
    const id = `m${++uid}`;
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs>
      <mask id="${id}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80">
        <rect x="-8" y="-8" width="80" height="80" fill="#000"/>${GLYPHS[family]("#fff", "#000")}</mask></defs>
      <rect x="-8" y="-8" width="80" height="80" fill="#fff" mask="url(#${id})"/></svg>`;
  }

  function surface(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.round(w * DPR); c.height = Math.round(h * DPR);
    const x = c.getContext("2d");
    x.scale(DPR, DPR);
    return x;
  }
  function canvasFor(el) {
    el.querySelector(":scope > canvas.tex")?.remove();
    const w = el.offsetWidth, h = el.offsetHeight;
    const x = surface(w, h);
    x.canvas.className = "tex";
    el.prepend(x.canvas);
    return [x, w, h];
  }
  const linear = (x0, y0, x1, y1, stops) => (x, w, h) => {
    const g = x.createLinearGradient(x0 * w, y0 * h, x1 * w, y1 * h);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  };
  const radial = (cx, cy, r, stops) => (x, w, h) => {
    const g = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r * Math.max(w, h));
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  };
  function blobs(x, w, h, list, blur) {
    x.save();
    x.filter = `blur(${blur * DPR}px)`;
    for (const [cx, cy, rx, ry, rot, c, a = 1] of list) {
      x.globalAlpha = a; x.fillStyle = c;
      x.beginPath(); x.ellipse(cx * w, cy * h, rx * w, ry * h, rot, 0, TAU); x.fill();
    }
    x.restore();
  }
  let noiseTile;
  function grain(x, alpha) {
    if (!noiseTile) {
      noiseTile = document.createElement("canvas");
      noiseTile.width = noiseTile.height = 256;
      const n = noiseTile.getContext("2d"), d = n.createImageData(256, 256);
      for (let i = 0; i < d.data.length; i += 4) { const v = rand() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      n.putImageData(d, 0, 0);
    }
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = alpha; x.globalCompositeOperation = "overlay";
    x.fillStyle = x.createPattern(noiseTile, "repeat");
    x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    x.restore();
  }

  const TEX = {
    flat(el, o) {
      const [x, w, h] = canvasFor(el);
      o.base(x, w, h);
      grain(x, o.grain ?? 0.2);
    },

    aurora(el, o) {
      const [x, w, h] = canvasFor(el);
      o.base(x, w, h);
      blobs(x, w, h, o.bands, w * o.blur);
      grain(x, o.grain ?? 0.28);
    },

    // Dot area follows a smooth field on a 45 degree screen, like print halftone.
    halftone(el, o) {
      const [x, w, h] = canvasFor(el);
      o.base(x, w, h);
      const s = typeof o.step === "function" ? o.step(w, h) : o.step, c = Math.SQRT1_2;
      x.fillStyle = o.dot;
      for (let i = -2; i < (w + h) * c / s + 2; i++) {
        for (let j = -w * c / s - 2; j < h * c / s + 2; j++) {
          const u = i * s, v = j * s;
          const px = (u - v) * c, py = (u + v) * c;
          if (px < -s || px > w + s || py < -s || py > h + s) continue;
          const val = o.field(px / w, py / h);
          if (val <= 0.02) continue;
          x.beginPath(); x.arc(px, py, s * 0.66 * Math.sqrt(Math.min(1, val)), 0, TAU); x.fill();
        }
      }
      if (o.light) blobs(x, w, h, o.light, w * 0.12);
      grain(x, o.grain ?? 0.3);
    },

    // Each flute squeezes a wider slice of the scene behind it, which is what reeded glass does.
    fluted(el, o) {
      const [x, w, h] = canvasFor(el);
      const src = surface(w, h);
      o.base(src, w, h);
      blobs(src, w, h, o.blobs, w * o.blur);
      const n = typeof o.n === "function" ? o.n(w, h) : o.n;
      const F = w / n, span = F * o.squeeze;
      for (let i = 0; i < n; i++) {
        const dx = i * F;
        const sx = Math.min(Math.max(0, dx + F / 2 - span / 2 + (o.shift ?? 0) * F), w - span);
        x.drawImage(src.canvas, sx * DPR, 0, span * DPR, h * DPR, dx, 0, F + 0.6, h);
        const g = x.createLinearGradient(dx, 0, dx + F, 0);
        g.addColorStop(0, "rgb(255 255 255 / 0.16)");
        g.addColorStop(0.12, "rgb(255 255 255 / 0.04)");
        g.addColorStop(0.6, "rgb(0 0 0 / 0)");
        g.addColorStop(1, "rgb(0 0 0 / 0.26)");
        x.fillStyle = g; x.fillRect(dx, 0, F + 0.6, h);
      }
      if (o.fade) o.fade(x, w, h);
      grain(x, o.grain ?? 0.22);
    },

    // A lit horizon: one bright rim on black with a faint second ring.
    arc(el, o) {
      const [x, w, h] = canvasFor(el);
      o.base(x, w, h);
      const R = w * o.r;
      blobs(x, w, h, [[0.5, o.top, 0.7, 0.1, o.tilt, o.glow, 0.28]], w * 0.12);
      x.save();
      x.translate(w / 2, o.top * h); x.rotate(o.tilt);
      x.save();
      x.beginPath(); x.ellipse(0, R, R, R, 0, 0, TAU); x.clip();
      const g = x.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, o.inner); g.addColorStop(1, "rgb(0 0 0 / 0)");
      x.fillStyle = g; x.fillRect(-R, 0, 2 * R, h);
      x.restore();
      x.strokeStyle = o.line; x.lineWidth = o.lw;
      x.shadowColor = o.glow; x.shadowBlur = o.blur * DPR;
      x.beginPath(); x.ellipse(0, R, R, R, 0, 0, TAU); x.stroke(); x.stroke();
      x.shadowBlur = 0; x.globalAlpha = 0.4; x.lineWidth = 0.8;
      x.beginPath(); x.ellipse(0, R + o.gap * h, R * 0.97, R, 0, 0, TAU); x.stroke();
      x.restore();
      grain(x, o.grain ?? 0.4);
    },

    // Satin: hundreds of hairline curves per ribbon, bright in a few bands, then glow and dust.
    silk(el, o) {
      const [x, w, h] = canvasFor(el);
      x.fillStyle = o.bg; x.fillRect(0, 0, w, h);
      const layer = surface(w, h);
      const point = (P, t) => {
        const m = 1 - t;
        return [m * m * m * P[0][0] + 3 * m * m * t * P[1][0] + 3 * m * t * t * P[2][0] + t * t * t * P[3][0],
          m * m * m * P[0][1] + 3 * m * m * t * P[1][1] + 3 * m * t * t * P[2][1] + t * t * t * P[3][1]];
      };
      const curves = [];
      for (const r of o.ribbons) {
        for (let i = 0; i < r.n; i++) {
          const k = i / (r.n - 1);
          const P = r.pts.map(([px, py, dx, dy]) => [(px + dx * k) * w, (py + dy * k) * h]);
          curves.push(P);
          const band = Math.pow(0.5 + 0.5 * Math.sin(k * TAU * r.bands + r.phase), 4);
          const a = r.alpha * (0.3 + band) * Math.sin(Math.PI * k) + (i === r.n - 1 || i === 0 ? r.edge : 0);
          if (a < 0.003) continue;
          layer.strokeStyle = `rgb(255 255 255 / ${a})`; layer.lineWidth = 0.9;
          layer.beginPath(); layer.moveTo(...P[0]); layer.bezierCurveTo(...P[1], ...P[2], ...P[3]); layer.stroke();
        }
      }
      x.save(); x.filter = `blur(${22 * DPR}px)`; x.drawImage(layer.canvas, 0, 0, w, h); x.drawImage(layer.canvas, 0, 0, w, h); x.filter = `blur(${4 * DPR}px)`; x.drawImage(layer.canvas, 0, 0, w, h); x.restore();
      x.globalAlpha = 0.6; x.drawImage(layer.canvas, 0, 0, w, h); x.globalAlpha = 1;
      x.fillStyle = "#fff";
      for (let i = 0; i < o.dust; i++) {
        const [px, py] = point(curves[Math.floor(rand() * curves.length)], rand());
        const r = 0.35 + Math.pow(rand(), 4) * 1.3;
        x.globalAlpha = 0.25 + rand() * 0.7;
        x.shadowColor = "#fff"; x.shadowBlur = r > 1 ? 6 * DPR : 0;
        x.beginPath(); x.arc(px + (rand() - 0.5) * 14, py + (rand() - 0.5) * 14, r, 0, TAU); x.fill();
      }
      x.globalAlpha = 1; x.shadowBlur = 0;
      grain(x, 0.16);
    },
  };

  const FIRE = linear(0, 0, 0.3, 1, [[0, "#ffc55e"], [0.4, "#eb6b1f"], [0.8, "#8a230f"], [1, "#2a0805"]]);
  const PRISM = linear(0, 0, 1, 1, [[0, "#128fb4"], [0.34, "#4f43e0"], [0.66, "#b8389f"], [1, "#ea9a2f"]]);
  // Dot pitch shrinks on small faces so an emblem still shows a pattern, not a few blobs.
  const LOOKS = {
    locked: ["flat", { base: linear(0, 0, 0.4, 1, [[0, "#232323"], [1, "#161616"]]), grain: 0.25 }],
    uncommon: ["aurora", {
      base: linear(0, 0, 0, 1, [[0, "#0c1a10"], [0.55, "#2f5d2a"], [1, "#0e2414"]]),
      bands: [[0.5, 0.55, 0.9, 0.16, -0.4, "#9be564", 0.9], [0.3, 0.25, 0.5, 0.2, 0, "#0c1a10", 0.8]],
      blur: 0.12, grain: 0.4,
    }],
    rare: ["halftone", {
      base: linear(0, 0, 1, 1, [[0, "#2f6bff"], [1, "#0d2bd8"]]),
      dot: "#030a3d", step: (w) => Math.max(4, Math.min(7.5, w / 26)),
      field: (u, v) => 0.04 + 0.8 * smooth(0.28, 1, u) * (0.55 + 0.45 * Math.sin(v * 3.4 + u * 4.6)),
      light: [[0.18, 0.2, 0.3, 0.6, 0, "rgb(120 170 255 / 0.35)"]],
    }],
    rareSmall: ["halftone", {
      base: linear(0, 0, 1, 1, [[0, "#2f6bff"], [1, "#0d2bd8"]]),
      dot: "#030a3d", step: 4, field: (u, v) => 0.08 + 0.7 * smooth(0.1, 1, v),
    }],
    epic: ["aurora", {
      base: linear(0, 0, 0, 1, [[0, "#2b0f6b"], [0.5, "#12072c"], [1, "#1c0b45"]]),
      bands: [[0.3, 0.18, 0.8, 0.07, -0.5, "#de8cff", 0.95], [0.62, 0.44, 0.9, 0.06, -0.5, "#8d44e6"],
        [0.4, 0.64, 0.7, 0.05, -0.5, "#e05bb5", 0.75], [0.2, 0.92, 0.6, 0.08, -0.5, "#5b2bd0", 0.6]],
      blur: 0.09,
    }],
    legendary: ["arc", {
      base: radial(0.5, 1.1, 1, [[0, "#2a0d05"], [1, "#070302"]]),
      top: 0.52, r: 1.6, tilt: -0.14, gap: 0.05, lw: 2,
      line: "#ffd38a", glow: "#eb6b1f", inner: "rgb(235 107 31 / 0.34)", blur: 24,
    }],
    legendaryFlutes: ["fluted", {
      base: FIRE, n: 4, squeeze: 2.2, blur: 0.15,
      blobs: [[0.75, 0.5, 0.25, 0.3, 0, "#1a0503", 0.8], [0.25, 0.2, 0.3, 0.2, 0, "#ffd38a", 0.6]],
    }],
    mythic: ["arc", {
      base: radial(0.5, 1.1, 1, [[0, "#2a1803"], [1, "#070502"]]),
      top: 0.48, r: 1.4, tilt: -0.14, gap: 0.08, lw: 1.6,
      line: "#fff29a", glow: "#f0b21c", inner: "rgb(240 178 28 / 0.3)", blur: 10,
    }],
    // Molten: lava seen through reeded glass, darker and redder than the legendary horizon.
    molten: ["fluted", {
      base: linear(0, 0, 0.25, 1, [[0, "#ff8a74"], [0.35, "#d8273f"], [0.75, "#5a0a1c"], [1, "#1c0309"]]),
      n: 4, squeeze: 2.4, blur: 0.13,
      blobs: [[0.7, 0.62, 0.3, 0.26, 0, "#120206", 0.85], [0.28, 0.16, 0.3, 0.18, 0, "#ffc0a8", 0.7],
        [0.2, 0.8, 0.3, 0.1, 0, "#ff5a3c", 0.6]],
    }],
    // Shadow: the one light-on-dark halftone, pink dots surfacing out of violet black.
    shadow: ["halftone", {
      base: radial(0.8, 0.15, 1.1, [[0, "#3a1170"], [0.5, "#12072c"], [1, "#07030f"]]),
      dot: "#ff6ad6", step: (w) => Math.max(4, Math.min(7, w / 28)),
      field: (u, v) => 0.7 * smooth(0.25, 1, 1 - v + u * 0.35) * (0.6 + 0.4 * Math.sin(u * 5.2 - v * 2.4)),
      light: [[0.82, 0.12, 0.35, 0.3, 0, "rgb(222 140 255 / 0.25)"]],
      grain: 0.34,
    }],
    prism: ["fluted", {
      base: PRISM, n: 6, squeeze: 2.3, blur: 0.12,
      blobs: [[0.2, 0.12, 0.38, 0.18, 0, "#9ff3ff", 0.85], [0.62, 0.36, 0.3, 0.2, 0, "#6a4cf0", 0.8],
        [0.86, 0.55, 0.22, 0.3, 0, "#0d0726", 0.85], [0.3, 0.86, 0.42, 0.16, 0, "#ffb35c", 0.75]],
    }],
  };
  const paint = (el, look) => { const [kind, o] = LOOKS[look]; TEX[kind](el, o); };

  window.Tex = { TEX, LOOKS, paint, mark, linear, radial, smooth, rand };
})();
