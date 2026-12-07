// عقد لقطات فيسبوك جيسيكا: كنترول سليم يعدّي، وكل متحوّل لازم يترفض.
// كل فشل متعمّد هنا بيتعرض وهو بيفشل (rule 132): mut() بتتأكد إن normalize بترجع null أو العقد بيكسر.
import assert from "node:assert/strict";
import { normalize, checkContract } from "../scripts/normalize-jessica-fb.mjs";

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log("ok:", name); }

// لقطة كنترول بنفس شكل لقطات ريتش الحقيقية (أرقام تجميعية + text_start محظور التسريب)
function fixture() {
  return {
    page: "jessica",
    page_id: "61597390977074",
    taken_at_dubai: "2026-12-07 10:23",
    fans: 2,
    followers: 2,
    insights: {
      page_daily_follows: [1, 0],
      page_daily_unfollows_unique: [0, 0],
      page_follows: [2, 2],
      page_media_view: [15, 9],
      page_post_engagements: [3, 1],
      page_total_media_view_unique: [11, 8],
      page_views_total: [20, 12]
    },
    posts: [
      {
        id: "1409895265550320_122095734855579699",
        created: "2026-12-07T05:54:43+0000",
        text_start: "أهلًا بيكم في صفحة جيسيكا — نص محظور يتسرّب",
        post_impressions_unique: "n/a",
        post_clicks: 0,
        post_reactions_like_total: 1,
        comments: 0,
        shares: 0,
        reactions: 1
      },
      {
        id: "1409895265550320_122000000000000001",
        created: "2026-12-06T18:00:00+0000",
        text_start: "نص تاني محظور",
        post_impressions_unique: 42,
        post_clicks: 3,
        post_reactions_like_total: 2,
        comments: 1,
        shares: 0,
        reactions: 4
      }
    ],
    decisions: { note: "حقل محظور برّه العقد" }
  };
}

// كنترول: لقطة سليمة تطلع صح
ok("control: valid snapshot normalizes", () => {
  const out = normalize(fixture());
  assert.ok(out, "control snapshot must normalize");
  assert.equal(out.schema, "jessica-fb/1");
  assert.equal(out.fans, 2);
  assert.equal(out.insights_totals.page_views_total, 32);
  assert.equal(out.totals.posts, 2);
  assert.equal(out.totals.clicks, 3);
  assert.equal(out.totals.reactions, 5);
  // "n/a" → null (مجهول) مش صفر
  assert.equal(out.posts[0].impressions_unique, null);
  assert.equal(out.posts[1].impressions_unique, 42);
  // التجميع الكلي null لأن فيه بوست مجهول
  assert.equal(out.totals.impressions_unique, null);
  // العقد يعدّي على الناتج السليم
  assert.deepEqual(checkContract(out), []);
});

// ممنوع تسريب نصوص أو حقول برّه العقد
ok("whitelist: no text_start / decisions / extra keys leak", () => {
  const out = normalize(fixture());
  const s = JSON.stringify(out);
  assert.ok(!s.includes("text_start"), "text_start leaked");
  assert.ok(!s.includes("أهلًا"), "post text leaked");
  assert.ok(!s.includes('"decisions"'), "decisions leaked");
  assert.ok(!s.includes("محظور"), "forbidden content leaked");
  for (const p of out.posts) {
    assert.deepEqual(
      Object.keys(p).sort(),
      ["clicks", "comments", "created", "id", "reactions", "reactions_like", "shares", "impressions_unique"].sort()
    );
  }
});

// كل متحوّل لازم يترفض: normalize ترجع null
function rejected(name, mutate) {
  ok("mutant rejected: " + name, () => {
    const raw = fixture();
    mutate(raw);
    assert.equal(normalize(raw), null, name + " must be rejected");
  });
}
rejected("wrong page", (r) => { r.page = "trendradar"; });
rejected("bad taken_at_dubai shape", (r) => { r.taken_at_dubai = "2026-12-07T10:23:00+04:00"; });
rejected("negative number", (r) => { r.fans = -1; });
rejected("non-integer number", (r) => { r.followers = 2.5; });
rejected("missing fans", (r) => { delete r.fans; });
rejected("string number", (r) => { r.fans = "2"; });
rejected("bad post id shape", (r) => { r.posts[0].id = "abc"; });
rejected("bad post created date", (r) => { r.posts[0].created = "not a date"; });
ok("mutant rejected: root array", () => { assert.equal(normalize([1, 2]), null); });
ok("mutant rejected: null root", () => { assert.equal(normalize(null), null); });

// العقد نفسه يكسر لو الناتج اتعبّث بيه
ok("contract: extra post key breaks contract", () => {
  const out = normalize(fixture());
  out.posts[0].text_start = "تسريب";
  assert.notDeepEqual(checkContract(out), []);
});
ok("contract: forbidden text in output breaks contract", () => {
  const out = normalize(fixture());
  out.posts[0].id = "1409895265550320_1 أهلًا";
  assert.notDeepEqual(checkContract(out), []);
});
ok("contract: wrong schema breaks contract", () => {
  const out = normalize(fixture());
  out.schema = "jessica-fb/2";
  assert.notDeepEqual(checkContract(out), []);
});

console.log(`jessica-fb intake tests: ${pass} PASS`);
