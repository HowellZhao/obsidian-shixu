// 日期与智能自然语言解析（支持中英文混排、无空格前置日期/时间/重复、#标签、月末钳制、时区安全）
import { tr } from "./i18n";

export function pad(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return null;
  const d = new Date(y, mo - 1, da);
  if (isNaN(d.getTime())) return null;
  if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return null;
  return d;
}

export function parseDateOrToday(s: string | null | undefined): Date {
  return parseDate(s) ?? new Date();
}

export function today(): string {
  return fmtDate(new Date());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** 按日历天数计算 b - a（使用 UTC 消除夏令时误差） */
export function diffDays(aStr: string, bStr: string): number {
  const a = parseDate(aStr);
  const b = parseDate(bStr);
  if (!a || !b) return 0;
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86400000);
}

/** 按月增加并钳制月末（1/31 + 1月 → 2/28，避免溢出到 3/3） */
export function addMonthsClamped(d: Date, months: number): Date {
  const firstOfTarget = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  return new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), Math.min(d.getDate(), lastDay));
}

export const WEEKDAYS: string[] = tr("date.weekdaysShort", { returnObjects: true });

const monthName = (monthIndex: number): string => tr("date.monthsShort", { returnObjects: true })[monthIndex];

/** 年月标题：2026年12月 / Dec 2026 */
export function fmtMonth(year: number, monthIndex: number): string {
  const month = monthIndex + 1;
  return tr("date.monthYear", { year, month, monthName: monthName(monthIndex) });
}

/** 月日：12月9日 / Dec 9 */
export function fmtMonthDay(d: Date): string {
  const month = d.getMonth() + 1;
  const day = d.getDate();
  return tr("date.monthDay", { month, day, monthName: monthName(d.getMonth()) });
}

/** 今天 / 明天 / 后天 / 昨天 / 前天 / 周X / M/D 周X */
export function humanDate(dateStr: string, now: string = today()): string {
  if (dateStr === now) return tr("common.today");
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return dateStr;
  const diff = diffDays(now, dateStr);
  if (diff === 1) return tr("common.tomorrow");
  if (diff === 2) return tr("common.in2Days");
  if (diff === -1) return tr("date.yesterday");
  if (diff === -2) return tr("date.twoDaysAgo");
  if (diff > 2 && diff < 7) return WEEKDAYS[d.getDay()];
  if (d.getFullYear() !== t.getFullYear()) {
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`;
}

/** 未完成且日期早于基准日 → 顺延天数（正整数）；否则 0 */
export function overdueDays(dateStr: string | null, now: string = today()): number {
  if (!dateStr) return 0;
  const diff = diffDays(dateStr, now);
  return diff > 0 ? diff : 0;
}

export interface ParsedInput {
  title: string;
  due: string | null;
  time: string | null;
  repeat: string | null;
  important: boolean;
  urgent: boolean;
  tags: string[];
}

/** 快捷输入识别的关键词类别（每类为若干同义词） */
export type KeywordKey =
  | "today" | "tomorrow" | "dayAfterTomorrow" | "inThreeDays" | "weekend" | "endOfMonth"
  | "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday"
  | "next" | "this"
  | "daily" | "weekdays" | "weekly" | "monthly" | "yearly"
  | "every" | "unitDay" | "unitWeek" | "unitMonth" | "unitYear"
  | "important" | "urgent" | "importantAndUrgent";

export type QuickAddKeywords = Record<KeywordKey, string[]>;

/** 可启用的快捷输入解析语言 */
export type QuickAddLang = "zh" | "en";
export const QUICK_ADD_LANGS: QuickAddLang[] = ["zh", "en"];

/** 关键词分组（用于设置说明中列出各语言识别的关键词） */
export const KEYWORD_GROUPS: { group: "dates" | "weekdays" | "repeat" | "priority"; keys: KeywordKey[] }[] = [
  { group: "dates", keys: ["today", "tomorrow", "dayAfterTomorrow", "inThreeDays", "weekend", "endOfMonth"] },
  { group: "weekdays", keys: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "next", "this"] },
  { group: "repeat", keys: ["daily", "weekdays", "weekly", "monthly", "yearly", "every", "unitDay", "unitWeek", "unitMonth", "unitYear"] },
  { group: "priority", keys: ["important", "urgent", "importantAndUrgent"] },
];
export const KEYWORD_KEYS: KeywordKey[] = KEYWORD_GROUPS.flatMap((g) => g.keys);

/** 各语言的关键词（中文与此前固定的解析规则完全一致） */
export const QUICK_ADD_KEYWORDS: Record<QuickAddLang, QuickAddKeywords> = {
  zh: {
    today: ["今天"],
    tomorrow: ["明天"],
    dayAfterTomorrow: ["后天"],
    inThreeDays: ["大后天"],
    weekend: ["周末"],
    endOfMonth: ["月底"],
    monday: ["周一", "星期一"],
    tuesday: ["周二", "星期二"],
    wednesday: ["周三", "星期三"],
    thursday: ["周四", "星期四"],
    friday: ["周五", "星期五"],
    saturday: ["周六", "星期六"],
    sunday: ["周日", "周天", "星期日", "星期天"],
    next: ["下"],
    this: ["本"],
    daily: ["每天", "每个天"],
    weekdays: ["每个工作日", "每工作日", "工作日"],
    weekly: ["每周", "每个周"],
    monthly: ["每月", "每个月"],
    yearly: ["每年", "每个年"],
    every: ["每"],
    unitDay: ["天"],
    unitWeek: ["周"],
    unitMonth: ["个月", "月"],
    unitYear: ["年"],
    important: ["重要"],
    urgent: ["紧急"],
    importantAndUrgent: ["重要且紧急", "紧急且重要", "!!"],
  },
  en: {
    today: ["today"],
    tomorrow: ["tomorrow", "tmr"],
    dayAfterTomorrow: ["day after tomorrow"],
    inThreeDays: ["in 3 days"],
    weekend: ["weekend", "this weekend"],
    endOfMonth: ["end of month", "eom"],
    monday: ["monday"],
    tuesday: ["tuesday"],
    wednesday: ["wednesday"],
    thursday: ["thursday"],
    friday: ["friday"],
    saturday: ["saturday"],
    sunday: ["sunday"],
    next: ["next"],
    this: ["this"],
    daily: ["daily", "every day"],
    weekdays: ["every weekday", "weekdays"],
    weekly: ["weekly", "every week"],
    monthly: ["monthly", "every month"],
    yearly: ["yearly", "every year"],
    every: ["every"],
    unitDay: ["day", "days"],
    unitWeek: ["week", "weeks"],
    unitMonth: ["month", "months"],
    unitYear: ["year", "years"],
    important: ["important"],
    urgent: ["urgent"],
    importantAndUrgent: ["important and urgent", "urgent and important", "!!"],
  },
};

/** 设置说明中展示的组合写法示例（星期前缀、每 N 单位、时间与日期格式） */
export const QUICK_ADD_EXAMPLES: Record<QuickAddLang, { weekdays: string[]; repeat: string[]; times: string[] }> = {
  zh: { weekdays: ["下周五", "本周五"], repeat: ["每2天", "每3周", "每2个月", "每2年"], times: ["下午3点半", "晚上8点15分", "9点", "12月9日"] },
  en: { weekdays: ["next friday", "this friday"], repeat: ["every 2 days", "every 3 weeks", "every 2 months", "every 2 years"], times: ["3pm", "9:30am", "12 pm"] },
};

let quickAddLangs: QuickAddLang[] = ["zh"];
let keywords: QuickAddKeywords = mergeKeywords(quickAddLangs);

function mergeKeywords(langs: QuickAddLang[]): QuickAddKeywords {
  return Object.fromEntries(
    KEYWORD_KEYS.map((k) => [k, [...new Set(langs.flatMap((l) => QUICK_ADD_KEYWORDS[l][k]))]])
  ) as QuickAddKeywords;
}

/** 设置启用的快捷输入解析语言（可多选；全部关闭时仅识别 #标签、15:30、12/9、2026-12-09 等通用格式） */
export function setQuickAddLanguages(langs: QuickAddLang[]) {
  quickAddLangs = QUICK_ADD_LANGS.filter((l) => langs.includes(l));
  keywords = mergeKeywords(quickAddLangs);
}

export function getQuickAddLanguages(): QuickAddLang[] {
  return [...quickAddLangs];
}

const WEEKDAY_KEYS: KeywordKey[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const UNIT_KEYS: [KeywordKey, string][] = [["unitDay", "day"], ["unitWeek", "week"], ["unitMonth", "month"], ["unitYear", "year"]];
const CJK_END = /[㐀-鿿豈-﫿]$/;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 同义词交替式：长词优先，词内空格可匹配任意空白 */
const alt = (words: string[]) =>
  [...words].sort((a, b) => b.length - a.length).map((w) => escapeRe(w).replace(/ /g, "\\s+")).join("|");

/**
 * 旗舰级自然语言智能解析（可在设置中启用中文和/或英文关键词）：
 * - 日期：今天 / 明天 / 后天 / 大后天 / 周末 / 月底 / 本周五 / 周五 / 下周一 / 12/9 / 12月9日 / 2026-12-09
 * - 时间：9:30 / 09:30 / 3pm / 3:30 pm / 9点 / 9点半 / 上午9点 / 下午3点半 / 晚上8点15分
 * - 重复：每天 / 每个工作日 / 工作日 / 每周 / 每月 / 每年 / 每2天 / 每2周 / 每3个月 / 每2年
 * - 优先级：重要 / 紧急 / 重要且紧急 / 紧急且重要 / !!
 * - 标签：#项目 #化学 #复盘
 * 关键词需以空白分隔；以汉字结尾的关键词位于开头时可直接连写后续文字（如“明天下午3点评审”）。
 */
export function parseSmartInput(raw: string, now: string = today()): ParsedInput {
  let title = raw.trim();
  let due: string | null = null;
  let time: string | null = null;
  let repeat: string | null = null;
  let important = false;
  let urgent = false;
  const tags: string[] = [];
  const kw = keywords;
  const zhSyntax = quickAddLangs.includes("zh");
  const enSyntax = quickAddLangs.includes("en");

  const t = parseDate(now) || new Date();
  const remove = (index: number, length: number) => {
    title = (title.slice(0, index) + " " + title.slice(index + length)).replace(/\s+/g, " ").trim();
  };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = re.exec(title);
    if (m) {
      const ok = fn(m);
      if (ok === false) return;
      remove(m.index ?? 0, m[0].length);
    }
  };

  /** 日期类关键词（周末、月底、星期名）：用于避免“每周一”“每周末”“每月底”被拆成“每周 + 一”等 */
  const dateWords = [...kw.weekend, ...kw.endOfMonth, ...WEEKDAY_KEYS.flatMap((k) => kw[k])];
  const formsDateWord = (matched: string, rest: string) => {
    for (let i = 1; i < matched.length; i++) {
      const joined = (matched.slice(-i) + rest).toLowerCase();
      if (dateWords.some((w) => w.length > i && joined.startsWith(w.toLowerCase()))) return true;
    }
    return false;
  };

  /**
   * 匹配一个关键词模式：以空白分隔的独立词；或位于开头、以汉字结尾时直接连写后续文字。
   * body 为正则片段（可含捕获组），fn 返回 false 表示放弃本次匹配。
   */
  type PatternOpts = { concat?: boolean; noDigitAfter?: boolean; concatBody?: string };
  const takePattern = (body: string, fn: (m: RegExpMatchArray) => boolean | void, opts: PatternOpts = {}) => {
    if (!body) return;
    const accept = (m: RegExpMatchArray) => {
      if (fn(m) === false) return false;
      remove(m.index ?? 0, m[0].length);
      return true;
    };
    if (opts.concat !== false) {
      const start = new RegExp(`^(?:${body})`, "i").exec(title);
      // 位于开头且后面是空白或结尾：就是独立词
      if (start && /^(?:\s|$)/.test(title.slice(start[0].length))) {
        if (accept(start)) return;
      } else {
        // 连写：只允许 concatBody（默认即 body）中以汉字结尾的写法
        const concatBody = opts.concatBody ?? body;
        const cs = concatBody ? new RegExp(`^(?:${concatBody})`, "i").exec(title) : null;
        if (cs) {
          const rest = title.slice(cs[0].length);
          if (CJK_END.test(cs[0]) && !formsDateWord(cs[0], rest) && !(opts.noDigitAfter && /^\d/.test(rest)) && accept(cs)) return;
        }
      }
    }
    const m = new RegExp(`(?:^|\\s)(?:${body})(?=\\s|$)`, "i").exec(title);
    if (m) accept(m);
  };
  const takeWords = (words: string[], fn: () => void, opts?: PatternOpts) => {
    if (words.length) takePattern(alt(words), fn, opts);
  };
  /** 重复关键词只有以“每”类前缀开头的写法（如“每天”“每个工作日”）才允许连写，“工作日志”不会被拆开 */
  const everyWords = kw.every.map((w) => w.toLowerCase());
  const takeRepeat = (words: string[], fn: () => void, opts: PatternOpts = {}) => {
    const concatWords = words.filter((w) => everyWords.some((e) => w.toLowerCase().startsWith(e)));
    takeWords(words, fn, { ...opts, concatBody: concatWords.length ? alt(concatWords) : "" });
  };

  const weekdayOf = (word: string): number => {
    const w = word.toLowerCase().replace(/\s+/g, " ");
    return WEEKDAY_KEYS.findIndex((k) => kw[k].some((x) => x.toLowerCase() === w));
  };
  const allWeekdays = alt(WEEKDAY_KEYS.flatMap((k) => kw[k]));
  const unitOf = (word: string): string | null => {
    const w = word.toLowerCase();
    const hit = UNIT_KEYS.find(([k]) => kw[k].some((x) => x.toLowerCase() === w));
    return hit ? hit[1] : null;
  };
  const allUnits = alt(UNIT_KEYS.flatMap(([k]) => kw[k]));

  // 1. 提取 #标签（支持中英文、数字、下划线、斜杠、连字符）
  title = title
    .replace(/(?:^|\s)#([一-龥a-zA-Z0-9_/-]{1,24})(?=\s|$)/g, (_, tag: string) => {
      if (!tags.includes(tag)) tags.push(tag);
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();

  // 2. 重复识别（放前面，支持“每天早上8点吃药”连写）
  takeRepeat(kw.weekdays, () => {
    repeat = "every weekday";
  });
  if (kw.every.length && allUnits) {
    takePattern(`(?:${alt(kw.every)})\\s*(\\d+)\\s*(${allUnits})`, (m) => {
      const num = Number(m[1]);
      const unit = unitOf(m[2]);
      if (num <= 0 || !unit) return false;
      repeat = num === 1 ? `every ${unit}` : `every ${num} ${unit}s`;
    });
  }
  takeRepeat(kw.daily, () => {
    repeat = "every day";
  });
  takeRepeat(kw.weekly, () => {
    repeat = "every week";
  });
  takeRepeat(kw.monthly, () => {
    repeat = "every month";
  }, { noDigitAfter: true });
  takeRepeat(kw.yearly, () => {
    repeat = "every year";
  });

  // 3. 日期识别（支持独立词与中文前置连写）
  takeWords(kw.inThreeDays, () => {
    due = fmtDate(addDays(t, 3));
  });
  takeWords(kw.dayAfterTomorrow, () => {
    due = fmtDate(addDays(t, 2));
  });
  takeWords(kw.tomorrow, () => {
    due = fmtDate(addDays(t, 1));
  });
  takeWords(kw.today, () => {
    due = now;
  });
  takeWords(kw.weekend, () => {
    const cur = t.getDay();
    const add = cur === 6 ? 0 : (6 - cur + 7) % 7;
    due = fmtDate(addDays(t, add));
  });
  takeWords(kw.endOfMonth, () => {
    due = fmtDate(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  });
  if (allWeekdays) {
    if (kw.next.length) {
      takePattern(`(?:${alt(kw.next)})\\s*(${allWeekdays})`, (m) => {
        const target = weekdayOf(m[1]);
        if (target < 0) return false;
        const add = (target - t.getDay() + 7) % 7;
        due = fmtDate(addDays(t, add === 0 ? 7 : add + 7));
      });
    }
    const thisPrefix = kw.this.length ? `(?:(?:${alt(kw.this)})\\s*)?` : "";
    takePattern(`${thisPrefix}(${allWeekdays})`, (m) => {
      const target = weekdayOf(m[1]);
      if (target < 0) return false;
      due = fmtDate(addDays(t, (target - t.getDay() + 7) % 7));
    });
  }
  take(/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/, (m) => {
    const candidate = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    if (!parseDate(candidate)) return false;
    due = candidate;
  });
  take(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/, (m) => {
    const mo = Number(m[1]);
    const da = Number(m[2]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    const d = new Date(t.getFullYear(), mo - 1, da);
    if (d.getMonth() !== mo - 1 || d.getDate() !== da) return false;
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });
  if (zhSyntax) take(/(?:^(\d{1,2})月(\d{1,2})[日号]|(?:\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$))/, (m) => {
    const mo = Number(m[1] || m[3]);
    const da = Number(m[2] || m[4]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    const d = new Date(t.getFullYear(), mo - 1, da);
    if (d.getMonth() !== mo - 1 || d.getDate() !== da) return false;
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });

  // 4. 时间识别：9:30 始终识别；3pm / 3:30 pm 需启用英文；“下午3点半开会”等需启用中文
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/, (m) => {
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return false;
    time = `${pad(h)}:${pad(mi)}`;
  });
  if (enSyntax) take(/(?:^|\s)(\d{1,2})(?::(\d{2}))?\s?([ap])\.?m\.?(?=\s|$)/i, (m) => {
    let h = Number(m[1]);
    const mi = Number(m[2] || 0);
    if (h < 1 || h > 12 || mi < 0 || mi > 59) return false;
    if (m[3].toLowerCase() === "p" && h !== 12) h += 12;
    if (m[3].toLowerCase() === "a" && h === 12) h = 0;
    time = `${pad(h)}:${pad(mi)}`;
  });
  if (zhSyntax) take(/(?:^(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?|(?:\s)(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?(?=\s|$))/, (m) => {
    const period = m[1] || m[5] || "";
    let h = Number(m[2] || m[6]);
    const minToken = m[3] || m[7] || "";
    const minDigits = m[4] || m[8] || "";
    const mi = minToken === "半" ? 30 : Number(minDigits || 0);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return false;
    if ((period === "下午" || period === "傍晚" || period === "晚上") && h >= 1 && h <= 11) {
      h += 12;
    } else if (period === "中午" && h >= 1 && h <= 5) {
      h += 12;
    }
    if (h > 23) return false;
    time = `${pad(h)}:${pad(mi)}`;
  });

  // 5. 重要 / 紧急识别（必须为独立词）
  takeWords(kw.importantAndUrgent, () => {
    important = true;
    urgent = true;
  }, { concat: false });
  takeWords(kw.important, () => {
    important = true;
  }, { concat: false });
  takeWords(kw.urgent, () => {
    urgent = true;
  }, { concat: false });

  const finalTitle = title.trim() || raw.trim();
  return { title: finalTitle, due, time, repeat, important, urgent, tags };
}

/** 根据重复规则计算下一次日期：从原日期按周期推进并钳制月末，若仍不晚于今天则推进到未来 */
export function nextOccurrence(rule: string, from: string, now: string = today()): string | null {
  const base = parseDate(from) || parseDate(now);
  const n = parseDate(now);
  if (!base || !n) return null;
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return fmtDate(addDays(base, 1));
  const n2 = Math.max(1, Number(m[1] || 1));

  const stepAt = (k: number): Date => {
    switch (m[2]) {
      case "day":
        return addDays(base, n2 * k);
      case "weekday": {
        let cur = base;
        let count = n2 * k;
        while (count > 0) {
          cur = addDays(cur, 1);
          const wd = cur.getDay();
          if (wd !== 0 && wd !== 6) count--;
        }
        return cur;
      }
      case "week":
        return addDays(base, 7 * n2 * k);
      case "month":
        return addMonthsClamped(base, n2 * k);
      case "year":
        return addMonthsClamped(base, 12 * n2 * k);
      default:
        return addDays(base, k);
    }
  };

  let k = 1;
  let next = stepAt(k);
  while (next <= n && k < 1000) {
    k++;
    next = stepAt(k);
  }
  return fmtDate(next);
}

export function humanRepeat(rule: string | null): string {
  if (!rule) return "";
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return rule;
  const unit = m[2] as "day" | "weekday" | "week" | "month" | "year";
  const n = Number(m[1] || 1);
  return n > 1 ? tr(`repeat.everyN.${unit}`, { n }) : tr(`repeat.every.${unit}`);
}

/** 标准单周期重复规则（every day / weekday / week / month / year），其余（含 every 2 weeks 等）返回 null */
export function canonicalRepeat(rule: string | null): string | null {
  if (!rule) return null;
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m || (m[1] && m[1] !== "1")) return null;
  return `every ${m[2]}`;
}
