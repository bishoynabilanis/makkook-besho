/* مكوك بيشو — الدفعة الساعية للقرارات.
   بيقرأ نفس ملف القواعد decisions.js (نفس اللي بيشتغل في المتصفح) مع أحدث أرقام عامة،
   ويكتب decisions.json: الدفعة + الفرق عن اللي قبلها (جديد/اتصعّد/اتقفل). */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const D = require("../decisions.js");

const FEEDS = {
  screen: "https://bishoynabilanis.github.io/work-screen/feed.json",
  stats: "https://bishoynabilanis.github.io/mohandes-stats/data.json"
};

async function get(url) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

const [screen, stats] = await Promise.all([get(FEEDS.screen), get(FEEDS.stats)]);
const now = new Date();

/* تاريخ اللقطات: سطر JSON لكل ساعة، ملف لكل شهر — منه العمق (من بيشتغل قد إيه، المنصات بتكبر إزاي) */
import { mkdirSync, appendFileSync, readdirSync } from "node:fs";
const histDir = new URL("../history/", import.meta.url);
mkdirSync(histDir, { recursive: true });
const month = now.toISOString().slice(0, 7);
function readHist(prefix) {
  const out = [];
  for (const f of readdirSync(histDir).filter((x) => x.startsWith(prefix) && x.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(new URL(f, histDir), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line)); } catch (e) {}
    }
  }
  return out;
}
if (screen && Array.isArray(screen.staff)) {
  appendFileSync(new URL(`work-${month}.jsonl`, histDir),
    JSON.stringify({ t: now.toISOString(), staff: screen.staff.map((s) => ({ id: s.id, name: s.name, state: s.state, g: s.g })) }) + "\n");
}
if (stats && Array.isArray(stats.platforms)) {
  const KEEP = ["subscribers", "subs_gained_7d", "views_48h", "views_last_15_videos", "videos"];
  appendFileSync(new URL(`stats-${month}.jsonl`, histDir),
    JSON.stringify({ t: now.toISOString(), platforms: stats.platforms.map((p) => ({ id: p.id,
      m: Object.fromEntries((p.metrics || []).filter((m) => KEEP.includes(m.key) && m.state === "ok" && typeof m.value === "number").map((m) => [m.key, m.value])) })) }) + "\n");
}
writeFileSync(new URL("index.json", histDir),
  JSON.stringify({ updated: now.toISOString(), files: readdirSync(histDir).filter((x) => x.endsWith(".jsonl")).sort() }, null, 2) + "\n");
const history = { work: readHist("work-"), stats: readHist("stats-") };
const batch = D.analyze({ screen, stats, history }, now);

let prev = null;
try { prev = JSON.parse(readFileSync(new URL("../decisions.json", import.meta.url), "utf8")); } catch (e) {}
const changes = prev && Array.isArray(prev.items)
  ? D.diff(prev, batch)
  : { new: batch.items, escalated: [], resolved: [] };

const out = { asOf: batch.asOf, sources: batch.sources, items: batch.items, workers: batch.workers ?? null, changes };
writeFileSync(new URL("../decisions.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`batch ${out.asOf}: ${out.items.length} decisions, ${changes.new.length} new, ${changes.escalated.length} escalated, ${changes.resolved.length} resolved`);
