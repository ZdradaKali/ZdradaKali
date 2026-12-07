// Generates assets/stats.svg and assets/langs.svg from the GitHub GraphQL API.
// No dependencies, Node 20+. Run by .github/workflows/stats.yml.
//   GITHUB_TOKEN=xxx GH_USER=ZdradaKali node scripts/stats.mjs
//   MOCK=1 node scripts/stats.mjs   (offline preview with fake data)

import { writeFileSync, mkdirSync } from "node:fs";

const USER = process.env.GH_USER || "ZdradaKali";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT = "assets";

const C = {
  bg: "#0D1117", border: "#30363D", bar: "#161B22",
  purple: "#A98BFF", deep: "#6E40C9", orange: "#F0A30A",
  text: "#C9D1D9", dim: "#6E7681", white: "#E6EDF3", green: "#3FB950",
};
const FONT = "'Cascadia Code','Fira Code',Consolas,'DejaVu Sans Mono',monospace";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lum = (hex) => { const h = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const visible = (hex) => (/^#[0-9a-f]{6}$/i.test(hex || "") && lum(hex) < 0.18 ? "#5391FE" : hex || "#6E7681");
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n));

async function fetchData() {
  if (process.env.MOCK) {
    return {
      name: "ZdradaKali", createdAt: "2018-07-12T00:00:00Z", followers: 12,
      repos: 9, stars: 14, forks: 3, prs: 6, issues: 4,
      commits: 187, contributions: 151,
      langs: [
        { name: "PowerShell", color: "#012456", size: 61000 },
        { name: "JavaScript", color: "#f1e05a", size: 38000 },
        { name: "TypeScript", color: "#3178c6", size: 21000 },
        { name: "HTML", color: "#e34c26", size: 12000 },
        { name: "CSS", color: "#663399", size: 8000 },
        { name: "Batchfile", color: "#C1F12E", size: 3000 },
      ],
    };
  }
  if (!TOKEN) throw new Error("GITHUB_TOKEN missing");
  const query = `query($login:String!){ user(login:$login){
    name createdAt followers{totalCount}
    pullRequests{totalCount} issues{totalCount}
    contributionsCollection{ totalCommitContributions contributionCalendar{totalContributions} }
    repositories(ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC, first:100){
      totalCount
      nodes{ stargazerCount forkCount
        languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
    } } }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  const u = json.data.user;
  const langMap = new Map();
  for (const r of u.repositories.nodes)
    for (const e of r.languages.edges) {
      const cur = langMap.get(e.node.name) || { name: e.node.name, color: e.node.color || C.dim, size: 0 };
      cur.size += e.size;
      langMap.set(e.node.name, cur);
    }
  return {
    name: u.name || USER, createdAt: u.createdAt, followers: u.followers.totalCount,
    repos: u.repositories.totalCount,
    stars: u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
    forks: u.repositories.nodes.reduce((a, r) => a + r.forkCount, 0),
    prs: u.pullRequests.totalCount, issues: u.issues.totalCount,
    commits: u.contributionsCollection.totalCommitContributions,
    contributions: u.contributionsCollection.contributionCalendar.totalContributions,
    langs: [...langMap.values()].sort((a, b) => b.size - a.size).slice(0, 6),
  };
}

const frame = (w, h, title, body, extraStyle = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <style>
    text{font-family:${FONT};font-size:14px}
    .k{fill:${C.orange};font-weight:700} .v{fill:${C.text}} .d{fill:${C.dim}} .t{fill:${C.purple};font-weight:700}
    .p{fill:${C.green}} .w{fill:${C.white}}
    .l{opacity:0;animation:show .35s ease-out forwards}
    @keyframes show{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:translateX(0)}}
    ${extraStyle}
  </style>
  <rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="12" fill="${C.bg}" stroke="${C.border}"/>
  <path d="M.5 34V12.5A12 12 0 0 1 12.5 .5H${w - 12.5}A12 12 0 0 1 ${w - .5} 12.5V34Z" fill="${C.bar}"/>
  <line x1=".5" y1="34" x2="${w - .5}" y2="34" stroke="${C.border}"/>
  <circle cx="20" cy="17" r="5.5" fill="#FF5F57"/><circle cx="38" cy="17" r="5.5" fill="#FEBC2E"/><circle cx="56" cy="17" r="5.5" fill="#28C840"/>
  <text x="${w / 2}" y="22" text-anchor="middle" class="d" style="font-size:12px">${esc(title)}</text>
  ${body}
</svg>`;

function statsSvg(d) {
  const w = 440, h = 250;
  const since = new Date(d.createdAt).getFullYear();
  const rows = [
    ["Stars earned", d.stars],
    ["Commits (last 12 mo)", d.commits],
    ["Pull requests", d.prs],
    ["Issues opened", d.issues],
    ["Public repos", d.repos],
    ["Followers", d.followers],
  ];
  let body = `<text x="20" y="60" class="l"><tspan class="p">PS&gt;</tspan><tspan class="w"> Get-Stats -User ${esc(USER)}</tspan></text>`;
  rows.forEach(([k, v], i) => {
    const y = 92 + i * 22;
    body += `<text x="20" y="${y}" class="l" style="animation-delay:${0.3 + i * 0.12}s"><tspan class="k">${esc(k)}</tspan><tspan x="200" class="d">:</tspan><tspan x="214" class="v">${fmt(v)}</tspan></text>`;
  });
  // ring: contributions in the last year
  const cx = 362, cy = 124, r = 44, circ = 2 * Math.PI * r;
  body += `
  <g class="l" style="animation-delay:.4s">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.border}" stroke-width="8"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#ring)" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${circ.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})" class="ring"/>
    <text x="${cx}" y="${cy + 7}" text-anchor="middle" class="w" style="font-size:24px;font-weight:700">${fmt(d.contributions)}</text>
    <text x="${cx}" y="${cy + r + 24}" text-anchor="middle" class="d" style="font-size:11px">contributions / yr</text>
  </g>
  <text x="20" y="${h - 14}" class="d l" style="font-size:11px;animation-delay:1.2s">// on GitHub since ${since} · auto-updated daily</text>
  <defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.deep}"/><stop offset="1" stop-color="${C.orange}"/></linearGradient></defs>`;
  const extra = `.ring{animation:fill 1.6s .6s ease-out forwards} @keyframes fill{to{stroke-dashoffset:${(circ * 0.08).toFixed(1)}}}`;
  return frame(w, h, "stats.ps1", body, extra);
}

function langsSvg(d) {
  const w = 440, h = 250;
  const total = d.langs.reduce((a, l) => a + l.size, 0) || 1;
  let body = `<text x="20" y="60" class="l"><tspan class="p">PS&gt;</tspan><tspan class="w"> Get-Languages | Sort Size</tspan></text>`;
  // stacked bar
  const bx = 20, by = 76, bw = w - 40, bh = 10;
  body += `<defs><clipPath id="bar"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5"/></clipPath>
    <clipPath id="grow"><rect x="${bx}" y="${by - 2}" width="0" height="${bh + 4}">
      <animate attributeName="width" from="0" to="${bw}" dur="1.2s" begin="0.3s" fill="freeze" calcMode="spline" keySplines=".2 .8 .2 1" keyTimes="0;1"/></rect></clipPath></defs>
  <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="${C.border}"/>
  <g clip-path="url(#bar)"><g clip-path="url(#grow)">`;
  let x = bx;
  d.langs.forEach((l) => (l.color = visible(l.color)));
  for (const l of d.langs) {
    const lw = (l.size / total) * bw;
    body += `<rect x="${x.toFixed(2)}" y="${by}" width="${(lw + 0.5).toFixed(2)}" height="${bh}" fill="${l.color}"/>`;
    x += lw;
  }
  body += `</g></g>`;
  d.langs.forEach((l, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = 20 + col * 210, ly = 118 + row * 30;
    const pct = ((l.size / total) * 100).toFixed(1);
    body += `<g class="l" style="animation-delay:${0.6 + i * 0.12}s">
      <rect x="${lx}" y="${ly - 10}" width="11" height="11" rx="2" fill="${l.color}"/>
      <text x="${lx + 20}" y="${ly}"><tspan class="v">${esc(l.name)}</tspan><tspan class="d"> ${pct}%</tspan></text></g>`;
  });
  if (!d.langs.length) body += `<text x="20" y="130" class="d">// no public code yet. suspicious.</text>`;
  body += `<text x="20" y="${h - 14}" class="d l" style="font-size:11px;animation-delay:1.4s">// own repos only, forks excluded</text>`;
  return frame(w, h, "languages.ps1", body);
}

const data = await fetchData();
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/stats.svg`, statsSvg(data));
writeFileSync(`${OUT}/langs.svg`, langsSvg(data));
console.log("Generated stats.svg and langs.svg", { stars: data.stars, contributions: data.contributions, langs: data.langs.map((l) => l.name) });
