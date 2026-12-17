/* اختبارات مخ القرارات — شغّالها: node tests/decisions-test.js
   DECISIONS_BAD=<رقم فحص> بيقلب توقّع الفحص ده عشان يفشل قصدي — بيثبت إن الاختبار بيلقط الغلط. */
"use strict";
var D = require("../decisions.js");

var BAD = Number(process.env.DECISIONS_BAD || 0);
var n = 0, fails = 0;
function check(name, cond) {
  n++;
  var expect = !(BAD === n); /* الفحص المقلوب لازم يفشل */
  var ok = !!cond === expect;
  if (!ok) { fails++; console.log("FAIL #" + n + " " + name); }
  else console.log("PASS #" + n + " " + name);
}

var NOW = new Date("2026-12-01T10:00:00Z");
function isoDaysAgo(d) { return new Date(NOW.getTime() - d * 86400000).toISOString(); }
function isoHoursAgo(h) { return new Date(NOW.getTime() - h * 3600000).toISOString(); }

/* ---- فيدكشر ثابت: شاشة المكتب ---- */
function screenFx(over) {
  var base = {
    updated: isoHoursAgo(1),
    assistant: { name: "ريم", state: "شغّالة" },
    departments: [],
    staff: [
      { id: "c1", name: "سلمى", title: "جدول النشر", state: "done", time: isoHoursAgo(3) },
      { id: "c2", name: "يوسف", title: "مسودات فيسبوك", state: "running", time: isoHoursAgo(1) },
      { id: "v1", name: "ريان", title: "رفع الشورتس", state: "blocked", time: isoHoursAgo(96) }
    ],
    tasks: [], handoffs: []
  };
  if (over) for (var k in over) base[k] = over[k];
  return base;
}

/* ---- فيدكشر ثابت: أرقام القنوات ---- */
function ytItem(title, daysAgo, views) {
  return { title: title, url: null, date: isoDaysAgo(daysAgo), kind: "فيديو",
    metrics: [{ label: "مشاهدات", value: views }] };
}
function statsFx(over) {
  var base = {
    updated_at: isoHoursAgo(4),
    platforms: [
      { id: "youtube", name: "يوتيوب", state: "ok", read_at: isoHoursAgo(4),
        metrics: [
          { key: "subscribers", label: "مشتركين", value: 43, state: "ok" },
          { key: "subs_gained_7d", label: "مشتركين جداد (٧ أيام)", value: 2, state: "ok" },
          { key: "views_48h", label: "مشاهدات آخر ٤٨ ساعة", value: 2256, state: "ok" }
        ],
        items: [ytItem("الخلاط مش بيلف؟", 2, 586), ytItem("الغسالة مش بتلف؟", 6, 1274), ytItem("المكنسة شفطها ضعيف؟", 8, 12), ytItem("الكاتل مش بيسخّن؟", 8, 302), ytItem("طريقة عمل السيريا", 78, 440), ytItem("السخان شغال", 6, 1264)] },
      { id: "facebook", name: "فيسبوك", state: "ok", read_at: isoHoursAgo(4), metrics: [], items: [ytItem("بوست فيسبوك", 2, 0)] },
      { id: "instagram", name: "إنستجرام", state: "ok", read_at: isoHoursAgo(4), metrics: [], items: [ytItem("ريل إنستجرام", 2, 0)] },
      { id: "tiktok", name: "تيك توك", state: "ok", read_at: isoHoursAgo(4), metrics: [], items: [] },
      { id: "pinterest", name: "بنترست", state: "ok", read_at: isoHoursAgo(4), metrics: [], items: [{ title: "pin", url: null, date: null, kind: "دبوس", metrics: [] }] },
      { id: "trendradar_youtube", name: "تريند رادار (يوتيوب)", state: "ok", read_at: isoHoursAgo(4),
        metrics: [
          { key: "subscribers", label: "مشتركين", value: 5, state: "ok" },
          { key: "views_last_15_videos", label: "مشاهدات آخر ١٥ فيديو", value: 474, state: "ok" }
        ],
        items: [ { title: "Pakistan troops to Saudi", url: null, kind: "فيديو", metrics: [{ label: "مشاهدات", value: 3 }] } ] }
    ]
  };
  if (over) for (var k in over) base[k] = over[k];
  return base;
}

function batch(fx) { return D.analyze(fx, NOW); }
function keys(b) { return b.items.map(function (i) { return i.key; }); }
function has(b, k) { return keys(b).indexOf(k) !== -1; }
function grp(b, k) { for (var i = 0; i < b.items.length; i++) if (b.items[i].key === k) return b.items[i].group; return null; }

/* ====== الحالة الطبيعية ====== */
var normal = batch({ screen: screenFx(), stats: statsFx() });

check("الدفعة ليها asOf بصيغة ISO", /^\d{4}-\d{2}-\d{2}T/.test(normal.asOf));
check("مصادر الدفعتين متسجلة", normal.sources.screen !== null && normal.sources.stats !== null);
check("قرار العضو الواقف بيطلع", has(normal, "staff-blocked-v1"));
check("قرار العضو الواقف في مجموعة «عايز قرار»", grp(normal, "staff-blocked-v1") === "decide");
check("يوتيوب مش متأخر (آخر فيديو من يومين) فمفيش yt-overdue", !has(normal, "yt-overdue"));
check("زخم المشتركين بيطلع", has(normal, "yt-momentum") && grp(normal, "yt-momentum") === "working");
check("آخر فيديو (586 > وسيط الباقي) بيطلع كشغّال", has(normal, "recent-video-strong"));
check("النشر على ٣ منصات بيطلع", has(normal, "multi-platform"));
check("تريند رادار (٥ مشتركين) بتطلع «محتاجة دفعة»", has(normal, "tr-push") && grp(normal, "tr-push") === "watch");
check("تيك توك من غير عناصر مابتطلعش كمنصة ساكتة (المجهول مش غلط)", !has(normal, "silent-tiktok"));
check("بنترست (تواريخ null) مابتطلعش كمنصة ساكتة", !has(normal, "silent-pinterest"));
check("شاشة محدثة من ساعة مابتطلعش «مش بتحدّث»", !has(normal, "screen-stale"));
check("الترتيب تنازلي حسب الأولوية", (function () { var p = normal.items.map(function (i) { return i.priority; }); for (var i = 1; i < p.length; i++) if (p[i] > p[i - 1]) return false; return true; })());
check("كل قرار معاه ليه وفعل ومصدر", normal.items.every(function (i) { return i.why && i.action && i.source && i.title; }));

/* ====== يوتيوب اتأخر ====== */
var stale = statsFx();
stale.platforms[0].items = [ytItem("فيديو قديم", 6, 100), ytItem("أقدم", 10, 200)];
var bStale = batch({ screen: screenFx(), stats: stale });
check("يوتيوب متأخر ٦ أيام → قرار نشر", has(bStale, "yt-overdue") && grp(bStale, "yt-overdue") === "decide");
check("قرار التأخير فيه اسم آخر فيديو ومدته", (function () { for (var i = 0; i < bStale.items.length; i++) if (bStale.items[i].key === "yt-overdue") return bStale.items[i].why.indexOf("فيديو قديم") !== -1 && bStale.items[i].why.indexOf("من 6 أيام") !== -1; return false; })());
check("التأخير بيلغي «آخر فيديو شغال»", !has(bStale, "recent-video-strong"));

/* ====== منصة ساكتة ====== */
function facebookState(coverage, items, more, clock) {
  var data = statsFx(), fb = data.platforms[1], now = clock || NOW;
  fb.items_coverage = coverage; fb.items = items;
  data.platforms[2].items = [ytItem("old Instagram", 22, 0)];
  data.platforms = data.platforms.concat(more || []);
  var prior = { items: [{key:"silent-facebook",title:"Facebook 20 days"},{key:"other",title:"other"}], resolvedLog: [{sig:"retained|2",resolvedAt:isoDaysAgo(1)}] };
  var current = D.analyze({stats:data}, now);
  var remembered = D.rememberResolved(prior, D.withdrawUnverifiedFacebook(data, D.diff(prior, current), now), now);
  return [has(current,"silent-facebook"), remembered.changes.resolved.some(function (x) { return x.key === "silent-facebook"; }),
    remembered.resolvedLog.some(function (x) { return x.sig.indexOf("silent-facebook|") === 0; }), has(current,"silent-instagram"),
    remembered.resolvedLog.some(function (x) { return x.sig === "other|other"; })].join();
}
var oldFb = ytItem("old Facebook", 20, 0), recentFb = ytItem("recent Facebook", 2, 0);
var withdrawn = "false,false,false,true,true", restored = "false,true,true,true,true";
check("an old Facebook sample without complete coverage is silently withdrawn", facebookState(undefined,[oldFb]) === withdrawn);
check("partial Facebook coverage is no proof of recovery", facebookState("partial",[recentFb]) === withdrawn);
check("complete coverage with an old verifiable post still supports the original alert", facebookState("complete",[oldFb]) === "true,false,false,true,true");
check("complete coverage confirms a recent verifiable Facebook post", facebookState("complete",[recentFb]) === restored);
check("exactly 14 days is old, not resumed posting", facebookState("complete",[ytItem("boundary",14,0)]) === "true,false,false,true,true");
check("publication at the current time is admissible", facebookState("complete",[ytItem("now",0,0)]) === restored);
check("future publication beside a recent valid item cannot certify recovery", facebookState("complete",[recentFb,ytItem("future",-1,0)]) === withdrawn);
check("empty item list is not evidence of silence", facebookState("complete",[]) === withdrawn);
check("malformed Facebook collection does not hide Instagram", facebookState("complete",{0:recentFb,length:1}) === withdrawn);
check("null item next to a recent valid item is ambiguous", facebookState("complete",[recentFb,null]) === withdrawn);
check("malformed Facebook item metrics do not stop unrelated rules", facebookState("complete",[Object.assign({},recentFb,{metrics:[null]})]) === withdrawn);
check("conflicting duplicate Facebook rows fail closed both ways", facebookState("complete",[oldFb],[{id:"facebook",items_coverage:"complete",items:[recentFb]}]) === withdrawn && facebookState("complete",[recentFb],[{id:"facebook",items_coverage:"partial",items:[oldFb]}]) === withdrawn);
check("null platform slot does not hide the unrelated Instagram alert", facebookState(undefined,[oldFb],[null]) === withdrawn);
var invalidDates = ["2026-11-31T12:00:00+04:00","2026-11-29T12:00:00","2026-11-29","Nov 29 2026 12:00:00 GMT+0400","2026-11-29T24:00:00+04:00","2026-11-29T12:00:00+04:60","2026-11-29T12:00:00+04:00\n"];
invalidDates.forEach(function (date, index) {
  check("reject malformed Facebook timestamp " + (index + 1) + " near both decision thresholds", [NOW,new Date("2027-01-10T00:00:00Z")].every(function (now) {
    return facebookState("complete",[{title:"invalid",date:date}],null,now) === withdrawn;
  }));
});
check("valid Dubai offset supports a verified recent post", facebookState("complete",[{title:"valid",date:"2026-11-29T12:00:00+04:00"}]) === restored);
check("valid UTC leap-day timestamp with milliseconds can certify recovery", facebookState("complete",[{title:"valid",date:"2028-02-29T12:00:00.123Z"}],null,new Date("2028-03-02T00:00:00Z")) === restored);

/* ====== شاشة قديمة ====== */
var bOldFeed = batch({ screen: screenFx({ updated: isoHoursAgo(9) }), stats: statsFx() });
check("شاشة قديمة ٩ ساعات → تحذير", has(bOldFeed, "screen-stale"));

/* ====== مصادر ناقصة ====== */
var bNone = batch({ screen: null, stats: null });
check("مفيش مصادر → تحذيرين «مش واصلة» من غير ما يقع", has(bNone, "src-screen-missing") && has(bNone, "src-stats-missing"));
var bEmpty = batch(null);
check("analyze(null) مابتقعش", Array.isArray(bEmpty.items));

/* ====== الفرق بين دفعتين ====== */
var prev = batch({ screen: screenFx({ staff: screenFx().staff.slice(0, 2) }), stats: statsFx() });
var next = batch({ screen: screenFx(), stats: statsFx() });
var df = D.diff(prev, next);
check("diff بيلقط القرار الجديد", df["new"].some(function (i) { return i.key === "staff-blocked-v1"; }));
check("diff مابيكرّرش الموجود", !df["new"].some(function (i) { return i.key === "yt-momentum"; }));
var df2 = D.diff(next, prev);
check("diff بيلقط اللي اتقفل", df2.resolved.some(function (i) { return i.key === "staff-blocked-v1"; }));
var esc = D.diff({ items: [{ key: "yt-overdue", priority: 55 }] }, { items: [{ key: "yt-overdue", priority: 66 }] });
check("صعود أولوية ١٠+ = تصعيد", esc.escalated.length === 1 && esc["new"].length === 0);

/* ====== التذكير والتأنيث في قرار الواقف ====== */
var bMale = batch({ screen: screenFx(), stats: statsFx() });
check("عضو ولد واقف → «واقف»", (function () { for (var i = 0; i < bMale.items.length; i++) if (bMale.items[i].key === "staff-blocked-v1") return bMale.items[i].title.indexOf("واقف") !== -1 && bMale.items[i].title.indexOf("واقفة") === -1; return false; })());
var fxF = screenFx(); fxF.staff[2] = { id: "v9", name: "هبة", title: "شورتس", state: "blocked", time: isoHoursAgo(30), g: "f" };
var bFem = batch({ screen: fxF, stats: statsFx() });
check("عضوة واقفة → «واقفة» و«محتاجة»", (function () { for (var i = 0; i < bFem.items.length; i++) if (bFem.items[i].key === "staff-blocked-v9") return bFem.items[i].title.indexOf("واقفة") !== -1 && bFem.items[i].action.indexOf("محتاجة") !== -1; return false; })());

/* ====== القواعد الغنية ====== */
var bRich = batch({ screen: screenFx(), stats: statsFx() });
check("مقارنة المنصات بتطلع ويوتيوب في المقدمة", (function () { for (var i = 0; i < bRich.items.length; i++) if (bRich.items[i].key === "platform-compare") return bRich.items[i].title.indexOf("يوتيوب") !== -1; return false; })());
var onePlat = statsFx(); onePlat.platforms = [onePlat.platforms[0]];
check("منصة واحدة بس → مفيش مقارنة", !has(batch({ screen: screenFx(), stats: onePlat }), "platform-compare"));
check("٦ فيديوهات بس → مفيش حكم على أحسن وقت", !has(bRich, "best-time"));
var manyVids = statsFx();
manyVids.platforms[0].items = [];
for (var mv = 0; mv < 12; mv++) {
  var hr = mv < 6 ? 9 : 22;
  var dt = new Date(NOW.getTime() - (mv + 2) * 86400000);
  dt.setUTCHours(hr - 4, 0, 0, 0); /* ٩ الصبح / ١٠ بليل بتوقيت دبي */
  manyVids.platforms[0].items.push({ title: "v" + mv, url: "https://youtu.be/v" + mv, date: dt.toISOString(), kind: "فيديو", metrics: [{ label: "مشاهدات", value: mv < 6 ? 900 : 100 }] });
}
/* لقطات وهمية لتاريخ الفيديوهات: قراءة مشاهدات لكل فيديو على عمر محدد بالظبط من نشره */
function vidHistFx(items, ageH, viewsFn) {
  var byT = {};
  for (var i = 0; i < items.length; i++) {
    var t = new Date(Date.parse(items[i].date) + ageH * 3600000).toISOString();
    if (!byT[t]) byT[t] = { t: t, vids: [] };
    byT[t].vids.push({ u: items[i].url, d: items[i].date, v: viewsFn(items[i], i) });
  }
  return Object.keys(byT).sort().map(function (k) { return byT[k]; });
}
var hist24 = vidHistFx(manyVids.platforms[0].items, 24, function (it, i) { return i < 6 ? 700 : 90; });
var bTime = batch({ screen: screenFx(), stats: manyVids, history: { videos: hist24 } });
check("١٢ فيديو (٦ صبح × ٦ بليل) بقراءات ٢٤ ساعة → أحسن وقت الصبح", (function () { for (var i = 0; i < bTime.items.length; i++) if (bTime.items[i].key === "best-time") return bTime.items[i].title.indexOf("الصبح") !== -1; return false; })());
check("الحكم بيذكر «أول ٢٤ ساعة» في السبب", (function () { for (var i = 0; i < bTime.items.length; i++) if (bTime.items[i].key === "best-time") return bTime.items[i].why.indexOf("أول ٢٤ ساعة") !== -1; return false; })());
/* نفس الفيديوهات: الإجمالي يقول الصبح (٩٠٠ مقابل ١٠٠) لكن قراءات أول ٢٤ ساعة تقول بالليل أعلى — الحكم لازم يتبع القراءات */
var hist24flip = vidHistFx(manyVids.platforms[0].items, 24, function (it, i) { return i < 6 ? 100 : 400; });
var bFlip = batch({ screen: screenFx(), stats: manyVids, history: { videos: hist24flip } });
check("قراءات ٢٤ ساعة بتغلّب إجمالي المشاهدات → أحسن وقت بالليل", (function () { for (var i = 0; i < bFlip.items.length; i++) if (bFlip.items[i].key === "best-time") return bFlip.items[i].title.indexOf("بالليل") !== -1; return false; })());
/* قراءات على عمر ٤٠ ساعة (برّه سماح الـ٢٤ ساعة ±٤) بقيم متفاوتة لو اتحسبت غلط هتطلّع حكم — لازم ماتتحسبش */
var hist40 = vidHistFx(manyVids.platforms[0].items, 40, function (it, i) { return i < 6 ? 700 : 90; });
check("قراءات برّه سماح الـ٢٤ ساعة (±٤) → مفيش حكم", !has(batch({ screen: screenFx(), stats: manyVids, history: { videos: hist40 } }), "best-time"));
var hist5 = vidHistFx(manyVids.platforms[0].items.slice(0, 5), 24, function () { return 500; });
check("أقل من ٨ فيديوهات متقاسة → مفيش حكم على أحسن وقت", !has(batch({ screen: screenFx(), stats: manyVids, history: { videos: hist5 } }), "best-time"));
check("مفيش تاريخ فيديوهات خالص → مفيش حكم على أحسن وقت", !has(batch({ screen: screenFx(), stats: manyVids }), "best-time"));
check("مفيش تاريخ لقطات → قاعدة عمق الفريق ساكتة", !has(bRich, "worker-depth"));
var hist = [];
for (var hh = 0; hh < 80; hh++) {
  hist.push({ t: isoHoursAgo(hh), staff: [
    { id: "a", name: "سلمى", state: hh % 2 ? "running" : "done", g: "f" },
    { id: "b", name: "يوسف", state: "running", g: "m" },
    { id: "c", name: "ليلى", state: "waiting", g: "f" } ] });
}
var bHist = batch({ screen: screenFx(), stats: statsFx(), history: { work: hist, stats: [] } });
check("٧٢ لقطة على ٣ أيام → عمق الفريق بيطلع بالأسماء", (function () { for (var i = 0; i < bHist.items.length; i++) if (bHist.items[i].key === "worker-depth") return bHist.items[i].title.indexOf("يوسف") !== -1 && bHist.items[i].title.indexOf("ليلى") !== -1; return false; })());

/* ====== عمق الفريق (النسخة ١٨) ====== */
function histFx(days, pattern) {
  /* لقطة كل ساعة: pattern(state, hourIndex) بتديني حالة كل عضو */
  var out = [];
  for (var h = days * 24; h >= 0; h--) {
    out.push({ t: isoHoursAgo(h), staff: [
      { id: "a", name: "سلمى", state: pattern("a", h), g: "f" },
      { id: "b", name: "يوسف", state: pattern("b", h), g: "m" },
      { id: "c", name: "ليلى", state: pattern("c", h), g: "f" },
      { id: "d", name: "نادر", state: pattern("d", h), g: "m" } ] });
  }
  return out;
}
var ws1 = D.workerStats(histFx(3, function (id) { return id === "d" ? "waiting" : "running"; }), NOW.getTime());
check("workerStats بيجمع ٤ أعضاء ونسب التشغيل صح", ws1.workers.length === 4 && Math.round(ws1.workers[0].runShare * 100) === 100);
var wsNull = D.workerStats([], NOW.getTime());
check("workerStats([]) بترجع null من غير ما تقع", wsNull === null);

/* عضو واقف ٤ لقطات متواصلة في الآخر */
var stuckHist = histFx(3, function (id, h) { if (id === "b" && h <= 3) return "blocked"; return id === "d" ? "waiting" : "running"; });
var bStuck = batch({ screen: screenFx(), stats: statsFx(), history: { work: stuckHist, stats: [] } });
check("واقف ٤ لقطات متواصلة → worker-stuck-b في «عايز قرار»", has(bStuck, "worker-stuck-b") && grp(bStuck, "worker-stuck-b") === "decide");
var stuckShort = histFx(3, function (id, h) { if (id === "b" && h <= 1) return "blocked"; return id === "d" ? "waiting" : "running"; });
check("واقف لقطتين بس → مفيش worker-stuck", !has(batch({ screen: screenFx(), stats: statsFx(), history: { work: stuckShort, stats: [] } }), "worker-stuck-b"));

/* مسار الشورتس: سجل النشر بيكتم إنذار الوقوف الكاذب */
function histShorts() {
  var out = [];
  for (var h = 72; h >= 0; h--) {
    out.push({ t: isoHoursAgo(h), staff: [
      { id: "v1", name: "ريان", state: h <= 3 ? "blocked" : "running", g: "m" },
      { id: "c2", name: "يوسف", state: "running", g: "m" } ] });
  }
  return out;
}
var bLaneFresh = batch({ screen: screenFx(), stats: statsFx(), history: { work: histShorts(), stats: [] }, tr: trFx(2) });
check("مسار الشورتس + نشر من ساعتين → مفيش worker-stuck-v1 (إنذار كاذب)", !has(bLaneFresh, "worker-stuck-v1"));
var bLaneDaily = batch({ screen: screenFx(), stats: statsFx(), history: { work: histShorts(), stats: [] }, tr: trFx(30) });
check("مسار الشورتس + آخر نشر من ٣٠ ساعة → مفيش worker-stuck-v1 (جوّه إيقاع النشر اليومي)", !has(bLaneDaily, "worker-stuck-v1"));
var bLaneStale = batch({ screen: screenFx(), stats: statsFx(), history: { work: histShorts(), stats: [] }, tr: trFx(50) });
check("مسار الشورتس + آخر نشر من ٥٠ ساعة → worker-stuck-v1 بيطلع", has(bLaneStale, "worker-stuck-v1"));
var bLaneNone = batch({ screen: screenFx(), stats: statsFx(), history: { work: histShorts(), stats: [] } });
check("مسار الشورتس من غير سجل نشر خالص → worker-stuck-v1 بيطلع", has(bLaneNone, "worker-stuck-v1"));
var bLaneOther = batch({ screen: screenFx(), stats: statsFx(), history: { work: stuckHist, stats: [] }, tr: trFx(2) });
check("نشر جديد لكن العضو مش على مسار الشورتس → worker-stuck-b بيطلع", has(bLaneOther, "worker-stuck-b"));

/* القاعدة ٢ كمان: نفس بوابة سجل النشر على مسار الشورتس */
check("قاعدة ٢: مسار الشورتس + نشر من ساعتين → مفيش staff-blocked-v1", !has(bLaneFresh, "staff-blocked-v1"));
check("قاعدة ٢: مسار الشورتس + آخر نشر من ٣٠ ساعة → مفيش staff-blocked-v1", !has(bLaneDaily, "staff-blocked-v1"));
check("قاعدة ٢: مسار الشورتس + آخر نشر من ٥٠ ساعة → staff-blocked-v1 بيطلع", has(bLaneStale, "staff-blocked-v1"));
check("قاعدة ٢: مسار الشورتس من غير سجل نشر → staff-blocked-v1 بيطلع", has(bLaneNone, "staff-blocked-v1"));
var fxOther = screenFx(); fxOther.staff[2] = { id: "v2", name: "كريم", title: "مونتاج الفيديو الطويل", state: "blocked", time: isoHoursAgo(5), g: "m" };
check("قاعدة ٢: مسار تاني + نشر جديد → staff-blocked-v2 بيطلع", has(batch({ screen: fxOther, stats: statsFx(), tr: trFx(2) }), "staff-blocked-v2"));

/* عضو شغله خفيف على ٣ أيام */
check("نادر (مش شغّال خالص على ٣ أيام) → worker-idle-d", has(bStuck, "worker-idle-d") && grp(bStuck, "worker-idle-d") === "watch");
var allBusy = histFx(3, function () { return "running"; });
var bBusy = batch({ screen: screenFx(), stats: statsFx(), history: { work: allBusy, stats: [] } });
check("الكل شغّال → مفيش worker-idle", !has(bBusy, "worker-idle-d"));
var shortHist = histFx(1, function (id) { return id === "d" ? "waiting" : "running"; });
check("يوم واحد بس → مفيش أحكام عمق (لا idle ولا load)", !has(batch({ screen: screenFx(), stats: statsFx(), history: { work: shortHist, stats: [] } }), "worker-idle-d") && !has(batch({ screen: screenFx(), stats: statsFx(), history: { work: shortHist, stats: [] } }), "worker-load"));

/* واحد شايل الحمل: سلمى شغّالة دايمًا، الباقي أقل من النص */
var loadHist = histFx(3, function (id, h) { if (id === "a") return "running"; return h % 4 === 0 ? "running" : "waiting"; });
var bLoad = batch({ screen: screenFx(), stats: statsFx(), history: { work: loadHist, stats: [] } });
check("سلمى ١٠٠٪ والباقي ~٢٥٪ → worker-load باسمها", (function () { for (var i = 0; i < bLoad.items.length; i++) if (bLoad.items[i].key === "worker-load") return bLoad.items[i].title.indexOf("سلمى") !== -1; return false; })());
check("الكل نفس النسبة → مفيش worker-load", !has(bBusy, "worker-load"));

/* الإنجاز: انتقالات شغّال ← خلّص آخر ٢٤ ساعة */
var thruHist = histFx(3, function (id, h) { if (h % 2 === 0) return "running"; return "done"; });
var bThru = batch({ screen: screenFx(), stats: statsFx(), history: { work: thruHist, stats: [] } });
check("تبديل شغّال/خلّص كل ساعة → team-throughput بيطلع", has(bThru, "team-throughput") && grp(bThru, "team-throughput") === "working");
check("مفيش انتقالات → مفيش team-throughput", !has(bBusy, "team-throughput"));
var bNoHist = batch({ screen: screenFx(), stats: statsFx() });
check("مفيش تاريخ خالص → قواعد العمق الأربعة ساكتة", !has(bNoHist, "team-throughput") && !has(bNoHist, "worker-load") && !has(bNoHist, "worker-stuck-b"));
check("الدفعة فيها workers لما التاريخ يكفي", bThru.workers && bThru.workers.workers.length === 4);
check("الدفعة من غير تاريخ workers فيها null", bNoHist.workers === null);

/* ====== صياغة المدة ====== */
check("agoDays: يوم/يومين/أيام", D.agoDays(1) === "من يوم" && D.agoDays(2) === "من يومين" && D.agoDays(5) === "من 5 أيام" && D.agoDays(12) === "من 12 يوم");

/* ====== مصادر جديدة (النسخة ١٩): تريند رادار، جيسيكا، جيتهاب ====== */
function trFx(hoursAgo) { return { latest: isoHoursAgo(hoursAgo), latestTitle: "فيديو تجريبي", count: 12 }; }
function jessicaFx(daysAgo) { return { pages: 240, lastmod: isoDaysAgo(daysAgo).slice(0, 10) }; }
function ghFx(openOld, merged7d) { return { openOld: openOld || [], merged7d: merged7d || 0, fetchedAt: NOW.toISOString() }; }

var bTrOld = batch({ screen: screenFx(), stats: statsFx(), tr: trFx(60) });
check("تريند رادار: آخر فيديو من ٦٠ ساعة → tr-cadence في «عايز قرار»", has(bTrOld, "tr-cadence") && grp(bTrOld, "tr-cadence") === "decide");
var bTrFresh = batch({ screen: screenFx(), stats: statsFx(), tr: trFx(10) });
check("تريند رادار: فيديو من ١٠ ساعات → مفيش tr-cadence", !has(bTrFresh, "tr-cadence"));

var bJessOld = batch({ screen: screenFx(), stats: statsFx(), jessica: jessicaFx(10) });
check("جيسيكا: آخر تعديل من ١٠ أيام → jessica-stale في «رصد»", has(bJessOld, "jessica-stale") && grp(bJessOld, "jessica-stale") === "watch");
var bJessFresh = batch({ screen: screenFx(), stats: statsFx(), jessica: jessicaFx(2) });
check("جيسيكا: تعديل من يومين → مفيش jessica-stale", !has(bJessFresh, "jessica-stale"));

var bGhWait = batch({ screen: screenFx(), stats: statsFx(), github: ghFx([{ repo: "work-screen", title: "T3 UI", created: isoDaysAgo(3) }, { repo: "jessica", title: "share", created: isoDaysAgo(2) }], 0) });
check("برّهات قديمة → pr-waiting في «عايز قرار» بالعدد", has(bGhWait, "pr-waiting") && bGhWait.items.filter(function (i) { return i.key === "pr-waiting"; })[0].title.indexOf("2") !== -1);
var bGhNone = batch({ screen: screenFx(), stats: statsFx(), github: ghFx([], 0) });
check("مفيش برّهات قديمة → مفيش pr-waiting", !has(bGhNone, "pr-waiting"));

var bGhMerged = batch({ screen: screenFx(), stats: statsFx(), github: ghFx([], 4) });
check("٤ برّهات اتدمجت الأسبوع ده → pr-merged في «شغّال»", has(bGhMerged, "pr-merged") && grp(bGhMerged, "pr-merged") === "working");
check("برّه واحد بس → مفيش pr-merged", !has(batch({ screen: screenFx(), stats: statsFx(), github: ghFx([], 1) }), "pr-merged"));

var bExpect = batch({ screen: screenFx(), stats: statsFx(), expect: { tr: true, jessica: true, github: true } });
check("المصادر متوقعة ومش واصلة → src-tr/jessica/github-missing", has(bExpect, "src-tr-missing") && has(bExpect, "src-jessica-missing") && has(bExpect, "src-github-missing"));
var bNoExpect = batch({ screen: screenFx(), stats: statsFx() });
check("من غير expect → مفيش src للمصادر الجديدة (المتصفح والفيدكشرز القديمة)", !has(bNoExpect, "src-tr-missing") && !has(bNoExpect, "src-jessica-missing") && !has(bNoExpect, "src-github-missing"));
check("sources بتحمل تواريخ المصادر الجديدة", (function () { var b = batch({ screen: screenFx(), stats: statsFx(), tr: trFx(10), jessica: jessicaFx(2), github: ghFx([], 0) }); return b.sources.tr === trFx(10).latest && b.sources.jessica === jessicaFx(2).lastmod && b.sources.github === NOW.toISOString(); })());

/* ====== ذاكرة القفلة (rememberResolved) ====== */
var it56 = { key: "pr-merged", title: "الشغل التقني بيتسلّم: 56 برّه اتدمجت الأسبوع ده" };
var it57 = { key: "pr-merged", title: "الشغل التقني بيتسلّم: 57 برّه اتدمجت الأسبوع ده" };
var prevLog = { items: [], resolvedLog: [{ sig: D.sigOf(it56), resolvedAt: isoDaysAgo(2) }] };
var mem1 = D.rememberResolved(prevLog, { "new": [it56], escalated: [], resolved: [] }, NOW);
check("بند اتقفل من يومين ميرجعش «جديد» بنفس الرقم", mem1.changes["new"].length === 0);
var mem2 = D.rememberResolved(prevLog, { "new": [it57], escalated: [], resolved: [] }, NOW);
check("نفس البند برقم مختلف يتعلن من جديد", mem2.changes["new"].length === 1);
var prevOld = { items: [], resolvedLog: [{ sig: D.sigOf(it56), resolvedAt: isoDaysAgo(8) }] };
var mem3 = D.rememberResolved(prevOld, { "new": [it56], escalated: [], resolved: [] }, NOW);
check("قفلة أقدم من ٧ أيام بتتنسي → يتعلن تاني", mem3.changes["new"].length === 1);
var mem4 = D.rememberResolved({ items: [it56] }, { "new": [], escalated: [], resolved: [it56] }, NOW);
check("البند اللي اتقفل دلوقتي بيتسجّل في resolvedLog", mem4.resolvedLog.some(function (e) { return e.sig === D.sigOf(it56) && e.resolvedAt === NOW.toISOString(); }));
var mem5 = D.rememberResolved(prevLog, { "new": [], escalated: [], resolved: [] }, NOW);
check("resolvedLog بتتورّث بين الدفعات", mem5.resolvedLog.length === 1 && mem5.resolvedLog[0].sig === D.sigOf(it56));

/* ---- جيتهاب: قراءة فاشلة (محدودية معدّل الطلبات) مش لازم تبقى «صفر برّه» وتخفّي كارت «الشغل التقني بيتسلّم» ---- */
function pr(merged) { return { title: "x", created_at: isoDaysAgo(1), merged_at: merged }; }
function sevenDay(n) { var a = []; for (var i = 0; i < n; i++) { a.push(pr(isoDaysAgo(1 + i * 0.1))); } return a; }
var rateLimited = { message: "API rate limit exceeded" };
var gOk = D.githubSummary([{ repo: "work-screen", open: [{ title: "old", created_at: isoDaysAgo(3) }, { title: "new", created_at: isoDaysAgo(1) }], closed: sevenDay(3).concat([pr(isoDaysAgo(9)), { title: "closed unmerged", created_at: isoDaysAgo(2), merged_at: null }]) }, { repo: "jessica", open: [], closed: sevenDay(2) }], NOW);
check("قراءة سليمة: بيعدّ اللي اتدمج في ٧ أيام بس (5)، وبيتجاهل القديم وغير المدموج", gOk.failed === false && gOk.merged7d === 5);
check("قراءة سليمة: المفتوحة من يومين+ بس (واحدة)", gOk.openOld.length === 1 && gOk.openOld[0].title === "old" && gOk.openOld[0].repo === "work-screen");
check("رد محدودية المعدّل على المقفولة = فشل مش صفر", D.githubSummary([{ repo: "a", open: [], closed: rateLimited }], NOW).failed === true);
check("رد null على المفتوحة = فشل", D.githubSummary([{ repo: "a", open: null, closed: [] }], NOW).failed === true);
check("مستودع واحد فشل والتاني سليم = الكل فشل (مفيش عدّ ناقص)", D.githubSummary([{ repo: "a", open: [], closed: sevenDay(4) }, { repo: "b", open: [], closed: rateLimited }], NOW).failed === true);
check("قراءة ناجحة فاضية = صفر حقيقي مش فشل", (function () { var g = D.githubSummary([{ repo: "a", open: [], closed: [] }], NOW); return g.failed === false && g.merged7d === 0; })());
var ghGood = { openOld: [], merged7d: 60, fetchedAt: isoHoursAgo(1), failed: false };
var ghFail = { openOld: [], merged7d: 0, fetchedAt: NOW.toISOString(), failed: true };
check("stabilize: القراءة السليمة بتعدّي زي ما هي", D.stabilizeGithub(ghGood, null, NOW).merged7d === 60 && D.stabilizeGithub(ghGood, null, NOW).failed === undefined);
check("stabilize: الصفر الحقيقي مبيتعوّضش بالقديم", D.stabilizeGithub({ openOld: [], merged7d: 0, fetchedAt: isoHoursAgo(1), failed: false }, { github: { openOld: [], merged7d: 60, fetchedAt: isoHoursAgo(3) } }, NOW).merged7d === 0);
var prevGh = { github: { openOld: [{ repo: "work-screen", title: "T", created: isoDaysAgo(3) }], merged7d: 60, fetchedAt: isoHoursAgo(5) } };
var carried = D.stabilizeGithub(ghFail, prevGh, NOW);
check("stabilize: القراءة فشلت = آخر قراءة سليمة (60) بتاريخها الأصلي مش بتاريخ دلوقتي", carried && carried.merged7d === 60 && carried.fetchedAt === prevGh.github.fetchedAt && carried.openOld.length === 1);
check("stabilize: آخر قراءة سليمة أقدم من ٤٨ ساعة = null", D.stabilizeGithub(ghFail, { github: { openOld: [], merged7d: 60, fetchedAt: isoHoursAgo(49) } }, NOW) === null);
check("stabilize: فشل ومفيش قراءة قبلها = null", D.stabilizeGithub(ghFail, null, NOW) === null && D.stabilizeGithub(null, {}, NOW) === null);
check("stabilize: قراءة قبلها مش مفهومة (merged7d مش رقم) = null", D.stabilizeGithub(ghFail, { github: { openOld: [], merged7d: "60", fetchedAt: isoHoursAgo(1) } }, NOW) === null);
var seq = [ghGood, ghFail, ghFail].map(function (g, i) { return D.stabilizeGithub(g, i === 0 ? null : { github: D.stabilizeGithub(i === 1 ? ghGood : ghGood, null, NOW) }, NOW); });
check("قراءة سليمة ثم فشلين ورا بعض: كارت pr-merged موجود في الدفعات التلاتة بنفس العدد", seq.every(function (g) { return g && has(batch({ screen: screenFx(), stats: statsFx(), github: g }), "pr-merged"); }) && seq.every(function (g) { return g.merged7d === 60; }));
check("فشل ومفيش قراءة قديمة: مفيش كارت بيتسلّم ويظهر «بيانات جيتهاب مش واصلة» (صدق مش صفر)", (function () { var b = batch({ screen: screenFx(), stats: statsFx(), github: D.stabilizeGithub(ghFail, null, NOW), expect: { github: true } }); return !has(b, "pr-merged") && has(b, "src-github-missing"); })());

/* ---- فيسبوك جيسيكا: اللقطة الناقصة أو القديمة = مجهولة مش صفر ---- */
function fbFx(over) {
  var base = { takenAt: isoHoursAgo(1), fans: 2, followers: 2,
    totals: { posts: 2, impressions_unique: null, clicks: 0, reactions: 0, reactions_like: 0, comments: 0, shares: 0 },
    insights: { page_views_total: 0 } };
  if (over) for (var k in over) base[k] = over[k];
  return base;
}
var fbFresh = batch({ screen: screenFx(), stats: statsFx(), jessicaFb: fbFx(), expect: { jessicaFb: true } });
check("لقطة فيسبوك طازة: مفيش إنذار ومصادرها متسجلة", !has(fbFresh, "src-jessicafb-stale") && fbFresh.sources.jessicaFb === fbFx().takenAt);
var fbStale = batch({ screen: screenFx(), stats: statsFx(), jessicaFb: fbFx({ takenAt: isoHoursAgo(3) }), expect: { jessicaFb: true } });
check("لقطة عدّت ساعتين: إنذار «مش واصلة» بيطلع", has(fbStale, "src-jessicafb-stale"));
var fbMissing = batch({ screen: screenFx(), stats: statsFx(), jessicaFb: null, expect: { jessicaFb: true } });
check("لقطة ناقصة وهي متوقّعة: إنذار «مش واصلة» بيطلع", has(fbMissing, "src-jessicafb-stale") && fbMissing.sources.jessicaFb === null);
var fbNotExpected = batch({ screen: screenFx(), stats: statsFx(), jessicaFb: null, expect: {} });
check("قبل أول دفع (مش متوقّعة): مفيش إنذار", !has(fbNotExpected, "src-jessicafb-stale"));
var fbBadDate = batch({ screen: screenFx(), stats: statsFx(), jessicaFb: fbFx({ takenAt: "مش تاريخ" }), expect: { jessicaFb: true } });
check("تاريخ مش مفهوم = مجهول مش صفر", has(fbBadDate, "src-jessicafb-stale"));

console.log("----");
if (fails) { console.log(fails + " of " + n + " FAILED"); process.exit(1); }
console.log(n + " checks PASS");
