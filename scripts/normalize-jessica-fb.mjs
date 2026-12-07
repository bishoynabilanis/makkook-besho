#!/usr/bin/env node
/* مُطبّع لقطات فيسبوك جيسيكا → data/jessica-fb.json
   بياخد اللقطة الخام اللي بتوصل من ريتش (Meta page insights) ويطلّع نسخة تجميعية آمنة للنشر:
   - حقول مسموحة بس (whitelist): مفيش نصوص بوستات ولا أسماء ولا أي حاجة برّه العقد.
   - "n/a" بتتحول null (مجهول)، ممنوع تتحول 0.
   - أي رقم مش رقم صحيح موجب/صفر = رفض كامل للّقطة (exit 1)، مفيش دفع لملف مكسور.
   الاستخدام: node scripts/normalize-jessica-fb.mjs <raw.json> [out.json]   (الافتراضي: data/jessica-fb.json) */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

function makeChecker(problems) {
  const bad = (msg) => { problems.push(msg); };
  const num = (v, where, { nullable = false } = {}) => {
    if (v === "n/a" || v === null || v === undefined) {
      if (nullable) return null;
      bad(`${where}: missing`);
      return 0;
    }
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || !Number.isInteger(v)) {
      bad(`${where}: not a non-negative integer`);
      return 0;
    }
    return v;
  };
  return { bad, num };
}

const INSIGHT_KEYS = [
  "page_daily_follows", "page_daily_unfollows_unique", "page_follows",
  "page_media_view", "page_post_engagements", "page_total_media_view_unique", "page_views_total"
];

export function normalize(raw, problemsOut) {
  const problems = problemsOut || [];
  const { bad, num } = makeChecker(problems);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) { bad("root: not an object"); return null; }
  if (raw.page !== "jessica") bad(`page: expected "jessica", got ${JSON.stringify(raw.page)}`);
  if (typeof raw.taken_at_dubai !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(raw.taken_at_dubai)) {
    bad("taken_at_dubai: must be 'YYYY-MM-DD HH:MM' (Dubai)");
  }
  const fans = num(raw.fans, "fans");
  const followers = num(raw.followers, "followers");

  const insights_totals = {};
  const ins = raw.insights && typeof raw.insights === "object" ? raw.insights : {};
  for (const k of INSIGHT_KEYS) {
    const arr = Array.isArray(ins[k]) ? ins[k] : [];
    insights_totals[k] = arr.reduce((a, v) => a + num(v, `insights.${k}[]`), 0);
  }

  if (!Array.isArray(raw.posts)) bad("posts: not an array");
  const posts = (Array.isArray(raw.posts) ? raw.posts : []).map((p, i) => {
    const w = `posts[${i}]`;
    if (!p || typeof p !== "object") { bad(`${w}: not an object`); return null; }
    if (typeof p.id !== "string" || !/^\d+_\d+$/.test(p.id)) bad(`${w}.id: bad shape`);
    if (typeof p.created !== "string" || isNaN(Date.parse(p.created))) bad(`${w}.created: not a date`);
    return {
      id: String(p.id || ""),
      created: String(p.created || ""),
      impressions_unique: num(p.post_impressions_unique, `${w}.impressions_unique`, { nullable: true }),
      clicks: num(p.post_clicks, `${w}.clicks`),
      reactions_like: num(p.post_reactions_like_total, `${w}.reactions_like`),
      reactions: num(p.reactions, `${w}.reactions`),
      comments: num(p.comments, `${w}.comments`),
      shares: num(p.shares, `${w}.shares`)
    };
  }).filter(Boolean);

  const totals = {
    posts: posts.length,
    impressions_unique: posts.every((p) => p.impressions_unique !== null)
      ? posts.reduce((a, p) => a + p.impressions_unique, 0) : null,
    clicks: posts.reduce((a, p) => a + p.clicks, 0),
    reactions: posts.reduce((a, p) => a + p.reactions, 0),
    reactions_like: posts.reduce((a, p) => a + p.reactions_like, 0),
    comments: posts.reduce((a, p) => a + p.comments, 0),
    shares: posts.reduce((a, p) => a + p.shares, 0)
  };

  if (problems.length) return null;
  return {
    schema: "jessica-fb/1",
    page: "jessica",
    page_id: typeof raw.page_id === "string" ? raw.page_id : null,
    taken_at_dubai: raw.taken_at_dubai,
    normalized_at: new Date().toISOString(),
    fans, followers, insights_totals, posts, totals
  };
}

/* عقد الكاتب قبل أي دفع: الملف الناتج لازم يعدّي الفحص ده، وممنوع فيه نصوص أو حقول زيادة. */
export function checkContract(out) {
  const errs = [];
  if (!out || out.schema !== "jessica-fb/1") errs.push("schema");
  const s = JSON.stringify(out);
  if (/text_start|"decisions"|أهلًا/.test(s)) errs.push("forbidden content leaked");
  const POST_KEYS = ["id", "created", "impressions_unique", "clicks", "reactions_like", "reactions", "comments", "shares"];
  for (const p of out.posts || []) {
    for (const k of Object.keys(p)) if (!POST_KEYS.includes(k)) errs.push(`post key not in contract: ${k}`);
  }
  return errs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const inPath = process.argv[2];
  const outPath = process.argv[3] || new URL("../data/jessica-fb.json", import.meta.url).pathname;
  if (!inPath) { console.error("usage: node scripts/normalize-jessica-fb.mjs <raw.json> [out.json]"); process.exit(2); }
  let raw;
  try { raw = JSON.parse(readFileSync(inPath, "utf8")); }
  catch (e) { console.error("raw snapshot unreadable: " + e.message); process.exit(1); }
  const probs = [];
  const out = normalize(raw, probs);
  if (!out) { console.error("snapshot rejected:\n" + probs.map((p) => "- " + p).join("\n")); process.exit(1); }
  const errs = checkContract(out);
  if (errs.length) { console.error("contract violated:\n" + errs.map((p) => "- " + p).join("\n")); process.exit(1); }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`ok: ${outPath} (${out.totals.posts} posts, taken ${out.taken_at_dubai})`);
}
