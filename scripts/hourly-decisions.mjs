/* مكوك بيشو — الدفعة الساعية للقرارات.
   بيقرأ نفس ملف القواعد decisions.js (نفس اللي بيشتغل في المتصفح) مع أحدث أرقام عامة،
   ويكتب decisions.json: الدفعة + الفرق عن اللي قبلها (جديد/اتصعّد/اتقفل). */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const D = require("../decisions.js");

const FEEDS = {
  screen: "https://bishoynabilanis.github.io/work-screen/feed.json",
  stats: "https://bishoynabilanis.github.io/mohandes-stats/data.json",
  tr: "https://bishoynabilanis.github.io/trendradar/videos.json",
  jessicaSitemap: "https://bishoynabilanis.github.io/jessica/sitemap.xml"
};

/* تريند رادار: آخر فيديو من videos.json */
async function getTr() {
  const v = await get(FEEDS.tr);
  if (!Array.isArray(v) || !v.length) return null;
  let latest = null, latestTitle = null;
  for (const it of v) {
    const t = Date.parse(it && it.ts || "");
    if (!isNaN(t) && (latest === null || it.ts > latest)) { latest = it.ts; latestTitle = it.title || null; }
  }
  return latest ? { latest, latestTitle, count: v.length } : null;
}

/* جيسيكا: عدد صفحات خريطة الموقع وأحدث تعديل */
async function getJessica() {
  try {
    const r = await fetch(FEEDS.jessicaSitemap, { cache: "no-store" });
    if (!r.ok) return null;
    const xml = await r.text();
    const pages = (xml.match(/<loc>/g) || []).length;
    let lastmod = null;
    const mods = xml.match(/<lastmod>([^<]+)<\/lastmod>/g) || [];
    for (const m of mods) {
      const d = m.replace(/<\/?lastmod>/g, "");
      if (lastmod === null || d > lastmod) lastmod = d;
    }
    return pages ? { pages, lastmod } : null;
  } catch (e) { return null; }
}

/* جيتهاب: برّهات مفتوحة قديمة (يومين+) ومدموجة آخر ٧ أيام. الرد الفاشل بيرجع null والتجميع في decisions.js بيعتبره فشل مش صفر. */
async function getGithub() {
  const parts = [];
  for (const repo of ["work-screen", "jessica"]) {
    const base = "https://api.github.com/repos/bishoynabilanis/" + repo + "/pulls?per_page=30";
    parts.push({ repo, open: await get(base + "&state=open"), closed: await get(base + "&state=closed&sort=updated&direction=desc") });
  }
  return D.githubSummary(parts, new Date());
}

async function get(url) {
  try {
    /* من غير توكن حد الطلبات ٦٠ في الساعة لكل IP وبيتشارك مع باقي الراننرز، فبنبعت توكن الـ workflow لو موجود. */
    const headers = process.env.GITHUB_TOKEN && url.startsWith("https://api.github.com/") ? { authorization: "Bearer " + process.env.GITHUB_TOKEN } : {};
    const r = await fetch(url, { cache: "no-store", headers });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

/* فيسبوك جيسيكا: لقطة أرقام الصفحة بتوصل من ريتش وبتتطبع هنا في المستودع (data/jessica-fb.json).
   الناقص أو الأقدم من ساعتين = مجهول مش صفر (نفس قاعدة باقي المصادر). */
function getJessicaFb() {
  try {
    const raw = JSON.parse(readFileSync(new URL("../data/jessica-fb.json", import.meta.url), "utf8"));
    const t = Date.parse(String(raw.taken_at_dubai || "").replace(" ", "T") + ":00+04:00");
    if (isNaN(t)) return { feed: null, expected: true };
    if (Date.now() - t > 2 * 3600 * 1000) return { feed: null, expected: true };
    return { feed: { takenAt: new Date(t).toISOString(), fans: raw.fans ?? null, followers: raw.followers ?? null,
      totals: raw.totals || null, insights: raw.insights_totals || null }, expected: true };
  } catch (e) { return { feed: null, expected: false }; }
}

const [screen, stats, tr, jessica, github] = await Promise.all([
  get(FEEDS.screen), get(FEEDS.stats), getTr(), getJessica(), getGithub()
]);
const jessicaFb = getJessicaFb();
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
  const platforms = stats.platforms.filter((p) => p && typeof p === "object" && !Array.isArray(p));
  const KEEP = ["subscribers", "subs_gained_7d", "views_48h", "views_last_15_videos", "videos"];
  appendFileSync(new URL(`stats-${month}.jsonl`, histDir),
    JSON.stringify({ t: now.toISOString(), platforms: platforms.map((p) => ({ id: p.id,
      m: Object.fromEntries((Array.isArray(p.metrics) ? p.metrics : []).filter((m) => m && KEEP.includes(m.key) && m.state === "ok" && typeof m.value === "number").map((m) => [m.key, m.value])) })) }) + "\n");
  /* لقطات مشاهدات كل فيديو يوتيوب (u=الرابط، d=تاريخ النشر، v=المشاهدات) —
     منها مشاهدات أول ٢٤/٤٨ ساعة لقاعدة «أحسن وقت للنشر» بدل إجمالي المشاهدات المظلّل بالعمر. */
  const yt = platforms.find((p) => p.id === "youtube");
  const vids = ((yt && yt.items) || []).map((it) => {
    const m = (it.metrics || []).find((x) => x.label === "مشاهدات" && typeof x.value === "number");
    return it.url && it.date && m ? { u: it.url, d: it.date, v: m.value } : null;
  }).filter(Boolean);
  if (vids.length) {
    appendFileSync(new URL(`videos-${month}.jsonl`, histDir),
      JSON.stringify({ t: now.toISOString(), vids }) + "\n");
  }
}
writeFileSync(new URL("index.json", histDir),
  JSON.stringify({ updated: now.toISOString(), files: readdirSync(histDir).filter((x) => x.endsWith(".jsonl")).sort() }, null, 2) + "\n");
const history = { work: readHist("work-"), stats: readHist("stats-"), videos: readHist("videos-") };
let prev = null;
try { prev = JSON.parse(readFileSync(new URL("../decisions.json", import.meta.url), "utf8")); } catch (e) {}
const ghStable = D.stabilizeGithub(github, prev, now);
if (jessicaFb.feed) {
  appendFileSync(new URL(`fb-${month}.jsonl`, histDir),
    JSON.stringify({ t: now.toISOString(), takenAt: jessicaFb.feed.takenAt, fans: jessicaFb.feed.fans,
      followers: jessicaFb.feed.followers, totals: jessicaFb.feed.totals }) + "\n");
}
const batch = D.analyze({ screen, stats, history, tr, jessica, jessicaFb: jessicaFb.feed, github: ghStable,
  expect: { tr: true, jessica: true, github: true, jessicaFb: jessicaFb.expected } }, now);

const diffed = prev && Array.isArray(prev.items)
  ? D.diff(prev, batch)
  : { new: batch.items, escalated: [], resolved: [] };
const mem = D.rememberResolved(prev, D.withdrawUnverifiedFacebook(stats, diffed, now), now);

const out = { asOf: batch.asOf, github: ghStable, sources: batch.sources, items: batch.items, workers: batch.workers ?? null, changes: mem.changes, resolvedLog: mem.resolvedLog };
writeFileSync(new URL("../decisions.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`batch ${out.asOf}: ${out.items.length} decisions, ${mem.changes.new.length} new, ${mem.changes.escalated.length} escalated, ${mem.changes.resolved.length} resolved`);
