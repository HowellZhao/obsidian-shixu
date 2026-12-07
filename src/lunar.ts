// 农历、节气、节日（1900–2100，UTC/北京时间锚定，任意时区均准确无偏移）
const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, 0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2,
  0x095b0, 0x14977, 0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, 0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60,
  0x186e3, 0x092e0, 0x1c8d7, 0x0c950, 0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, 0x06ca0, 0x0b550, 0x15355,
  0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0, 0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6, 0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50,
  0x06d40, 0x0af46, 0x0ab60, 0x09570, 0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, 0x0c960, 0x0d954,
  0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, 0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176,
  0x052b0, 0x0a930, 0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, 0x05aa0, 0x076a3, 0x096d0, 0x04bd7,
  0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, 0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, 0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50,
  0x05d55, 0x056a0, 0x0a6d0, 0x055d4, 0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0bca4, 0x0a6b2, 0x0ad50, 0x035b5, 0x04af5, 0x04970, 0x064b0, 0x074a3,
  0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0, 0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, 0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60,
  0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, 0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, 0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0,
  0x168a6, 0x0ea50, 0x06aa8, 0x0a6c4, 0x0aae0, 0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0bca4, 0x0a6b2, 0x0ad50, 0x035b5, 0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0,
  0x0ab60, 0x096d5, 0x092e0, 0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, 0x0a950, 0x0b4a0,
  0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, 0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0,
  0x0d260, 0x0ea65, 0x0d530, 0x05aa0, 0x076a3, 0x096d0, 0x04bd7, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, 0x0b5a0, 0x056d0,
  0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
];

const LUNAR_MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
const LUNAR_DAYS = ["初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十", "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十", "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];

function leapMonth(y: number): number {
  return LUNAR_INFO[y - 1900] & 0xf;
}
function leapDays(y: number): number {
  return LUNAR_INFO[y - 1900] & 0x10000 ? 30 : 29;
}
function monthDays(y: number, m: number): number {
  return (LUNAR_INFO[y - 1900] >> (16 - m)) & 0x1 ? 30 : 29;
}
function yearDays(y: number): number {
  let s = 348;
  for (let i = 0x8000; i > 0x8; i >>= 1) s += LUNAR_INFO[y - 1900] & i ? 1 : 0;
  return s + (leapMonth(y) ? leapDays(y) : 0);
}

export interface Lunar {
  month: number; // 1-12，闰月为负
  day: number; // 1-30
  text: string; // 廿四 / 正月
  fullText: string; // 腊月廿四 / 闰六月初一
}

const LUNAR_BASE_UTC = Date.UTC(1900, 0, 31);

/** 公历日期 → 农历（纯 UTC 日期差，避免夏令时与本地时区偏移） */
export function solarToLunar(date: Date): Lunar | null {
  const y = date.getFullYear();
  if (y < 1901 || y > 2099) return null;
  const targetUtc = Date.UTC(y, date.getMonth(), date.getDate());
  let offset = Math.round((targetUtc - LUNAR_BASE_UTC) / 86400000);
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
  const monthName = (isLeap ? "闰" : "") + LUNAR_MONTHS[lm - 1] + "月";
  const dayName = LUNAR_DAYS[ld - 1];
  return {
    month: isLeap ? -lm : lm,
    day: ld,
    text: ld === 1 ? monthName : dayName,
    fullText: monthName + dayName,
  };
}

// 24 节气：以 2000-01-01 00:00（北京时间）为基准的分钟偏移
// 使用 Date.UTC(2000, 0, 1) 并取 getUTCDate() 等价于始终按北京时间计算，不受设备时区影响
const TERMS = ["小寒", "大寒", "立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至", "小暑", "大暑", "立秋", "处暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至"];
const TERM_INFO = [7740, 28943, 50200, 71553, 93042, 114695, 136531, 158559, 180770, 203149, 225658, 248267, 270913, 293562, 316142, 338628, 360959, 383127, 405098, 426887, 448488, 469939, 491257, 512497];
const TERM_FIX = [10, 14, 8, 0, 17, -12, 0, -24, -27, -19, -50, -58, -13, -50, -39, -48, -36, 0, 0, 0, 0, 19, 0, 0];
const TROPICAL_YEAR = 365.24219878;
const TERM_BASE_UTC = Date.UTC(2000, 0, 1);
const termCache = new Map<string, Record<number, string>>();

function termsOfMonth(y: number, m: number): Record<number, string> {
  const key = `${y}-${m}`;
  let map = termCache.get(key);
  if (!map) {
    map = {};
    for (const idx of [m * 2, m * 2 + 1]) {
      const t = new Date(((y - 2000) * TROPICAL_YEAR * 1440 + TERM_INFO[idx] + TERM_FIX[idx]) * 60000 + TERM_BASE_UTC);
      map[t.getUTCDate()] = TERMS[idx];
    }
    termCache.set(key, map);
  }
  return map;
}

function termOfDay(date: Date): string {
  return termsOfMonth(date.getFullYear(), date.getMonth())[date.getDate()] || "";
}

const SOLAR_FESTIVALS: Record<string, string> = {
  "1-1": "元旦", "2-14": "情人节", "3-8": "妇女节", "3-12": "植树节", "4-1": "愚人节", "5-1": "劳动节", "5-4": "青年节",
  "6-1": "儿童节", "7-1": "建党节", "8-1": "建军节", "9-10": "教师节", "10-1": "国庆节", "12-24": "平安夜", "12-25": "圣诞节",
};
const DYNAMIC_FESTIVALS: [number, number, number, string][] = [
  [5, 2, 0, "母亲节"],
  [6, 3, 0, "父亲节"],
  [11, 4, 4, "感恩节"],
];
const LUNAR_FESTIVALS: Record<string, string> = {
  "1-1": "春节", "1-15": "元宵节", "2-2": "龙抬头", "5-5": "端午节", "7-7": "七夕节", "7-15": "中元节", "8-15": "中秋节", "9-9": "重阳节", "12-8": "腊八节", "12-23": "小年",
};

function dynamicFestival(date: Date): string {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  for (const [fm, week, wd, name] of DYNAMIC_FESTIVALS) {
    if (fm !== m) continue;
    const firstWd = new Date(date.getFullYear(), m - 1, 1).getDay();
    const target = 1 + ((wd - firstWd + 7) % 7) + (week - 1) * 7;
    if (d === target) return name;
  }
  return "";
}

function isChuxi(date: Date, lunar: Lunar | null): boolean {
  if (!lunar || lunar.month !== 12) return false;
  const nextDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  const next = solarToLunar(nextDate);
  return !!(next && next.month === 1 && next.day === 1);
}

/** 日期格中显示的副标题：节日 > 节气 > 农历日 */
export function dayLabel(date: Date): string {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const lunar = solarToLunar(date);
  const sf = SOLAR_FESTIVALS[`${m}-${d}`] || dynamicFestival(date);
  if (sf) return sf;
  const lf = lunar && lunar.month > 0 ? LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`] : "";
  if (lf) return lf;
  if (isChuxi(date, lunar)) return "除夕";
  const term = termOfDay(date);
  if (term) return term;
  return lunar ? lunar.text : "";
}

/** 是否节气（高亮显示） */
export function isTerm(date: Date): boolean {
  return !!termOfDay(date);
}

/** 是否节日（高亮显示） */
export function isFestival(date: Date): boolean {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if (SOLAR_FESTIVALS[`${m}-${d}`] || dynamicFestival(date)) return true;
  const lunar = solarToLunar(date);
  if (lunar && lunar.month > 0 && LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`]) return true;
  return isChuxi(date, lunar);
}
