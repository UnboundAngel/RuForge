(function () {
  // Rarity ranks, lowest to highest. Every family ends on prism.
  const RANKS = {
    green: { name: "Uncommon", hi: "#9be564", mid: "#3fa63b", lo: "#0e4524", dt: "#2f8a30" },
    blue: { name: "Rare", hi: "#62dcff", mid: "#2385e2", lo: "#0b2768", dt: "#1d6fc4" },
    purple: { name: "Epic", hi: "#de8cff", mid: "#8d44e6", lo: "#2b0f6b", dt: "#7537c9" },
    orange: { name: "Legendary", hi: "#ffc55e", mid: "#eb6b1f", lo: "#5e170d", dt: "#cf5617" },
    gold: { name: "Mythic", hi: "#fff29a", mid: "#f0b21c", lo: "#663a04", dt: "#c98c0c" },
    crimson: { name: "Molten", hi: "#ff8a74", mid: "#d8273f", lo: "#420716", dt: "#b31d34" },
    night: { name: "Shadow", hi: "#ff6ad6", mid: "#6a22c2", lo: "#12072c", dt: "#5a1aa8" },
    prism: { name: "Prism", hi: "#9ff3ff", mid: "#6a4cf0", lo: "#1a0f45", dt: "#5a3fd6" },
  };
  const LADDERS = {
    3: ["purple", "orange", "prism"],
    4: ["blue", "purple", "orange", "prism"],
    6: ["green", "blue", "purple", "orange", "gold", "prism"],
    8: ["green", "blue", "purple", "orange", "gold", "crimson", "night", "prism"],
  };
  const ladder = (n) => LADDERS[n];

  const soft = (c) => `fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"`;

  const CAL_CELLS = [[11, 26], [26, 26], [41, 26], [11, 41], [26, 41], [41, 41]];

  // Each glyph draws its main shapes in fg and its cut-outs in dt (the banner color showing through).
  const GLYPHS = {
    downloads: (fg, dt) => `
      <path ${soft(fg)} d="M25 5h14v21h11L32 45 14 26h11z"/>
      <path ${soft(fg)} d="M7 38h9v11h32V38h9v14a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6z"/>`,
    data: (fg, dt) => `
      <g transform="translate(0 18) rotate(45 22 22)">
        <path fill="none" stroke="${fg}" stroke-width="11" d="M10 4v18a12 12 0 0 0 24 0V4"/>
        ${dt ? `<path fill="${dt}" d="M4 9.5h12v3H4zM28 9.5h12v3H28z"/>` : ""}
      </g>
      <path ${soft(fg)} d="M33 3.5l10 6-10 6z"/>
      <ellipse ${soft(fg)} cx="51" cy="25" rx="5" ry="4" transform="rotate(-20 51 25)"/>
      <path ${soft(fg)} d="M53 24.4V8h2.8c.8 4 6 5 5.5 10-1.5-3-3.5-4-5.5-4v10.4z"/>`,
    watch: (fg, dt) => `
      <path ${soft(fg)} d="M8 28h48v24a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z"/>
      <g transform="rotate(-13 9 25)"><path ${soft(fg)} d="M9 13h47v9H9z"/>
      ${dt ? `<path fill="${dt}" d="M19 13l-6 9h6l6-9zM33 13l-6 9h6l6-9zM47 13l-6 9h6l6-9z"/>` : ""}</g>
      ${dt ? `<path fill="${dt}" stroke="${dt}" stroke-width="1.5" stroke-linejoin="round" d="M27 35v16l13.5-8z"/>` : ""}`,
    listen: (fg, dt) => `
      <rect ${soft(fg)} x="14" y="4" width="36" height="56" rx="8"/>
      ${dt ? `<rect fill="${dt}" x="19" y="9" width="26" height="21" rx="3.5"/>
      <g fill="${fg}"><rect x="21.5" y="18" width="3" height="8" rx="1.5"/><rect x="26.5" y="13" width="3" height="13" rx="1.5"/>
        <rect x="31.5" y="20" width="3" height="6" rx="1.5"/><rect x="36.5" y="15" width="3" height="11" rx="1.5"/>
        <rect x="41.5" y="17" width="2.5" height="9" rx="1.25"/></g>
      <circle fill="${dt}" cx="32" cy="45" r="11"/>
      <ellipse fill="${fg}" cx="30" cy="49" rx="3.8" ry="3" transform="rotate(-20 30 49)"/>
      <path fill="${fg}" d="M31.3 48V37h2.3c.7 2.9 4 3.8 3.8 7.2-1.1-2-2.5-2.7-3.8-2.7V48z"/>` : ""}`,
    // Days ticked off on a calendar page; today is a play.
    streak: (fg, dt) => `
      <rect ${soft(fg)} x="6" y="11" width="52" height="47" rx="8"/>
      ${dt ? `<g fill="${dt}">${CAL_CELLS.map(([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" rx="3"/>`).join("")}</g>
      <path fill="none" stroke="${fg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"
        d="${CAL_CELLS.slice(0, 5).map(([x, y]) => `M${x + 3.2} ${y + 6.3}l2.3 2.3 3.5-4.6`).join("")}"/>
      <path fill="${fg}" stroke="${fg}" stroke-width="1.2" stroke-linejoin="round" d="M45.2 43.6v6.8l5.6-3.4z"/>` : ""}
      ${[18, 40].map((x) => `<rect ${dt ? `fill="${fg}" stroke="${dt}" stroke-width="3" paint-order="stroke"` : soft(fg)} x="${x}" y="3" width="6" height="14" rx="3"/>`).join("")}`,
    playlists: (fg, dt) => `
      <path ${soft(fg)} d="M4 18a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/>
      ${dt ? `<path fill="${dt}" d="M13 19h38a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V22a3 3 0 0 1 3-3z"/>
      <circle cx="23" cy="27" r="5" fill="${fg}"/><circle cx="41" cy="27" r="5" fill="${fg}"/>
      <circle cx="23" cy="27" r="1.8" fill="${dt}"/><circle cx="41" cy="27" r="1.8" fill="${dt}"/>
      <path fill="${dt}" opacity="0.55" d="M17 52l4-8h22l4 8z"/>` : ""}`,
  };

  let uid = 0;
  function glyph(family, rank, locked) {
    const draw = GLYPHS[family];
    if (locked) {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><g opacity="0.16">${draw("#ffffff", "")}</g></svg>`;
    }
    const r = RANKS[rank];
    const id = `cg${++uid}`;
    const chrome = rank === "prism";
    const fg = chrome ? `url(#${id})` : "#ffffff";
    const defs = chrome
      ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.42" stop-color="#d9e2ee"/>
          <stop offset="0.5" stop-color="#8d98ab"/><stop offset="0.62" stop-color="#f4f7fb"/>
          <stop offset="1" stop-color="#b9c4d4"/></linearGradient></defs>`
      : "";
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${defs}
      <g transform="translate(2.2 3)" opacity="0.62">${draw(r.lo, "")}</g>
      ${draw(fg, r.dt)}</svg>`;
  }

  const uri = (w, h, body) =>
    `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`,
    )}")`;

  // Patterns are white; the banner sets how strongly they show.
  const PATTERNS = {
    downloads: {
      img: uri(36, 36, `<path fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'
        d='M4 7l9 8 9-8M22 25l9 8 9-8M-14 25l9 8 9-8'/>`),
      size: "36em 36em",
    },
    data: {
      img: uri(40, 40, `<g fill='white'><rect x='3' y='3' width='4' height='4' rx='1'/><rect x='23' y='3' width='4' height='4' rx='1'/>
        <rect x='13' y='13' width='4' height='4' rx='1'/><rect x='33' y='13' width='4' height='4' rx='1'/>
        <rect x='3' y='23' width='4' height='4' rx='1'/><rect x='23' y='23' width='4' height='4' rx='1'/>
        <rect x='13' y='33' width='4' height='4' rx='1'/><rect x='33' y='33' width='4' height='4' rx='1'/></g>
        <path d='M7 5h16M17 15h16M7 25h16' stroke='white' stroke-width='1' opacity='0.6'/>`),
      size: "40em 40em",
    },
    watch: {
      img: uri(20, 112, `<rect x='4' y='5' width='11' height='7' rx='2' fill='white'/><rect x='4' y='100' width='11' height='7' rx='2' fill='white'/>
        <path d='M0 18h20M0 94h20' stroke='white' stroke-width='1.2'/>`),
      size: "20em 100%",
    },
    listen: {
      img: "repeating-radial-gradient(circle at 80% 50%, transparent 0 13em, #fff 13em 15em, transparent 15em 24em)",
      size: "100% 100%",
    },
    streak: {
      img: uri(48, 60, `<g fill='white'><path d='M10 8l3 5-3 5-3-5z'/><path d='M34 30l2.4 4-2.4 4-2.4-4z'/>
        <circle cx='24' cy='50' r='2'/><circle cx='42' cy='12' r='1.4'/><path d='M14 38l1.8 3-1.8 3-1.8-3z'/></g>`),
      size: "48em 60em",
    },
    playlists: {
      img: uri(72, 28, `<g fill='white'><rect x='0' y='5' width='40' height='4' rx='2'/><rect x='46' y='5' width='18' height='4' rx='2'/>
        <rect x='0' y='19' width='22' height='4' rx='2'/><rect x='28' y='19' width='34' height='4' rx='2'/></g>`),
      size: "72em 28em",
    },
  };

  window.Art = { RANKS, ladder, glyph, PATTERNS, GLYPHS };
})();
