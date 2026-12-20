(function () {
  const { RANKS, ladder, glyph, PATTERNS } = window.Art;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
  const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

  const fmt = (n) => n.toLocaleString("en-US");
  const kfmt = (n) => (n >= 1000 ? `${n / 1000}k` : String(n));
  const gb = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(1)} TB` : `${n} GB`);
  const day = (iso) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  const HOURS = [10, 50, 100, 250, 500, 1000];
  const FAMILIES = {
    downloads: {
      name: "Downloads", tiers: [100, 500, 1000, 2500, 5000, 10000], value: 3140,
      reached: ["2026-03-02", "2026-06-18", "2026-09-09", "2026-11-28"],
      title: (n) => `${fmt(n)} downloads`, amount: fmt, left: (n) => `${fmt(n)} to go`, chip: kfmt,
    },
    data: {
      name: "Data", tiers: [10, 50, 100, 250, 500, 1000, 2000, 5000], value: 612,
      reached: ["2026-02-09", "2026-04-03", "2026-06-30", "2026-09-01", "2026-12-02"],
      title: (n) => `${gb(n)} pulled`, amount: gb, left: (n) => `${gb(n)} to go`, chip: (n) => gb(n).replace(" ", ""),
    },
    watch: {
      name: "Watch hours", tiers: HOURS, value: 38, reached: ["2026-03-15"],
      title: (n) => `${fmt(n)} watch hours`, amount: (n) => `${fmt(n)} h`, left: (n) => `${fmt(n)} hours to go`, chip: kfmt,
    },
    listen: {
      name: "Listen hours", tiers: HOURS, value: 64, reached: ["2026-02-20", "2026-08-01"],
      title: (n) => `${fmt(n)} listen hours`, amount: (n) => `${fmt(n)} h`, left: (n) => `${fmt(n)} hours to go`, chip: kfmt,
    },
    streak: {
      name: "Streak", tiers: [7, 30, 100, 365], value: 41, reached: ["2026-10-14", "2026-11-21"],
      title: (n) => `${n}-day streak`, amount: (n) => `${n} days`, left: (n) => `${n} days to go`, chip: (n) => `${n}d`,
    },
    playlists: {
      name: "Playlists", tiers: [10, 50, 100], value: 104, reached: ["2026-07-12", "2026-09-30", "2026-11-05"],
      title: (n) => `${n} playlists imported`, amount: fmt, left: (n) => `${n} to go`, chip: String,
    },
  };
  const ORDER = Object.keys(FAMILIES);
  const rankOf = (key, ti) => ladder(FAMILIES[key].tiers.length)[ti];
  const isLocked = (key, ti) => ti >= FAMILIES[key].reached.length;
  const isNext = (key, ti) => ti === FAMILIES[key].reached.length;
  const esc = (s) => s.replace(/"/g, "&quot;");

  const GRAY = { hi: "#3a3a3a", mid: "#2a2a2a", lo: "#1f1f1f" };
  const PRISM_BG = "linear-gradient(115deg, #128fb4, #4f43e0 34%, #b8389f 66%, #ea9a2f)";
  const swatch = (rk) =>
    rk === "prism" ? PRISM_BG : `radial-gradient(120% 170% at 82% 42%, ${RANKS[rk].hi}, ${RANKS[rk].mid} 44%, ${RANKS[rk].lo})`;

  const CHECK = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
  const week = () =>
    `<div class="week">${Array.from({ length: 7 }, (_, i) => `<i class="${i === 6 ? "today" : ""}">${CHECK}</i>`).join("")}</div>`;
  const streakLine = (ago) => `<p class="streak-line"><b><em>30</em>day streak</b><span>${ago}</span></p>`;

  function artText(key, ti, kind, ago) {
    const f = FAMILIES[key];
    const t = f.tiers[ti];
    const r = RANKS[rankOf(key, ti)];
    if (kind === "streak") return streakLine(ago) + week();
    if (kind === "banner") return `<span class="a-title">${f.title(t)}</span><span class="a-sub">${r.name} unlocked · ${ago}</span>`;
    if (!isLocked(key, ti)) {
      return `<span class="a-rank">${r.name}</span><span class="a-title">${f.title(t)}</span><span class="a-sub">Reached ${day(f.reached[ti])}</span>`;
    }
    const bar = isNext(key, ti) ? `<span class="a-bar"><i style="transform:scaleX(${(f.value / t).toFixed(3)})"></i></span>` : "";
    return `<span class="a-rank">Locked</span><span class="a-title">${f.title(t)}</span><span class="a-sub">${f.left(t - f.value)}</span>${bar}`;
  }

  // kind: "banner" | "streak" (tall banner) | "card" | "emblem"
  function artHTML(key, ti, kind, ago = "") {
    const rk = rankOf(key, ti);
    const locked = isLocked(key, ti);
    const c = locked ? GRAY : RANKS[rk];
    const p = PATTERNS[key];
    const cls = ["art", kind === "streak" ? "banner tall" : kind, locked && "locked", !locked && rk === "prism" && "prism"]
      .filter(Boolean).join(" ");
    const style = `--hi:${c.hi};--mid:${c.mid};--lo:${c.lo};--pat:${p.img};--pat-size:${p.size}`;
    const text = kind === "emblem" ? "" : `<div class="a-text">${artText(key, ti, kind, ago)}</div>`;
    return `<div class="${cls}" style="${esc(style)}">
      <div class="a-rays"></div><div class="a-pat"></div><div class="a-scrim"></div>
      <div class="a-glyph">${glyph(key, rk, locked)}</div>${text}<div class="a-chrome"></div></div>`;
  }
  const wrap = (inner, tilt = true) => `<div class="bw${tilt ? " tilt" : ""}">${inner}</div>`;

  // Tilt drives the chrome: flat at rest, a soft sheen and rim that grow with the angle.
  function setTilt(b, px, py) {
    b.style.setProperty("--ry", `${(px * 6).toFixed(2)}deg`);
    b.style.setProperty("--rx", `${(-py * 5).toFixed(2)}deg`);
    b.style.setProperty("--amt", (Math.min(1, Math.hypot(px, py)) * 0.9).toFixed(3));
    // The sheen band is 260% wide, so 12% to 72% keeps it on the art; it follows the raised edge.
    b.style.setProperty("--cx", `${(42 - px * 30).toFixed(1)}%`);
    b.style.setProperty("--ca", `${(112 + py * 22).toFixed(1)}deg`);
  }
  function resetTilt(b) {
    b.classList.remove("moving");
    for (const k of ["--ry", "--rx", "--amt", "--cx", "--ca"]) b.style.removeProperty(k);
  }
  function bindTilt(scope) {
    if (reduce) return;
    for (const bw of scope.querySelectorAll(".bw.tilt")) {
      const b = bw.firstElementChild;
      bw.addEventListener("pointermove", (e) => {
        const rect = bw.getBoundingClientRect();
        b.classList.add("moving");
        setTilt(b, ((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1);
      });
      bw.addEventListener("pointerleave", () => resetTilt(b));
    }
  }

  // ---------- Bell ----------
  const TROPHY = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`;
  const FLAME = `<svg class="flame-old" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69zM10.2 17.38c1.44-.35 2.18-1.39 2.38-2.31.33-1.43-.96-2.83-.09-5.09.33 1.87 3.27 3.04 3.27 5.08.08 1.53-2.66 3.7-5.56 2.32z"/></svg>`;
  const DOWN = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7 10l5 5 5-5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>`;
  const plainRow = `<li class="row"><span class="row-tile">${DOWN}</span>
    <div class="row-text"><p class="row-title">Night drive mix</p><p class="row-sub">Downloaded · 14m</p></div></li>`;

  document.getElementById("rows-old").innerHTML = `
    <li class="row"><span class="row-tile">${TROPHY}</span>
      <div class="row-text"><p class="row-title">${FAMILIES.data.title(500)}</p><p class="row-sub">Reached ${day(FAMILIES.data.reached[4])} · 2m</p></div></li>
    <li class="row">${FLAME}<div class="row-text">${streakLine("11d")}${week()}</div></li>
    ${plainRow}`;
  const rowsNew = document.getElementById("rows-new");
  rowsNew.innerHTML = `
    <li><button class="open-btn" type="button" data-open="data:4">${wrap(artHTML("data", 4, "banner", "2m"))}</button></li>
    <li><button class="open-btn" type="button" data-open="streak:1">${wrap(artHTML("streak", 1, "streak", "11d"))}</button></li>
    ${plainRow}`;
  bindTilt(rowsNew);

  // ---------- Your best ----------
  const best = document.getElementById("best");
  best.innerHTML = ORDER.map((key) => {
    const ti = FAMILIES[key].reached.length - 1;
    return `<button class="open-btn" type="button" data-open="${key}:${ti}">${wrap(artHTML(key, ti, "card"))}</button>`;
  }).join("");
  bindTilt(best);

  // ---------- Every achievement ----------
  const families = document.getElementById("families");
  families.innerHTML = ORDER.map((key) => {
    const f = FAMILIES[key];
    const cells = f.tiers.map((t, ti) => {
      const locked = isLocked(key, ti);
      const next = isNext(key, ti);
      const sub = !locked ? day(f.reached[ti]) : next ? f.left(t - f.value) : "Locked";
      const cls = ["em-cell", locked && "locked", next && "next"].filter(Boolean).join(" ");
      return `<button class="${cls}" type="button" data-open="${key}:${ti}">${wrap(artHTML(key, ti, "emblem"))}
        <span class="em-title">${f.title(t)}</span><span class="em-sub">${sub}</span></button>`;
    }).join("");
    return `<div><div class="fam-head"><span class="fam-name">${f.name}</span>
      <span class="fam-count">${f.reached.length} of ${f.tiers.length}</span></div><div class="emblems">${cells}</div></div>`;
  }).join("");
  bindTilt(families);

  document.getElementById("legend").innerHTML = Object.entries(RANKS)
    .map(([k, r]) => `<span><i style="background:${swatch(k)}"></i>${r.name}</span>`)
    .join("");

  // ---------- Modal ----------
  const scrim = document.getElementById("scrim");
  const dialog = document.getElementById("dialog");
  const mCard = document.getElementById("m-card");
  const side = document.getElementById("m-side");
  const ladderEl = document.getElementById("ladder");
  let cur = null;

  function renderCard(dir = 0) {
    mCard.innerHTML = wrap(artHTML(cur.key, cur.ti, "card"));
    bindTilt(mCard);
    const b = mCard.querySelector(".art");
    if (dir && !reduce) {
      b.animate([{ opacity: 0, transform: `translateX(${dir * 16}px)` }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE });
    }
    for (const r of ladderEl.children) {
      const on = Number(r.dataset.i) === cur.ti;
      r.classList.toggle("on", on);
      r.setAttribute("aria-current", on ? "true" : "false");
    }
    return b;
  }

  function renderInfo() {
    const f = FAMILIES[cur.key];
    document.getElementById("m-fam").textContent = f.name;
    document.getElementById("m-title").innerHTML = `${f.reached.length} <span>of ${f.tiers.length} collected</span>`;
    const nextT = f.tiers[f.reached.length];
    document.getElementById("m-next").hidden = !nextT;
    if (nextT) {
      document.getElementById("m-next-title").textContent = `Next: ${f.title(nextT)}`;
      document.getElementById("m-next-count").textContent = `${f.amount(f.value)} of ${f.amount(nextT)}`;
      const bar = document.getElementById("m-bar");
      const frac = f.value / nextT;
      bar.style.transform = `scaleX(${frac.toFixed(3)})`;
      if (!reduce) bar.animate([{ transform: "scaleX(0)" }, { transform: `scaleX(${frac})` }], { duration: 700, delay: 160, easing: EASE, fill: "backwards" });
    }
    ladderEl.style.setProperty("--n", f.tiers.length);
    ladderEl.innerHTML = f.tiers.map((t, i) => {
      const locked = isLocked(cur.key, i);
      return `<button class="rung${locked ? " locked" : ""}" type="button" data-i="${i}" aria-label="${esc(f.title(t))}">
        ${wrap(artHTML(cur.key, i, "emblem"), false)}<small>${f.chip(t)}</small></button>`;
    }).join("");
  }

  function playUnlock(b) {
    const g = b.querySelector(".a-glyph");
    b.animate([{ opacity: 0, transform: "scale(0.7) rotate(-4deg)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: SPRING });
    g.animate(
      [{ opacity: 0, scale: 0.3, rotate: "-40deg" }, { opacity: 1, scale: 1, rotate: "-6deg" }],
      { duration: 640, delay: 280, easing: SPRING, fill: "backwards" },
    );
    b.animate(
      [{ "--amt": 0, "--cx": "130%" }, { "--amt": 0.8, "--cx": "50%", offset: 0.45 }, { "--amt": 0, "--cx": "-30%" }],
      { duration: 1300, delay: 560, easing: "ease-in-out" },
    );
  }

  function open(key, ti, src, unlock = false) {
    cur = { key, ti };
    renderInfo();
    const b = renderCard();
    dialog.classList.toggle("unlock", unlock);
    scrim.classList.add("open");
    scrim.setAttribute("aria-hidden", "false");
    document.getElementById("close").focus({ preventScroll: true });
    if (reduce) return;
    scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE });
    dialog.animate([{ opacity: 0, transform: "scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: EASE });
    side.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 280, delay: 100, easing: EASE, fill: "backwards" });
    if (unlock) return playUnlock(b);
    if (!src) return;
    // The source may be a row, a card or an emblem, so scale uniformly and let the fade cover the shape change.
    const a = src.getBoundingClientRect();
    const t = b.getBoundingClientRect();
    const s = Math.min(a.width / t.width, a.height / t.height);
    const dx = a.left + a.width / 2 - (t.left + t.width / 2);
    const dy = a.top + a.height / 2 - (t.top + t.height / 2);
    b.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.3 }, { transform: "none", opacity: 1 }],
      { duration: 460, easing: EASE },
    );
  }

  function close() {
    if (!scrim.classList.contains("open")) return;
    const done = () => {
      scrim.classList.remove("open");
      scrim.setAttribute("aria-hidden", "true");
      dialog.classList.remove("unlock");
      cur = null;
    };
    if (reduce) return done();
    dialog.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.97)" }], { duration: 150, easing: EASE });
    scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: EASE }).onfinish = done;
  }

  function step(d) {
    const n = FAMILIES[cur.key].tiers.length;
    const ti = Math.max(0, Math.min(n - 1, cur.ti + d));
    if (ti === cur.ti) return;
    const dir = Math.sign(ti - cur.ti);
    cur.ti = ti;
    dialog.classList.remove("unlock");
    renderCard(dir);
  }

  document.addEventListener("click", (e) => {
    const opener = e.target.closest("[data-open]");
    if (opener) {
      const [key, ti] = opener.dataset.open.split(":");
      return open(key, Number(ti), opener.querySelector(".art"));
    }
    const rung = e.target.closest(".rung");
    if (rung && cur) return step(Number(rung.dataset.i) - cur.ti);
    if (e.target === scrim || e.target.closest("#close")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (!cur) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
  });
  document.getElementById("play-unlock").addEventListener("click", () => open("data", 4, null, true));
})();
