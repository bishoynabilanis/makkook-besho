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
var silent = statsFx();
silent.platforms[1].items = [ytItem("بوست قديم جدًا", 20, 0)];
var bSilent = batch({ screen: screenFx(), stats: silent });
check("فيسبوك ساكتة ٢٠ يوم → محتاج عين", has(bSilent, "silent-facebook") && grp(bSilent, "silent-facebook") === "watch");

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
  manyVids.platforms[0].items.push({ title: "v" + mv, url: null, date: dt.toISOString(), kind: "فيديو", metrics: [{ label: "مشاهدات", value: mv < 6 ? 900 : 100 }] });
}
var bTime = batch({ screen: screenFx(), stats: manyVids });
check("١٢ فيديو (٦ صبح × ٦ بليل) → أحسن وقت الصبح", (function () { for (var i = 0; i < bTime.items.length; i++) if (bTime.items[i].key === "best-time") return bTime.items[i].title.indexOf("الصبح") !== -1; return false; })());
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

/* ====== صياغة المدة ====== */
check("agoDays: يوم/يومين/أيام", D.agoDays(1) === "من يوم" && D.agoDays(2) === "من يومين" && D.agoDays(5) === "من 5 أيام" && D.agoDays(12) === "من 12 يوم");

console.log("----");
if (fails) { console.log(fails + " of " + n + " FAILED"); process.exit(1); }
console.log(n + " checks PASS");
