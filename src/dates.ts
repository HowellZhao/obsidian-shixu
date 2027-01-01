// 日期与智能自然语言解析（支持中英文混排、无空格前置日期/时间/重复、#标签、月末钳制、时区安全）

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

export const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 今天 / 明天 / 后天 / 昨天 / 前天 / 周X / M/D 周X */
export function humanDate(dateStr: string, now: string = today()): string {
  if (dateStr === now) return "今天";
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return dateStr;
  const diff = diffDays(now, dateStr);
  if (diff === 1) return "明天";
  if (diff === 2) return "后天";
  if (diff === -1) return "昨天";
  if (diff === -2) return "前天";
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
  targetMinutes: number | null;
}

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };

/**
 * 旗舰级中文自然语言智能解析：
 * - 日期：今天 / 明天 / 后天 / 大后天 / 周末 / 月底 / 本周五 / 周五 / 下周一 / 12/9 / 12月9日 / 2026-12-09（支持前置无空格，如“明天下午3点评审”）
 * - 时间：9:30 / 09:30 / 9点 / 9点半 / 上午9点 / 下午3点半 / 晚上8点15分
 * - 重复：每天 / 每个工作日 / 工作日 / 每周 / 每月 / 每年 / 每2天 / 每2周 / 每3个月 / 每2年
 * - 优先级：重要 / 紧急 / 重要且紧急 / 紧急且重要 / !!
 * - 标签：#项目 #化学 #复盘
 */
export function parseSmartInput(raw: string, now: string = today()): ParsedInput {
  let title = raw.trim();
  let due: string | null = null;
  let time: string | null = null;
  let repeat: string | null = null;
  let important = false;
  let urgent = false;
  const tags: string[] = [];
  let targetMinutes: number | null = null;

  const t = parseDate(now) || new Date();
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = re.exec(title);
    if (m) {
      const ok = fn(m);
      if (ok === false) return;
      title = (title.slice(0, m.index) + " " + title.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    }
  };

  // 1. 提取 #标签（支持中英文、数字、下划线、斜杠、连字符）
  title = title
    .replace(/(?:^|\s)#([\u4e00-\u9fa5a-zA-Z0-9_/-]{1,24})(?=\s|$)/g, (_, tag: string) => {
      if (!tags.includes(tag)) tags.push(tag);
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();

  // 2. 重复识别（放前面，支持“每天早上8点吃药”连写）
  take(/(?:^每个?工作日|(?:\s)每个?工作日(?=\s|$)|(?:^|\s)工作日(?=\s|$))/, () => {
    repeat = "every weekday";
  });
  take(/(?:^每(\d+)(天|周|个月|月|年)|(?:\s)每(\d+)(天|周|个月|月|年)(?=\s|$))/, (m) => {
    const num = Number(m[1] || m[3]);
    const u = m[2] || m[4];
    if (num <= 0) return false;
    const unitMap: Record<string, string> = { 天: "day", 周: "week", 个月: "month", 月: "month", 年: "year" };
    const unit = unitMap[u];
    repeat = num === 1 ? `every ${unit}` : `every ${num} ${unit}s`;
  });
  take(/(?:^每个?天|(?:\s)每个?天(?=\s|$))/, () => {
    repeat = "every day";
  });
  take(/(?:^每个?周(?!末|[一二三四五六日天])|(?:\s)每个?周(?=\s|$))/, () => {
    repeat = "every week";
  });
  take(/(?:^每个?月(?!底|\d)|(?:\s)每个?月(?=\s|$))/, () => {
    repeat = "every month";
  });
  take(/(?:^每个?年|(?:\s)每个?年(?=\s|$))/, () => {
    repeat = "every year";
  });

  // 3. 日期识别（支持独立词与中文前置连写）
  take(/(?:^大后天|(?:^|\s)大后天(?=\s|$))/, () => {
    due = fmtDate(addDays(t, 3));
  });
  take(/(?:^后天|(?:^|\s)后天(?=\s|$))/, () => {
    due = fmtDate(addDays(t, 2));
  });
  take(/(?:^明天|(?:^|\s)明天(?=\s|$))/, () => {
    due = fmtDate(addDays(t, 1));
  });
  take(/(?:^今天|(?:^|\s)今天(?=\s|$))/, () => {
    due = now;
  });
  take(/(?:^周末|(?:^|\s)周末(?=\s|$))/, () => {
    const cur = t.getDay();
    const add = cur === 6 ? 0 : (6 - cur + 7) % 7;
    due = fmtDate(addDays(t, add));
  });
  take(/(?:^月底|(?:^|\s)月底(?=\s|$))/, () => {
    due = fmtDate(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  });
  take(/(?:^下(?:周|星期)([一二三四五六日天])|(?:\s)下(?:周|星期)([一二三四五六日天])(?=\s|$))/, (m) => {
    const ch = m[1] || m[2];
    const target = CN_NUM[ch];
    const cur = t.getDay();
    const add = (target - cur + 7) % 7;
    due = fmtDate(addDays(t, add === 0 ? 7 : add + 7));
  });
  take(/(?:^(?:本)?(?:周|星期)([一二三四五六日天])|(?:\s)(?:本)?(?:周|星期)([一二三四五六日天])(?=\s|$))/, (m) => {
    const ch = m[1] || m[2];
    const target = CN_NUM[ch];
    const cur = t.getDay();
    const add = (target - cur + 7) % 7;
    due = fmtDate(addDays(t, add));
  });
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
  take(/(?:^(\d{1,2})月(\d{1,2})[日号]|(?:\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$))/, (m) => {
    const mo = Number(m[1] || m[3]);
    const da = Number(m[2] || m[4]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    const d = new Date(t.getFullYear(), mo - 1, da);
    if (d.getMonth() !== mo - 1 || d.getDate() !== da) return false;
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });

  // 4. 时间识别（支持前置无空格连写如“下午3点半开会”及独立时间如“9:30”）
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/, (m) => {
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return false;
    time = `${pad(h)}:${pad(mi)}`;
  });
  take(/(?:^(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?|(?:\s)(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?(?=\s|$))/, (m) => {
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

  // 5. 重要 / 紧急识别
  take(/(?:^|\s)(重要且紧急|紧急且重要|!!)(?=\s|$)/, () => {
    important = true;
    urgent = true;
  });
  take(/(?:^|\s)重要(?=\s|$)/, () => {
    important = true;
  });
  take(/(?:^|\s)紧急(?=\s|$)/, () => {
    urgent = true;
  });
  take(/(?:^|\s)(?:⏱️?|计时)\s*(\d+(?:\.\d+)?)\s*(小时|h|hr|hrs|分钟|分|m|min|mins)?(?=\s|$)/i, (m) => {
    const num = Number(m[1]);
    if (!Number.isFinite(num) || num <= 0) return false;
    const unit = (m[2] || "m").toLowerCase();
    const mins = unit === "小时" || unit === "h" || unit === "hr" || unit === "hrs"
      ? Math.round(num * 60)
      : Math.round(num);
    if (mins <= 0 || mins > 1440) return false;
    targetMinutes = mins;
  });

  const finalTitle = title.trim() || raw.trim();
  return { title: finalTitle, due, time, repeat, important, urgent, tags, targetMinutes };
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
  const n = m[1] && m[1] !== "1" ? m[1] : "";
  const unit: Record<string, string> = { day: "天", weekday: "个工作日", week: "周", month: "个月", year: "年" };
  if (!n && m[2] === "month") return "每月";
  if (!n && m[2] === "weekday") return "每个工作日";
  return `每${n}${unit[m[2]]}`;
}

/** 格式化秒数为计时器读数（如 25:14 或 1:05:12） */
export function fmtDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

/** 格式化秒数为易读时长（如 0m、45m、1h 20m） */
export function fmtMinutesHuman(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  if (sec === 0) return "0m";
  if (sec < 60) return `${sec}s`;
  const totalMin = Math.round(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/** 格式化目标分钟数为简洁徽章（如 30m、1h、1.5h） */
export function fmtTargetMinutes(mins: number | null | undefined): string {
  if (!mins || mins <= 0) return "";
  if (mins >= 60 && mins % 60 === 0) return `${mins / 60}h`;
  if (mins >= 60 && mins % 30 === 0) return `${(mins / 60).toFixed(1)}h`;
  return `${mins}m`;
}
