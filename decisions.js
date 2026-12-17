/* مكوك بيشو — مخ القرارات (النسخة ١٩)
   قواعد ثابتة وواضحة: نفس المدخلات بتطلع نفس القرارات كل مرة. مفيش ذكاء توليدي ولا تخمين.
   كل قرار بيطلع معاه «ليه» فيها نفس الأرقام اللي قرأها، عشان القرار يتثبت منه.
   بيشتغل في المتصفح (window.MakkookDecisions) وفي node (module.exports) — نفس الملف للاتنين. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  if (root) { root.MakkookDecisions = api; }
})(typeof self !== "undefined" ? self : (typeof globalThis !== "undefined" ? globalThis : this), function () {
  "use strict";

  var HOUR = 3600000, DAY = 24 * HOUR;

  /* ---------- أدوات صغيرة ---------- */
  function toTime(iso) { var t = Date.parse(iso || ""); return isNaN(t) ? null : t; }
  function daysOld(t, now) { return Math.floor((now - t) / DAY); }
  function hoursOld(t, now) { return Math.floor((now - t) / HOUR); }
  /* مسار الشورتس/الرفع: سجل نشر تريند رادار هو المرجع، مش وضعية الشاشة بس —
     نشر خلال آخر ٢٤ ساعة يعني المسار شغّال والقعدة بعد النشر طبيعية (مفيش حاجة مستنية). */
  function isShortsLane(title) { return /شورت|short|رفع|upload|تريند|trend/.test(String(title || "").toLowerCase()); }
  function trFresh(f, now) { var t = f.tr && f.tr.latest ? toTime(f.tr.latest) : null; return t !== null && now - t <= 2 * DAY; }

  /* صياغة «من كام يوم» بالعربي */
  function agoDays(d) {
    if (d <= 0) return "النهارده";
    if (d === 1) return "من يوم";
    if (d === 2) return "من يومين";
    if (d <= 10) return "من " + d + " أيام";
    return "من " + d + " يوم";
  }
  function agoHours(h) {
    if (h >= 24) return agoDays(Math.floor(h / 24));
    if (h <= 0) return "من أقل من ساعة";
    if (h === 1) return "من ساعة";
    if (h === 2) return "من ساعتين";
    if (h <= 10) return "من " + h + " ساعات";
    return "من " + h + " ساعة";
  }

  function platform(stats, id) {
    if (!stats || !stats.platforms) return null;
    for (var i = 0; i < stats.platforms.length; i++) if (stats.platforms[i].id === id) return stats.platforms[i];
    return null;
  }
  function metric(p, key) {
    if (!p || !p.metrics) return null;
    for (var i = 0; i < p.metrics.length; i++) {
      var m = p.metrics[i];
      if (m.key === key && m.state === "ok" && typeof m.value === "number") return m.value;
    }
    return null;
  }
  /* أحدث عنصر له تاريخ صحيح — عنصر من غير تاريخ «مجهول» ومابيتفسّرش كحالة وحشة */
  function newestDatedItem(p) {
    if (!p || !p.items) return null;
    var best = null, bestT = -1;
    for (var i = 0; i < p.items.length; i++) {
      var t = toTime(p.items[i].date);
      if (t !== null && t > bestT) { bestT = t; best = p.items[i]; }
    }
    return best;
  }
  function facebookRows(stats) {
    return stats && Array.isArray(stats.platforms) ? stats.platforms.filter(function (p) { return p && p.id === "facebook"; }) : [];
  }
  function facebookItemDate(item) {
    if (!item || typeof item !== "object" || Array.isArray(item) || typeof item.date !== "string" || typeof item.title !== "string" || !item.title.trim()) return null;
    if (item.metrics != null && (!Array.isArray(item.metrics) || item.metrics.some(function (m) { return !m || typeof m !== "object" || Array.isArray(m); }))) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-](\d{2}):(\d{2}))$/.exec(item.date);
    if (!m || m[0] !== item.date) return null;
    var y = +m[1], month = +m[2], day = +m[3];
    var leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    var last = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month < 1 || month > 12 || day < 1 || day > last[month - 1] || +m[4] > 23 || +m[5] > 59 || +m[6] > 59 || (m[8] && (+m[8] > 23 || +m[9] > 59))) return null;
    return toTime(item.date);
  }
  /* Only one complete, valid set of Facebook items can certify silence or a new post. */
  function verifiedFacebookItem(stats, now) {
    var rows = facebookRows(stats);
    if (!Number.isFinite(now) || rows.length !== 1 || rows[0].items_coverage !== "complete" || !Array.isArray(rows[0].items)) return null;
    var items = rows[0].items, newest = null, latest = 0;
    for (var i = 0; i < items.length; i++) {
      var t = facebookItemDate(items[i]);
      if (t === null || t <= 0 || t > now) return null;
      if (t > latest) { newest = items[i]; latest = t; }
    }
    return newest;
  }
  /* A malformed Facebook row must not make shared rules throw away other platforms. */
  function statsForAnalysis(stats) {
    if (!stats || !Array.isArray(stats.platforms)) return stats;
    var duplicate = facebookRows(stats).length > 1;
    return Object.assign({}, stats, { platforms: stats.platforms.filter(function (p) { return p && typeof p === "object" && !Array.isArray(p); }).map(function (p) {
      if (p.id !== "facebook" || (!duplicate && Array.isArray(p.items) && !p.items.some(function (it) { return facebookItemDate(it) === null; }))) return p;
      return Object.assign({}, p, { items: [], items_coverage: null });
    }) });
  }
  function itemViews(item) {
    if (!item || !item.metrics) return null;
    for (var i = 0; i < item.metrics.length; i++) {
      if (item.metrics[i].label === "مشاهدات" && typeof item.metrics[i].value === "number") return item.metrics[i].value;
    }
    return null;
  }
  function median(nums) {
    if (!nums.length) return null;
    var s = nums.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function mk(key, group, priority, title, why, action, source) {
    return { key: key, group: group, priority: priority, title: title, why: why, action: action, source: source };
  }

  /* أقرب قراءة مشاهدات مسجّلة لعمر معيّن من عمر الفيديو (بالساعات)، بحد أقصى ±tolH ساعة — وإلا null.
     اللقطات بتتسجّل كل ساعة في history/videos-*.jsonl (u=رابط الفيديو، d=تاريخ النشر، v=المشاهدات). */
  function viewsAtAge(vhist, url, pubMs, ageH, tolH) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < vhist.length; i++) {
      var snap = vhist[i];
      if (!snap || !Array.isArray(snap.vids)) continue;
      var st = toTime(snap.t);
      if (st === null) continue;
      for (var j = 0; j < snap.vids.length; j++) {
        var e = snap.vids[j];
        if (!e || e.u !== url || typeof e.v !== "number") continue;
        var d = Math.abs((st - pubMs) / HOUR - ageH);
        if (d < bestD) { bestD = d; best = e.v; }
      }
    }
    return bestD <= tolH ? best : null;
  }

  /* ---------- عمق شغل الفريق: تجميع لقطات التاريخ لكل عضو ----------
     بيطلع لكل عضو: نسبة اللقطات اللي ظهر فيها شغّال، أطول سلسلة وقوف،
     سلسلة الوقوف الحالية (آخر اللقطات)، ومرات الإنهاء (شغّال ← خلّص). */
  function workerStats(work, now) {
    if (!work || work.length < 2) return null;
    var snaps = work.slice().sort(function (a, b) { return (toTime(a.t) || 0) - (toTime(b.t) || 0); });
    var per = {}, order = [];
    for (var i = 0; i < snaps.length; i++) {
      var st = snaps[i].staff || [];
      for (var j = 0; j < st.length; j++) {
        var s = st[j];
        if (!s || !s.id) continue;
        var w = per[s.id];
        if (!w) { w = per[s.id] = { id: s.id, name: s.name || s.id, g: s.g, snaps: 0, running: 0, completions: 0, blockedNow: 0, lastState: null, completions24: 0 }; order.push(s.id); }
        w.snaps++;
        if (s.name) w.name = s.name;
        if (s.g) w.g = s.g;
        if (s.state === "running") { w.running++; w.blockedNow = 0; }
        else if (s.state === "blocked") { w.blockedNow++; }
        else { w.blockedNow = 0; }
        if (s.state === "done" && w.lastState === "running") {
          w.completions++;
          var st2 = toTime(snaps[i].t);
          if (st2 !== null && now - st2 <= DAY) w.completions24++;
        }
        w.lastState = s.state;
      }
    }
    var last = snaps[snaps.length - 1].staff || [];
    var onTeam = {};
    for (var k = 0; k < last.length; k++) if (last[k] && last[k].id) onTeam[last[k].id] = true;
    var first = toTime(snaps[0].t), lastT = toTime(snaps[snaps.length - 1].t);
    var spanH = (first !== null && lastT !== null) ? Math.max(1, Math.round((lastT - first) / HOUR)) : 0;
    var out = [];
    for (var m = 0; m < order.length; m++) {
      var w2 = per[order[m]];
      w2.runShare = w2.snaps ? w2.running / w2.snaps : 0;
      w2.onTeam = !!onTeam[w2.id];
      out.push(w2);
    }
    out.sort(function (a, b) { return b.runShare - a.runShare; });
    return { workers: out, snapshots: snaps.length, spanHours: spanH };
  }

  /* ---------- القواعد ---------- */
  var RULES = [
    /* ١) يوتيوب المهندس اتأخر عن النشر */
    function rYtOverdue(f, now) {
      var p = platform(f.stats, "youtube");
      var it = newestDatedItem(p);
      if (!it) return null;
      var d = daysOld(toTime(it.date), now);
      if (d < 4) return null;
      var subs = metric(p, "subs_gained_7d");
      var why = "آخر فيديو «" + it.title + "» نزل " + agoDays(d) + ".";
      if (subs !== null && subs > 0) why += " والقناة بتكسب مشتركين: +" + subs + " آخر ٧ أيام — الناس مستنية.";
      return mk("yt-overdue", "decide", 50 + Math.min(d, 20),
        "قناة المهندس على يوتيوب محتاجة فيديو جديد",
        why, "جهّز موضوع الحلقة الجاية وابدأ تصوير النهارده.", "أرقام القنوات");
    },
    /* ٢) حد من الفريق واقف (blocked) */
    function rStaffBlocked(f, now) {
      if (!f.screen || !f.screen.staff) return null;
      var out = [];
      for (var i = 0; i < f.screen.staff.length && out.length < 3; i++) {
        var s = f.screen.staff[i];
        if (s.state !== "blocked") continue;
        if (isShortsLane(s.title) && trFresh(f, now)) continue; /* مسار شغّال — مش وقوف */
        var t = toTime(s.time);
        var fem = s.g === "f";
        var since = t ? agoHours(hoursOld(t, now)) : "من فترة";
        out.push(mk("staff-blocked-" + s.id, "decide", 60,
          s.name + " (" + s.title + ") " + (fem ? "واقفة" : "واقف"),
          (fem ? "حالتها" : "حالته") + " «واقفة» على شاشة المكتب " + since + ".",
          "شوف " + (fem ? "محتاجة" : "محتاج") + " إيه عشان " + (fem ? "ترجع" : "يرجع") + " يشتغل.", "شاشة المكتب"));
      }
      return out.length ? out : null;
    },
    /* ٣) تريند رادار لسه قناة صغيرة محتاجة دفعة */
    function rTrPush(f) {
      var p = platform(f.stats, "trendradar_youtube");
      if (!p) return null;
      var subs = metric(p, "subscribers");
      var views15 = metric(p, "views_last_15_videos");
      if (subs === null && views15 === null) return null;
      if ((subs !== null && subs >= 25) || (views15 !== null && views15 >= 2000)) return null;
      return mk("tr-push", "watch", 30,
        "تريند رادار محتاجة دفعة نشر",
        "القناة عندها " + (subs !== null ? subs : "؟") + " مشترك و" + (views15 !== null ? views15 : "؟") + " مشاهدة لآخر ١٥ فيديو — لسه في البداية.",
        "ثبّت نشر حلقة كل يومين على الأقل عشان الخوارزمية تلقطها.", "أرقام القنوات");
    },
    /* ٤) يوتيوب بيكسب مشتركين */
    function rYtMomentum(f) {
      var p = platform(f.stats, "youtube");
      var subs = metric(p, "subs_gained_7d");
      if (subs === null || subs < 1) return null;
      var v48 = metric(p, "views_48h");
      var why = "+" + subs + " مشترك جديد آخر ٧ أيام";
      if (v48 !== null) why += "، و" + v48 + " مشاهدة آخر ٤٨ ساعة";
      return mk("yt-momentum", "working", 10 + Math.min(subs, 30),
        "يوتيوب المهندس بيكسب مشتركين",
        why + ".", "كمّل على نفس نوع الحلقات اللي بيجيب مشتركين.", "أرقام القنوات");
    },
    /* ٥) آخر فيديو شغال أحسن من اللي قبله */
    function rRecentStrong(f, now) {
      var p = platform(f.stats, "youtube");
      if (!p || !p.items) return null;
      var it = newestDatedItem(p);
      if (!it) return null;
      var d = daysOld(toTime(it.date), now);
      if (d > 3) return null;
      var v = itemViews(it);
      if (v === null) return null;
      var rest = [];
      for (var i = 0; i < p.items.length && rest.length < 5; i++) {
        if (p.items[i] === it) continue;
        var iv = itemViews(p.items[i]);
        if (iv !== null) rest.push(iv);
      }
      var med = median(rest);
      if (med === null || v <= med) return null;
      return mk("recent-video-strong", "working", 12,
        "آخر فيديو «" + it.title + "» شغال كويس",
        v + " مشاهدة — أعلى من وسيط اللي قبله (" + med + ").",
        "رد على التعليقات وثبّت أحسن واحد عشان يكمّل انتشار.", "أرقام القنوات");
    },
    /* ٦) النشر شغال على أكتر من منصة */
    function rMultiPlatform(f, now) {
      if (!f.stats || !f.stats.platforms) return null;
      var active = [];
      for (var i = 0; i < f.stats.platforms.length; i++) {
        var it = newestDatedItem(f.stats.platforms[i]);
        if (it && daysOld(toTime(it.date), now) <= 7) active.push(f.stats.platforms[i].name);
      }
      if (active.length < 3) return null;
      return mk("multi-platform", "working", 8,
        "النشر شغال على " + active.length + " منصات",
        "فيه محتوى جديد الأسبوع ده على: " + active.join("، ") + ".",
        "حافظ على الإيقاع ده.", "أرقام القنوات");
    },
    /* ٧) منصة ساكتة من فترة (بس اللي ليها عناصر مؤرخة — المجهول مابيتفسّرش غلط) */
    function rPlatformSilent(f, now) {
      if (!f.stats || !f.stats.platforms) return null;
      var out = [], fb = verifiedFacebookItem(f.stats, now);
      for (var i = 0; i < f.stats.platforms.length; i++) {
        var p = f.stats.platforms[i];
        var it = p.id === "facebook" ? fb : newestDatedItem(p);
        if (!it) continue;
        var d = daysOld(toTime(it.date), now);
        if (d < 14) continue;
        out.push(mk("silent-" + p.id, "watch", 15 + Math.min(d, 20),
          p.name + " ساكتة " + agoDays(d),
          "آخر محتوى عليها «" + it.title + "» " + agoDays(d) + ".",
          "قرر: ترجع تنشر عليها ولا تسيبها وتركّز على اللي بيشتغل.", "أرقام القنوات"));
        if (out.length >= 3) break;
      }
      return out.length ? out : null;
    },
    /* ٨) شاشة المكتب بياناتها قديمة */
    function rFeedStale(f, now) {
      if (!f.screen) return null;
      var t = toTime(f.screen.updated);
      if (t === null) return null;
      var h = hoursOld(t, now);
      if (h < 6) return null;
      return mk("screen-stale", "watch", 20,
        "شاشة المكتب مش بتحدّث",
        "آخر تحديث للشاشة " + agoHours(h) + " — قرارات الفريق مبنية على بيانات قديمة.",
        "شوف ليه التحديث واقف.", "شاشة المكتب");
    },
    /* ٩) مقارنة المنصات: أنهي منصة أقوى الأسبوع ده (بالمنشورات المؤرخة ومشاهداتها) */
    function rPlatformCompare(f, now) {
      if (!f.stats || !f.stats.platforms) return null;
      var rows = [];
      for (var i = 0; i < f.stats.platforms.length; i++) {
        var p = f.stats.platforms[i];
        var views = 0, posts = 0;
        for (var j = 0; j < (p.items || []).length; j++) {
          var t = toTime(p.items[j].date);
          if (t === null || daysOld(t, now) > 7) continue;
          var v = itemViews(p.items[j]);
          if (v === null) continue;
          views += v; posts++;
        }
        if (posts > 0) rows.push({ name: p.name, views: views, posts: posts });
      }
      if (rows.length < 2) return null;
      rows.sort(function (a, b) { return b.views - a.views; });
      var top = rows[0], rest = rows.slice(1).map(function (r) { return r.name + " (" + r.views + ")"; }).join("، ");
      return mk("platform-compare", "working", 14,
        "أقوى منصة الأسبوع ده: " + top.name,
        top.views + " مشاهدة على " + top.posts + " منشور آخر ٧ أيام. بعدها: " + rest + ".",
        "اللي بيشتغل على " + top.name + " اديّه الأولوية في النشر.", "أرقام القنوات");
    },
    /* ١٠) أحسن وقت للنشر — بمشاهدات أول ٢٤ ساعة لكل فيديو، مش إجمالي المشاهدات.
       الإجمالي بيكبَر مع عمر الفيديو، فالمقارنة بين أوقات النشر تبقى مظلّلة.
       بناخد لكل فيديو أقرب قراءة لعمر ٢٤ ساعة (بحد أقصى ±٤ ساعات). مفيش لقطات كفاية → القاعدة ساكتة. */
    function rBestTime(f, now) {
      var p = platform(f.stats, "youtube");
      if (!p || !p.items) return null;
      var vhist = f.history && f.history.videos;
      if (!vhist || !vhist.length) return null;
      var BUCKETS = [["الصبح (٦-١٢)", 6, 12], ["الضهر (١٢-٦)", 12, 18], ["بالليل (٦-١٢)", 18, 24], ["آخر الليل", 0, 6]];
      var views = [[], [], [], []];
      var fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dubai", hour: "numeric", hour12: false });
      for (var i = 0; i < p.items.length; i++) {
        var t = toTime(p.items[i].date);
        if (t === null || !p.items[i].url) continue;
        var v = viewsAtAge(vhist, p.items[i].url, t, 24, 4);
        if (v === null) continue;
        var h = Number(fmt.format(new Date(t))) % 24;
        for (var b = 0; b < BUCKETS.length; b++) {
          if (h >= BUCKETS[b][1] && h < BUCKETS[b][2]) { views[b].push(v); break; }
        }
      }
      var total = views[0].length + views[1].length + views[2].length + views[3].length;
      if (total < 8) return null;
      var meds = views.map(function (arr, i) { return { name: BUCKETS[i][0], med: median(arr), n: arr.length }; })
        .filter(function (r) { return r.med !== null && r.n >= 2; });
      if (meds.length < 2) return null;
      meds.sort(function (a, b) { return b.med - a.med; });
      var best = meds[0], worst = meds[meds.length - 1];
      if (best.med < worst.med * 1.5) return null;
      return mk("best-time", "decide", 25,
        "النشر " + best.name + " بيجيب مشاهدات أعلى",
        "وسيط مشاهدات أول ٢٤ ساعة " + best.med + " لما الفيديو ينزل " + best.name + " مقابل " + worst.med + " " + worst.name + " (من " + total + " فيديو).",
        "خلي نشر الحلقات الجاية " + best.name + ".", "أرقام القنوات");
    },
    /* ١١) عمق شغل الفريق من تاريخ اللقطات (بيشتغل أول ما يجمع ٣ أيام) */
    function rWorkerDepth(f, now) {
      if (!f.history || !f.history.work || f.history.work.length < 48) return null;
      var earliest = null;
      for (var e = 0; e < f.history.work.length; e++) {
        var et = toTime(f.history.work[e].t);
        if (et !== null && (earliest === null || et < earliest)) earliest = et;
      }
      if (earliest === null) return null;
      var span = now - earliest;
      if (span < 3 * DAY) return null;
      var run = {}, tot = {}, names = {}, gens = {};
      for (var i = 0; i < f.history.work.length; i++) {
        var snap = f.history.work[i];
        for (var j = 0; j < (snap.staff || []).length; j++) {
          var s = snap.staff[j];
          tot[s.id] = (tot[s.id] || 0) + 1;
          names[s.id] = s.name || s.id;
          gens[s.id] = s.g;
          if (s.state === "running") run[s.id] = (run[s.id] || 0) + 1;
        }
      }
      var shares = [];
      for (var id in tot) {
        if (tot[id] < 24) continue;
        shares.push({ id: id, name: names[id], share: (run[id] || 0) / tot[id] });
      }
      if (shares.length < 3) return null;
      shares.sort(function (a, b) { return b.share - a.share; });
      var busiest = shares[0], quietest = shares[shares.length - 1];
      if (busiest.share <= quietest.share) return null;
      var days = Math.round(span / DAY);
      return mk("worker-depth", "watch", 18,
        "شغل الفريق على " + days + " أيام: " + busiest.name + " الأنشط و" + quietest.name + " الأهدى",
        busiest.name + " " + (gens[busiest.id] === "f" ? "ظهرت شغّالة" : "ظهر شغّال") + " في " + Math.round(busiest.share * 100) + "% من اللقطات، و" + quietest.name + " في " + Math.round(quietest.share * 100) + "% بس.",
        "لو " + quietest.name + " " + (gens[quietest.id] === "f" ? "شغلها" : "شغله") + " متراكم، وزّع " + (gens[quietest.id] === "f" ? "منها" : "منه") + " على غيرها.", "شاشة المكتب");
    },
    /* ١٢) عضو واقف من ساعات متواصلة (سلسلة وقوف في آخر اللقطات) */
    function rWorkerStuck(f, now) {
      var ws = workerStats(f.history && f.history.work, now);
      if (!ws) return null;
      /* مسار الشورتس/الرفع: سجل النشر بتاع تريند رادار هو المرجع، مش وضعية الشاشة بس —
         لو القناة نشرت خلال آخر ٤٨ ساعة يبقى المسار شغّال (النشر اليومي بيسيب فجوات لحد يوم وشوية — ٢٤ ساعة كانت بتطلّع إنذار كاذب كل يوم) والقعدة بعد النشر طبيعية (مفيش حاجة مستنية)، فمنسجّلش وقوف. */
      var laneById = {};
      if (f.screen && Array.isArray(f.screen.staff)) {
        for (var li = 0; li < f.screen.staff.length; li++) {
          var ls = f.screen.staff[li];
          if (ls && ls.id) laneById[ls.id] = String(ls.title || "").toLowerCase();
        }
      }
      function quietShortsLane(id) { return isShortsLane(laneById[id]) && trFresh(f, now); }
      var out = [];
      for (var i = 0; i < ws.workers.length && out.length < 2; i++) {
        var w = ws.workers[i];
        if (!w.onTeam || w.blockedNow < 3) continue;
        if (quietShortsLane(w.id)) continue;
        var fem = w.g === "f";
        out.push(mk("worker-stuck-" + w.id, "decide", 55,
          w.name + " " + (fem ? "واقفة" : "واقف") + " من حوالي " + w.blockedNow + " " + (w.blockedNow <= 10 ? "ساعات" : "ساعة") + " متواصلة",
          (fem ? "ظهرت" : "ظهر") + " «واقف" + (fem ? "ة" : "") + "» في آخر " + w.blockedNow + " لقطة ورا بعض على شاشة المكتب.",
          "ده مش تأخير عادي — شوف " + (fem ? "محتاجة" : "محتاج") + " إيه دلوقتي.", "شاشة المكتب"));
      }
      return out.length ? out : null;
    },
    /* ١٣) عضو شغله خفيف على مدار الأيام اللي اتجمعت */
    function rWorkerIdle(f, now) {
      var ws = workerStats(f.history && f.history.work, now);
      if (!ws || ws.spanHours < 72 || ws.snapshots < 24) return null;
      var out = [];
      for (var i = 0; i < ws.workers.length && out.length < 2; i++) {
        var w = ws.workers[i];
        if (!w.onTeam || w.snaps < 24 || w.runShare >= 0.10) continue;
        var fem = w.g === "f";
        out.push(mk("worker-idle-" + w.id, "watch", 16,
          "شغل " + w.name + " خفيف الفترة دي",
          w.name + " " + (fem ? "ظهرت شغّالة" : "ظهر شغّال") + " في " + Math.round(w.runShare * 100) + "% بس من " + w.snaps + " لقطة على " + Math.round(ws.spanHours / 24) + " أيام.",
          "لو " + (fem ? "شغلها" : "شغله") + " متراكم، اديّه " + (fem ? "لغيرها" : "لغيره") + " أو اطمن على " + (fem ? "مهامها" : "مهامه") + ".", "شاشة المكتب"));
      }
      return out.length ? out : null;
    },
    /* ١٤) واحد شايل الحمل الأكبر من الفريق */
    function rWorkerLoad(f, now) {
      var ws = workerStats(f.history && f.history.work, now);
      if (!ws || ws.spanHours < 72) return null;
      var team = [];
      for (var i = 0; i < ws.workers.length; i++) if (ws.workers[i].onTeam && ws.workers[i].snaps >= 24) team.push(ws.workers[i].runShare);
      if (team.length < 3) return null;
      var med = median(team);
      var top = ws.workers[0];
      if (med === null || med <= 0 || !top.onTeam || top.runShare < med * 1.6) return null;
      var fem = top.g === "f";
      return mk("worker-load", "watch", 17,
        top.name + " " + (fem ? "شايلة" : "شايل") + " الحمل الأكبر",
        top.name + " شغّال" + (fem ? "ة" : "") + " في " + Math.round(top.runShare * 100) + "% من اللقطات — وسيط الفريق " + Math.round(med * 100) + "%.",
        "وزّع جزء من شغل " + (fem ? "منها" : "منه") + " عشان الشغل مايقعش لو " + (fem ? "اتأخرت" : "اتأخر") + ".", "شاشة المكتب");
    },
    /* ١٥) الفريق بيخلّص مهام (انتقالات شغّال ← خلّص آخر ٢٤ ساعة) */
    function rThroughput(f, now) {
      var ws = workerStats(f.history && f.history.work, now);
      if (!ws) return null;
      var total = 0, best = null;
      for (var i = 0; i < ws.workers.length; i++) {
        var w = ws.workers[i];
        total += w.completions24;
        if (w.completions24 > 0 && (!best || w.completions24 > best.completions24)) best = w;
      }
      if (total < 3) return null;
      var why = total + " مهام اتنقلت من «شغّال» لـ«خلّص» آخر ٢٤ ساعة";
      if (best) why += " — أكتر واحد " + best.name + " (" + best.completions24 + ")";
      return mk("team-throughput", "working", 11,
        "الفريق خلّص " + total + " مهام آخر ٢٤ ساعة",
        why + ".", "الإيقاع كويس — كمّلوا.", "شاشة المكتب");
    },
    /* ١٦) تريند رادار: آخر فيديو متأخر عن الإيقاع اليومي */
    function rTrCadence(f, now) {
      if (!f.tr || !f.tr.latest) return null;
      var t = toTime(f.tr.latest);
      if (t === null) return null;
      var h = hoursOld(t, now);
      if (h < 36) return null;
      return mk("tr-cadence", "decide", 40,
        "تريند رادار متأخر عن إيقاع النشر",
        "آخر فيديو «" + (f.tr.latestTitle || "بدون عنوان") + "» نزل " + agoHours(h) + " (من videos.json).",
        "النشر شبه اليومي هو اللي بيبني القناة — انشر حلقة النهارده.", "تريند رادار");
    },
    /* ١٧) موقع جيسيكا: خريطة الموقع وتاريخ آخر تحديث */
    function rJessicaFresh(f, now) {
      if (!f.jessica) return null;
      var t = toTime(f.jessica.lastmod);
      if (t === null) return null;
      var d = daysOld(t, now);
      if (d < 7) return null;
      return mk("jessica-stale", "watch", 14,
        "موقع جيسيكا مفيهوش تحديث " + agoDays(d),
        "آخر تعديل في خريطة الموقع " + agoDays(d) + "، والموقع فيه " + (f.jessica.pages || 0) + " صفحة.",
        "لو فيه محتوى جديد جاهز، انشره عشان الموقع يفضل حي.", "موقع جيسيكا");
    },
    /* ١٨) برّهات مفتوحة مستنية من زمان */
    function rPrWaiting(f, now) {
      if (!f.github || !Array.isArray(f.github.openOld) || !f.github.openOld.length) return null;
      var names = f.github.openOld.slice(0, 3).map(function (p) { return "«" + p.title + "» في " + p.repo; });
      return mk("pr-waiting", "decide", 45,
        f.github.openOld.length + " برّه مفتوحة مستنية من يومين أو أكتر",
        "أقدمهم: " + names.join("، ") + ".",
        "راجعهم وادمج أو اقفل — الشغل المعلّق بيتراكم.", "جيتهاب");
    },
    /* ١٩) برّهات اتدمجت الأسبوع ده */
    function rPrMerged(f, now) {
      if (!f.github || typeof f.github.merged7d !== "number") return null;
      if (f.github.merged7d < 3) return null;
      return mk("pr-merged", "working", 12,
        "الشغل التقني بيتسلّم: " + f.github.merged7d + " برّه اتدمجت الأسبوع ده",
        "في آخر ٧ أيام اتقفلت واتدمجت " + f.github.merged7d + " طلبات سحب على المستودعات.",
        "الإيقاع كويس — كمّل على نفس النظام.", "جيتهاب");
    },
    /* ٢٠) مصدر بيانات مش واصل */
    function rSourceMissing(f, now) {
      var out = [];
      if (f.expect && f.expect.tr && !f.tr) out.push(mk("src-tr-missing", "watch", 5,
        "بيانات تريند رادار مش واصلة", "مكوك ماقدرش يقرأ videos.json المرة دي.",
        "لو النت شغال، حدّث القرارات بعد شوية.", "مكوك"));
      if (f.expect && f.expect.jessica && !f.jessica) out.push(mk("src-jessica-missing", "watch", 5,
        "بيانات موقع جيسيكا مش واصلة", "مكوك ماقدرش يقرأ خريطة موقع جيسيكا المرة دي.",
        "لو النت شغال، حدّث القرارات بعد شوية.", "مكوك"));
      if (f.expect && f.expect.github && !f.github) out.push(mk("src-github-missing", "watch", 5,
        "بيانات جيتهاب مش واصلة", "مكوك ماقدرش يقرأ حالة البرّهات المرة دي.",
        "لو النت شغال، حدّث القرارات بعد شوية.", "مكوك"));
      if (f.expect && f.expect.jessicaFb) {
        var fbOk = false;
        if (f.jessicaFb && f.jessicaFb.takenAt) {
          var fbT = toTime(f.jessicaFb.takenAt);
          fbOk = fbT !== null && hoursOld(fbT, now) <= 2;
        }
        if (!fbOk) out.push(mk("src-jessicafb-stale", "watch", 5,
          "أرقام فيسبوك جيسيكا مش واصلة لمكوك",
          "لقطة أرقام الصفحة مش موجودة أو عدّت ساعتين — مكوك بيعتبرها مجهولة مش صفر.",
          "لو اللقطات بتتبعت نص ساعة، حدّث القرارات بعد ما توصل.", "مكوك"));
      }
      if (!f.screen) out.push(mk("src-screen-missing", "watch", 5,
        "بيانات شاشة المكتب مش واصلة",
        "مكوك ماقدرش يقرأ feed بتاع الشغل المرة دي.",
        "لو النت شغال، حدّث القرارات بعد شوية.", "مكوك"));
      if (!f.stats) out.push(mk("src-stats-missing", "watch", 5,
        "أرقام القنوات مش واصلة",
        "مكوك ماقدرش يقرأ ملف أرقام القنوات المرة دي.",
        "لو النت شغال، حدّث القرارات بعد شوية.", "مكوك"));
      return out.length ? out : null;
    }
  ];

  /* ---------- المحرك ---------- */
  function analyze(feeds, nowDate) {
    var now = nowDate ? nowDate.getTime() : Date.now();
    var f = {
      screen: feeds && feeds.screen ? feeds.screen : null,
      stats: feeds && feeds.stats ? statsForAnalysis(feeds.stats) : null,
      history: feeds && feeds.history ? feeds.history : null,
      tr: feeds && feeds.tr ? feeds.tr : null,
      jessica: feeds && feeds.jessica ? feeds.jessica : null,
      jessicaFb: feeds && feeds.jessicaFb ? feeds.jessicaFb : null,
      github: feeds && feeds.github ? feeds.github : null,
      expect: feeds && feeds.expect ? feeds.expect : {}
    };
    var items = [];
    for (var i = 0; i < RULES.length; i++) {
      var r;
      try { r = RULES[i](f, now); } catch (e) { r = null; }
      if (!r) continue;
      if (r.length) { for (var j = 0; j < r.length; j++) items.push(r[j]); }
      else items.push(r);
    }
    items.sort(function (a, b) { return b.priority - a.priority; });
    var ws = workerStats(f.history && f.history.work, now);
    return {
      asOf: new Date(now).toISOString(),
      sources: {
        screen: f.screen ? (f.screen.updated || null) : null,
        stats: f.stats ? (f.stats.updated_at || null) : null,
        tr: f.tr && f.tr.latest ? f.tr.latest : null,
        jessica: f.jessica ? (f.jessica.lastmod || null) : null,
        jessicaFb: f.jessicaFb && f.jessicaFb.takenAt ? f.jessicaFb.takenAt : null,
        github: f.github ? (f.github.fetchedAt || null) : null
      },
      items: items,
      workers: ws && ws.spanHours >= 24 ? ws : null
    };
  }

  /* فرق دفعتين: قرارات جديدة / اتصعّدت / اتقفلت — عشان التقرير الساعي مايكرّرش نفس الكلام */
  function diff(prev, next) {
    var p = {}, n = {}, k;
    var out = { "new": [], escalated: [], resolved: [] };
    if (prev && prev.items) for (var i = 0; i < prev.items.length; i++) p[prev.items[i].key] = prev.items[i];
    if (next && next.items) for (var j = 0; j < next.items.length; j++) n[next.items[j].key] = next.items[j];
    for (k in n) {
      if (!p[k]) out["new"].push(n[k]);
      else if (n[k].priority - p[k].priority >= 10) out.escalated.push(n[k]);
    }
    for (k in p) if (!n[k]) out.resolved.push(p[k]);
    return out;
  }

  /* Withdrawing an unsupported Facebook card must not be reported as resumed posting. */
  function withdrawUnverifiedFacebook(stats, changes, now) {
    if (!changes.resolved.some(function (it) { return it.key === "silent-facebook"; })) return changes;
    var nowMs = new Date(now).getTime(), item = verifiedFacebookItem(stats, nowMs);
    if (item && nowMs - facebookItemDate(item) < 14 * DAY) return changes;
    return Object.assign({}, changes, { resolved: changes.resolved.filter(function (it) { return it.key !== "silent-facebook"; }) });
  }

  /* توقيع البند: المفتاح + أول رقم في العنوان (لو مفيش رقم، العنوان كله) */
  function sigOf(it) {
    var t = String((it && it.title) || "");
    var m = t.match(/\d+/);
    return String((it && it.key) || "") + "|" + (m ? m[0] : t);
  }

  /* ذاكرة القفلة: بند اتقفل ميرجعش «جديد» خلال ٧ أيام طالما نفس البند ونفس الرقم.
     لو الرقم اتغير أو البند اتغير يتعلن من جديد عادي. */
  function rememberResolved(prev, changes, now) {
    var WEEK = 7 * 86400000, log = {}, sig;
    now = new Date(now).getTime();
    if (prev && Array.isArray(prev.resolvedLog)) {
      for (var i = 0; i < prev.resolvedLog.length; i++) {
        var e = prev.resolvedLog[i];
        if (e && e.sig && now - Date.parse(e.resolvedAt) < WEEK) log[e.sig] = e.resolvedAt;
      }
    }
    if (changes && Array.isArray(changes.resolved)) {
      for (var j = 0; j < changes.resolved.length; j++) log[sigOf(changes.resolved[j])] = new Date(now).toISOString();
    }
    if (changes && Array.isArray(changes["new"])) {
      changes["new"] = changes["new"].filter(function (it) { return !log[sigOf(it)]; });
    }
    var resolvedLog = [];
    for (sig in log) resolvedLog.push({ sig: sig, resolvedAt: log[sig] });
    return { changes: changes, resolvedLog: resolvedLog };
  }

  /* جيتهاب: ملخص من ردود واجهة البرّهات. أي رد مش مصفوفة (محدودية معدّل الطلبات 403 مثلًا) = فشل، مش «صفر». */
  function githubSummary(parts, now) {
    var t = now instanceof Date ? now.getTime() : Number(now), openOld = [], merged7d = 0, failed = false;
    (parts || []).forEach(function (p) {
      if (!Array.isArray(p.open) || !Array.isArray(p.closed)) { failed = true; return; }
      p.open.forEach(function (x) { var c = Date.parse(x.created_at || ""); if (!isNaN(c) && c < t - 2 * 86400000) { openOld.push({ repo: p.repo, title: x.title, created: x.created_at }); } });
      p.closed.forEach(function (x) { var m = Date.parse(x.merged_at || ""); if (!isNaN(m) && m > t - 7 * 86400000) { merged7d++; } });
    });
    return { openOld: openOld, merged7d: merged7d, fetchedAt: new Date(t).toISOString(), failed: failed };
  }
  /* لو القراءة فشلت: كمّل بآخر قراءة سليمة (لحد ٤٨ ساعة) بدل ما العدد يرجع صفر والكارت يختفي. بعد كده بيبان «بيانات جيتهاب مش واصلة». */
  function stabilizeGithub(gh, prev, now) {
    var t = now instanceof Date ? now.getTime() : Number(now);
    if (gh && !gh.failed) { return { openOld: gh.openOld, merged7d: gh.merged7d, fetchedAt: gh.fetchedAt }; }
    var last = prev && prev.github;
    if (last && typeof last.merged7d === "number" && Array.isArray(last.openOld) && Date.parse(last.fetchedAt) > t - 48 * 3600000) {
      return { openOld: last.openOld, merged7d: last.merged7d, fetchedAt: last.fetchedAt };
    }
    return null;
  }
  return { githubSummary: githubSummary, stabilizeGithub: stabilizeGithub, analyze: analyze, diff: diff, withdrawUnverifiedFacebook: withdrawUnverifiedFacebook, rememberResolved: rememberResolved, sigOf: sigOf, agoDays: agoDays, agoHours: agoHours, workerStats: workerStats, VERSION: 22 };
});
