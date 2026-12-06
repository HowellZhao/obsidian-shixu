// src/lunar.ts
var LUNAR_INFO = [
  19416,
  19168,
  42352,
  21717,
  53856,
  55632,
  91476,
  22176,
  39632,
  21970,
  19168,
  42422,
  42192,
  53840,
  119381,
  46400,
  54944,
  44450,
  38320,
  84343,
  18800,
  42160,
  46261,
  27216,
  27968,
  109396,
  11104,
  38256,
  21234,
  18800,
  25958,
  54432,
  59984,
  28309,
  23248,
  11104,
  100067,
  37600,
  116951,
  51536,
  54432,
  120998,
  46416,
  22176,
  107956,
  9680,
  37584,
  53938,
  43344,
  46423,
  27808,
  46416,
  86869,
  19872,
  42448,
  83315,
  21200,
  43432,
  59728,
  27296,
  44710,
  43856,
  19296,
  43748,
  42352,
  21088,
  62051,
  55632,
  23383,
  22176,
  38608,
  19925,
  19152,
  42192,
  54484,
  53840,
  54616,
  46400,
  46496,
  103846,
  38320,
  18864,
  43380,
  42160,
  45690,
  27216,
  27968,
  44870,
  43872,
  38256,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  21952,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19415,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448,
  84835,
  37744,
  18936,
  18800,
  25776,
  92326,
  59984,
  27424,
  108228,
  43744,
  41696,
  53987,
  51552,
  54615,
  54432,
  55888,
  23893,
  22176,
  42704,
  21972,
  21200,
  43448,
  43344,
  46240,
  48292,
  42674,
  44368,
  13749,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  23232,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19195,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448,
  84835,
  37744,
  18936,
  18800,
  25776,
  92326,
  59984,
  27304,
  42692,
  43744,
  37600,
  53987,
  51552,
  54615,
  54432,
  55888,
  23893,
  22176,
  42704,
  21972,
  21200,
  43448,
  43344,
  46240,
  48292,
  42674,
  44368,
  13749,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  23232,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19415,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448
];
var LUNAR_MONTHS = ["\u6B63", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u4E03", "\u516B", "\u4E5D", "\u5341", "\u51AC", "\u814A"];
var LUNAR_DAYS = ["\u521D\u4E00", "\u521D\u4E8C", "\u521D\u4E09", "\u521D\u56DB", "\u521D\u4E94", "\u521D\u516D", "\u521D\u4E03", "\u521D\u516B", "\u521D\u4E5D", "\u521D\u5341", "\u5341\u4E00", "\u5341\u4E8C", "\u5341\u4E09", "\u5341\u56DB", "\u5341\u4E94", "\u5341\u516D", "\u5341\u4E03", "\u5341\u516B", "\u5341\u4E5D", "\u4E8C\u5341", "\u5EFF\u4E00", "\u5EFF\u4E8C", "\u5EFF\u4E09", "\u5EFF\u56DB", "\u5EFF\u4E94", "\u5EFF\u516D", "\u5EFF\u4E03", "\u5EFF\u516B", "\u5EFF\u4E5D", "\u4E09\u5341"];
function leapMonth(y) {
  return LUNAR_INFO[y - 1900] & 15;
}
function leapDays(y) {
  return LUNAR_INFO[y - 1900] & 65536 ? 30 : 29;
}
function monthDays(y, m) {
  return LUNAR_INFO[y - 1900] >> 16 - m & 1 ? 30 : 29;
}
function yearDays(y) {
  let s = 348;
  for (let i = 32768; i > 8; i >>= 1) s += LUNAR_INFO[y - 1900] & i ? 1 : 0;
  return s + (leapMonth(y) ? leapDays(y) : 0);
}
function solarToLunar(date) {
  const y = date.getFullYear();
  if (y < 1901 || y > 2099) return null;
  const base = new Date(1900, 0, 31);
  let offset = Math.round((date.getTime() - base.getTime()) / 864e5);
  let ly = 1900;
  let temp = 0;
  for (; ly < 2101 && offset >= 0; ly++) {
    temp = yearDays(ly);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    ly--;
  }
  const leap = leapMonth(ly);
  let isLeap = false;
  let lm = 1;
  for (; lm < 13 && offset > 0; lm++) {
    if (leap > 0 && lm === leap + 1 && !isLeap) {
      --lm;
      isLeap = true;
      temp = leapDays(ly);
    } else {
      temp = monthDays(ly, lm);
    }
    if (isLeap && lm === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && lm === leap + 1) {
    if (isLeap) {
      isLeap = false;
    } else {
      isLeap = true;
      --lm;
    }
  }
  if (offset < 0) {
    offset += temp;
    --lm;
  }
  const ld = offset + 1;
  const monthName = (isLeap ? "\u95F0" : "") + LUNAR_MONTHS[lm - 1] + "\u6708";
  return { month: isLeap ? -lm : lm, day: ld, text: ld === 1 ? monthName : LUNAR_DAYS[ld - 1] };
}
var TERMS = ["\u5C0F\u5BD2", "\u5927\u5BD2", "\u7ACB\u6625", "\u96E8\u6C34", "\u60CA\u86F0", "\u6625\u5206", "\u6E05\u660E", "\u8C37\u96E8", "\u7ACB\u590F", "\u5C0F\u6EE1", "\u8292\u79CD", "\u590F\u81F3", "\u5C0F\u6691", "\u5927\u6691", "\u7ACB\u79CB", "\u5904\u6691", "\u767D\u9732", "\u79CB\u5206", "\u5BD2\u9732", "\u971C\u964D", "\u7ACB\u51AC", "\u5C0F\u96EA", "\u5927\u96EA", "\u51AC\u81F3"];
var TERM_INFO = [7740, 28943, 50200, 71553, 93042, 114695, 136531, 158559, 180770, 203149, 225658, 248267, 270913, 293562, 316142, 338628, 360959, 383127, 405098, 426887, 448488, 469939, 491257, 512497];
var TERM_FIX = [10, 14, 8, 0, 17, -12, 0, -24, -27, -19, -50, -58, -13, -50, -39, -48, -36, 0, 0, 0, 0, 19, 0, 0];
var TROPICAL_YEAR = 365.24219878;
var TERM_BASE = new Date(2e3, 0, 1).getTime();
var termCache = /* @__PURE__ */ new Map();
function termsOfMonth(y, m) {
  const key = `${y}-${m}`;
  let map = termCache.get(key);
  if (!map) {
    map = {};
    for (const idx of [m * 2, m * 2 + 1]) {
      const t = new Date(((y - 2e3) * TROPICAL_YEAR * 1440 + TERM_INFO[idx] + TERM_FIX[idx]) * 6e4 + TERM_BASE);
      map[t.getDate()] = TERMS[idx];
    }
    termCache.set(key, map);
  }
  return map;
}
function termOfDay(date) {
  return termsOfMonth(date.getFullYear(), date.getMonth())[date.getDate()] || "";
}
var SOLAR_FESTIVALS = {
  "1-1": "\u5143\u65E6",
  "2-14": "\u60C5\u4EBA\u8282",
  "3-8": "\u5987\u5973\u8282",
  "3-12": "\u690D\u6811\u8282",
  "4-1": "\u611A\u4EBA\u8282",
  "5-1": "\u52B3\u52A8\u8282",
  "5-4": "\u9752\u5E74\u8282",
  "6-1": "\u513F\u7AE5\u8282",
  "7-1": "\u5EFA\u515A\u8282",
  "8-1": "\u5EFA\u519B\u8282",
  "9-10": "\u6559\u5E08\u8282",
  "10-1": "\u56FD\u5E86\u8282",
  "12-24": "\u5E73\u5B89\u591C",
  "12-25": "\u5723\u8BDE\u8282"
};
var DYNAMIC_FESTIVALS = [
  [5, 2, 0, "\u6BCD\u4EB2\u8282"],
  [6, 3, 0, "\u7236\u4EB2\u8282"],
  [11, 4, 4, "\u611F\u6069\u8282"]
];
var LUNAR_FESTIVALS = {
  "1-1": "\u6625\u8282",
  "1-15": "\u5143\u5BB5\u8282",
  "2-2": "\u9F99\u62AC\u5934",
  "5-5": "\u7AEF\u5348\u8282",
  "7-7": "\u4E03\u5915\u8282",
  "7-15": "\u4E2D\u5143\u8282",
  "8-15": "\u4E2D\u79CB\u8282",
  "9-9": "\u91CD\u9633\u8282",
  "12-8": "\u814A\u516B\u8282",
  "12-23": "\u5C0F\u5E74"
};
function dynamicFestival(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  for (const [fm, week, wd, name] of DYNAMIC_FESTIVALS) {
    if (fm !== m) continue;
    const firstWd = new Date(date.getFullYear(), m - 1, 1).getDay();
    const target = 1 + (wd - firstWd + 7) % 7 + (week - 1) * 7;
    if (d === target) return name;
  }
  return "";
}
function dayLabel(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const lunar = solarToLunar(date);
  const sf = SOLAR_FESTIVALS[`${m}-${d}`] || dynamicFestival(date);
  if (sf) return sf;
  const lf = lunar && lunar.month > 0 ? LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`] : "";
  if (lf) return lf;
  if (lunar && lunar.month === 12) {
    const next = solarToLunar(new Date(date.getTime() + 864e5));
    if (next && next.month === 1 && next.day === 1) return "\u9664\u5915";
  }
  const term = termOfDay(date);
  if (term) return term;
  return lunar ? lunar.text : "";
}

// test/lunar.ts
var show = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const l = solarToLunar(dt);
  console.log(s, "\u2192", l ? `${l.month}\u6708${l.day} ${l.text}` : "null", "|", dayLabel(dt));
};
["2026-02-17", "2026-09-25", "2026-12-05", "2026-12-07", "2026-12-22", "2026-12-24", "2027-01-01", "2026-02-04", "2026-06-19", "2027-02-05", "2027-02-06", "2025-01-28", "2025-01-29", "2024-02-10", "2025-10-06", "2026-08-19"].forEach(show);
