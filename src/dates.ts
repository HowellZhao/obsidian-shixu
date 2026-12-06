// 日期与智能输入解析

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
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

export function today(): string {
  return fmtDate(new Date());
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  r.setDate(r.getDate() + n);
  return r;
}

export const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 今天 / 明天 / M/D 周X */
export function humanDate(dateStr: string, now: string = today()): string {
  if (dateStr === now) return "今天";
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return dateStr;
  const diff = Math.round((d.getTime() - t.getTime()) / 86400000);
  if (diff === 1) return "明天";
  if (diff === 2) return "后天";
  if (diff === -1) return "昨天";
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`;
}

/** 未完成且日期早于今天 → 顺延天数；否则 0 */
export function overdueDays(dateStr: string | null, now: string = today()): number {
  if (!dateStr) return 0;
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return 0;
  const diff = Math.round((t.getTime() - d.getTime()) / 86400000);
  return diff > 0 ? diff : 0;
}

export interface ParsedInput {
  title: string;
  due: string | null;
  time: string | null;
  repeat: string | null;
  important: boolean;
  urgent: boolean;
}

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };

/**
 * 智能识别输入中的日期、重复、重要、紧急：
 *  明天 / 后天 / 大后天 / 今天 / 周五 / 下周五 / 本周五 / 12/9 / 12月9日
 *  每天 / 每周 / 每月 / 每年 / 每个工作日 / 工作日
 *  重要 / 紧急
 */
export function parseSmartInput(raw: string, now: string = today()): ParsedInput {
  let title = raw.trim();
  let due: string | null = null;
  let time: string | null = null;
  let repeat: string | null = null;
  let important = false;
  let urgent = false;

  const t = parseDate(now)!;
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = re.exec(title);
    if (m) {
      fn(m);
      title = (title.slice(0, m.index) + title.slice(m.index! + m[0].length)).replace(/\s+/g, " ").trim();
    }
  };

  take(/(?:^|\s)大后天(?=\s|$)/, () => (due = fmtDate(addDays(t, 3))));
  take(/(?:^|\s)后天(?=\s|$)/, () => (due = fmtDate(addDays(t, 2))));
  take(/(?:^|\s)明天(?=\s|$)/, () => (due = fmtDate(addDays(t, 1))));
  take(/(?:^|\s)今天(?=\s|$)/, () => (due = now));
  take(/(?:^|\s)下(?:周|星期)([一二三四五六日天])(?=\s|$)/, (m) => {
    const target = CN_NUM[m[1]];
    const cur = t.getDay();
    let add = (target - cur + 7) % 7;
    if (add === 0) add = 7;
    due = fmtDate(addDays(t, add + 7));
  });
  take(/(?:^|\s)(?:本)?(?:周|星期)([一二三四五六日天])(?=\s|$)/, (m) => {
    const target = CN_NUM[m[1]];
    const cur = t.getDay();
    let add = (target - cur + 7) % 7;
    if (add < 0) add += 7;
    due = fmtDate(addDays(t, add));
  });
  take(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/, (m) => {
    const d = new Date(t.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });
  take(/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/, (m) => (due = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`));
  take(/(?:^|\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$)/, (m) => {
    const d = new Date(t.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });

  // 时间：9:30 / 09:30 / 9点30 / 9点半 / 中午12点
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/, (m) => (time = `${pad(Number(m[1]))}:${m[2]}`));
  take(/(?:^|\s)(\d{1,2})点(半|\d{1,2})?(?=\s|$)/, (m) => {
    const h = Number(m[1]);
    time = `${pad(h)}:${m[2] === "半" ? "30" : pad(Number(m[2] || 0))}`;
  });

  take(/(?:^|\s)每个?工作日(?=\s|$)/, () => (repeat = "every weekday"));
  take(/(?:^|\s)每个?天(?=\s|$)/, () => (repeat = "every day"));
  take(/(?:^|\s)每个?周(?=\s|$)/, () => (repeat = "every week"));
  take(/(?:^|\s)每个?月(?=\s|$)/, () => (repeat = "every month"));
  take(/(?:^|\s)每个?年(?=\s|$)/, () => (repeat = "every year"));
  take(/(?:^|\s)每(\d+)(天|周|个月|年)(?=\s|$)/, (m) => {
    const unit = { 天: "day", 周: "week", 个月: "month", 年: "year" }[m[2]];
    repeat = `every ${m[1]} ${unit}s`;
  });

  take(/(?:^|\s)(重要|重要且紧急)(?=\s|$)/, (m) => {
    important = true;
    if (m[1] === "重要且紧急") urgent = true;
  });
  take(/(?:^|\s)紧急(?=\s|$)/, () => (urgent = true));

  return { title: title.trim(), due, time, repeat, important, urgent };
}

/** 根据重复规则计算下一次日期：从原日期推进一个周期，若仍早于今天则继续推进到未来 */
export function nextOccurrence(rule: string, from: string, now: string = today()): string | null {
  const base = parseDate(from) || parseDate(now)!;
  const n = parseDate(now)!;
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return fmtDate(addDays(base, 1));
  const n2 = Number(m[1] || 1);
  const step = (d: Date) => {
    switch (m[2]) {
      case "day":
        return addDays(d, n2);
      case "weekday": {
        const r = addDays(d, 1);
        if (r.getDay() === 0) return addDays(r, 1);
        if (r.getDay() === 6) return addDays(r, 2);
        return r;
      }
      case "week":
        return addDays(d, 7 * n2);
      case "month": {
        const r = new Date(d.getTime());
        r.setMonth(r.getMonth() + n2);
        return r;
      }
      case "year":
        const r = new Date(d.getTime());
        r.setFullYear(r.getFullYear() + n2);
        return r;
    }
  };
  // 下一期总是基于原日期推进一个周期；若仍不晚于今天（过期很久才完成），继续推进到未来
  let next = step(base);
  let guard = 0;
  while (next <= n && guard++ < 1000) next = step(next);
  return fmtDate(next);
}

export function humanRepeat(rule: string | null): string {
  if (!rule) return "";
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return rule;
  const n = m[1] && m[1] !== "1" ? m[1] : "";
  const unit = { day: "天", weekday: "个工作日", week: "周", month: "个月", year: "年" }[m[2]];
  return `每${n}${unit}`;
}
