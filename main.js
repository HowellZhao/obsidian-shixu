/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	// The require scope
/******/ 	var __webpack_require__ = {};
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  "default": () => (/* binding */ ShixuPlugin)
});

;// CONCATENATED MODULE: external "obsidian"
const external_obsidian_namespaceObject = require("obsidian");
;// CONCATENATED MODULE: ./work/_transpiled/dates.js
// 日期与智能自然语言解析（支持中英文混排、无空格前置日期/时间/重复、#标签、月末钳制、时区安全）

function pad(n) {
  return n < 10 ? "0" + n : String(n);
}
function fmtDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseDate(s) {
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
function today() {
  return fmtDate(new Date());
}
function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** 按日历天数计算 b - a（使用 UTC 消除夏令时误差） */
function diffDays(aStr, bStr) {
  const a = parseDate(aStr);
  const b = parseDate(bStr);
  if (!a || !b) return 0;
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86400000);
}

/** 按月增加并钳制月末（1/31 + 1月 → 2/28，避免溢出到 3/3） */
function addMonthsClamped(d, months) {
  const firstOfTarget = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  return new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), Math.min(d.getDate(), lastDay));
}
const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 今天 / 明天 / 后天 / 昨天 / 前天 / 周X / M/D 周X */
function humanDate(dateStr, now = today()) {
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
function overdueDays(dateStr, now = today()) {
  if (!dateStr) return 0;
  const diff = diffDays(dateStr, now);
  return diff > 0 ? diff : 0;
}
const CN_NUM = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 0,
  天: 0
};

/**
 * 旗舰级中文自然语言智能解析：
 * - 日期：今天 / 明天 / 后天 / 大后天 / 周末 / 月底 / 本周五 / 周五 / 下周一 / 12/9 / 12月9日 / 2026-12-09（支持前置无空格，如“明天下午3点评审”）
 * - 时间：9:30 / 09:30 / 9点 / 9点半 / 上午9点 / 下午3点半 / 晚上8点15分
 * - 重复：每天 / 每个工作日 / 工作日 / 每周 / 每月 / 每年 / 每2天 / 每2周 / 每3个月 / 每2年
 * - 优先级：重要 / 紧急 / 重要且紧急 / 紧急且重要 / !!
 * - 标签：#项目 #化学 #复盘
 */
function parseSmartInput(raw, now = today()) {
  let title = raw.trim();
  let due = null;
  let time = null;
  let repeat = null;
  let important = false;
  let urgent = false;
  const tags = [];
  const t = parseDate(now) || new Date();
  const take = (re, fn) => {
    const m = re.exec(title);
    if (m) {
      const ok = fn(m);
      if (ok === false) return;
      title = (title.slice(0, m.index) + " " + title.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    }
  };

  // 1. 提取 #标签（支持中英文、数字、下划线、斜杠、连字符）
  title = title.replace(/(?:^|\s)#([\u4e00-\u9fa5a-zA-Z0-9_/-]{1,24})(?=\s|$)/g, (_, tag) => {
    if (!tags.includes(tag)) tags.push(tag);
    return " ";
  }).replace(/\s+/g, " ").trim();

  // 2. 重复识别（放前面，支持“每天早上8点吃药”连写）
  take(/(?:^每个?工作日|(?:\s)每个?工作日(?=\s|$)|(?:^|\s)工作日(?=\s|$))/, () => {
    repeat = "every weekday";
  });
  take(/(?:^每(\d+)(天|周|个月|月|年)|(?:\s)每(\d+)(天|周|个月|月|年)(?=\s|$))/, m => {
    const num = Number(m[1] || m[3]);
    const u = m[2] || m[4];
    if (num <= 0) return false;
    const unitMap = {
      天: "day",
      周: "week",
      个月: "month",
      月: "month",
      年: "year"
    };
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
  take(/(?:^下(?:周|星期)([一二三四五六日天])|(?:\s)下(?:周|星期)([一二三四五六日天])(?=\s|$))/, m => {
    const ch = m[1] || m[2];
    const target = CN_NUM[ch];
    const cur = t.getDay();
    const add = (target - cur + 7) % 7;
    due = fmtDate(addDays(t, add === 0 ? 7 : add + 7));
  });
  take(/(?:^(?:本)?(?:周|星期)([一二三四五六日天])|(?:\s)(?:本)?(?:周|星期)([一二三四五六日天])(?=\s|$))/, m => {
    const ch = m[1] || m[2];
    const target = CN_NUM[ch];
    const cur = t.getDay();
    const add = (target - cur + 7) % 7;
    due = fmtDate(addDays(t, add));
  });
  take(/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/, m => {
    const candidate = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    if (!parseDate(candidate)) return false;
    due = candidate;
  });
  take(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/, m => {
    const mo = Number(m[1]);
    const da = Number(m[2]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    const d = new Date(t.getFullYear(), mo - 1, da);
    if (d.getMonth() !== mo - 1 || d.getDate() !== da) return false;
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });
  take(/(?:^(\d{1,2})月(\d{1,2})[日号]|(?:\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$))/, m => {
    const mo = Number(m[1] || m[3]);
    const da = Number(m[2] || m[4]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    const d = new Date(t.getFullYear(), mo - 1, da);
    if (d.getMonth() !== mo - 1 || d.getDate() !== da) return false;
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });

  // 4. 时间识别（支持前置无空格连写如“下午3点半开会”及独立时间如“9:30”）
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/, m => {
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return false;
    time = `${pad(h)}:${pad(mi)}`;
  });
  take(/(?:^(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?|(?:\s)(凌晨|早上|上午|中午|下午|傍晚|晚上)?(\d{1,2})点(半|(\d{1,2})分?)?(?=\s|$))/, m => {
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
  const finalTitle = title.trim() || raw.trim();
  return {
    title: finalTitle,
    due,
    time,
    repeat,
    important,
    urgent,
    tags
  };
}

/** 根据重复规则计算下一次日期：从原日期按周期推进并钳制月末，若仍不晚于今天则推进到未来 */
function nextOccurrence(rule, from, now = today()) {
  const base = parseDate(from) || parseDate(now);
  const n = parseDate(now);
  if (!base || !n) return null;
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return fmtDate(addDays(base, 1));
  const n2 = Math.max(1, Number(m[1] || 1));
  const stepAt = k => {
    switch (m[2]) {
      case "day":
        return addDays(base, n2 * k);
      case "weekday":
        {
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
function humanRepeat(rule) {
  if (!rule) return "";
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return rule;
  const n = m[1] && m[1] !== "1" ? m[1] : "";
  const unit = {
    day: "天",
    weekday: "个工作日",
    week: "周",
    month: "个月",
    year: "年"
  };
  if (!n && m[2] === "month") return "每月";
  if (!n && m[2] === "weekday") return "每个工作日";
  return `每${n}${unit[m[2]]}`;
}
;// CONCATENATED MODULE: ./work/_transpiled/stats.js
// 统计与复盘仪表盘 v3.2：KPI 四联卡（含周环比与近30天日均）+ 14/30天趋势切换 + 四象限分布 + 清单进度 + 本周已完成流水 + 一键复制日报/周报/月报 + 历史归档


function buildDailyMarkdownReport(store) {
  const now = today();
  const nowDate = parseDate(now);
  const tomorrow = fmtDate(addDays(nowDate, 1));
  const doneToday = [];
  const openToday = [];
  const nextTomorrow = [];
  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === "x" && t.completedAt === now) doneToday.push({
        list: l.name,
        t
      });else if (t.status === " " && t.due && t.due <= now) openToday.push({
        list: l.name,
        t
      });else if (t.status === " " && t.due === tomorrow) nextTomorrow.push({
        list: l.name,
        t
      });
    }
  }
  const lines = [`## 工作日报 · ${now} ${WEEKDAYS[nowDate.getDay()]}`, "", `- **今日完成**：${doneToday.length} 项 | **待跟进**：${openToday.length} 项`, "", "### ✅ 今日已完成"];
  if (!doneToday.length) lines.push("- （暂无）");else for (const x of doneToday) lines.push(`- [x] [${x.list}] ${x.t.title}`);
  lines.push("", "### 🔄 待跟进 / 进行中");
  if (!openToday.length) lines.push("- （今日计划已全部清零）");else {
    for (const x of openToday) {
      const flag = x.t.important && x.t.urgent ? "（重要且紧急）" : x.t.important ? "（重要）" : "";
      lines.push(`- [ ] [${x.list}] ${x.t.title}${flag}`);
    }
  }
  lines.push("", `### 📅 明日计划（${tomorrow}）`);
  if (!nextTomorrow.length) lines.push("- （暂无排期）");else for (const x of nextTomorrow) lines.push(`- [ ] [${x.list}] ${x.t.title}${x.t.time ? ` ${x.t.time}` : ""}`);
  return lines.join("\n");
}
function buildWeeklyMarkdownReport(store) {
  const now = today();
  const nowDate = parseDate(now);
  const weekStartDate = addDays(nowDate, -((nowDate.getDay() + 6) % 7));
  const weekStart = fmtDate(weekStartDate);
  const weekEnd = fmtDate(addDays(weekStartDate, 6));
  const nextWeekEnd = fmtDate(addDays(weekStartDate, 13));
  const doneByList = new Map();
  const nextWeekPlan = [];
  let totalDone = 0;
  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === "x" && t.completedAt && t.completedAt >= weekStart && t.completedAt <= weekEnd) {
        if (!doneByList.has(l.name)) doneByList.set(l.name, []);
        doneByList.get(l.name).push(t);
        totalDone++;
      } else if (t.status === " " && t.due && t.due > weekEnd && t.due <= nextWeekEnd) {
        nextWeekPlan.push({
          list: l.name,
          t
        });
      }
    }
  }
  const lines = [`## 工作周报 · ${weekStart} ~ ${weekEnd}`, "", `- **本周完成**：${totalDone} 项 | **下周排期**：${nextWeekPlan.length} 项`, "", "### ✅ 本周已完成"];
  if (!totalDone) {
    lines.push("- （本周暂无已完成记录）");
  } else {
    for (const [listName, items] of doneByList.entries()) {
      lines.push(`- **${listName}**（${items.length} 项）`);
      for (const t of items) lines.push(`  - [x] ${t.title}（${t.completedAt}）`);
    }
  }
  lines.push("", "### 📅 下周重点计划");
  if (!nextWeekPlan.length) lines.push("- （暂无排期）");else for (const x of nextWeekPlan) lines.push(`- [ ] [${x.list}] ${x.t.title}（${x.t.due}）`);
  return lines.join("\n");
}
function buildMonthlyMarkdownReport(store, year, monthIndex) {
  const prefix = `${year}-${pad(monthIndex + 1)}-`;
  const doneByList = new Map();
  const activeDates = new Set();
  let totalDone = 0;
  for (const l of store.lists) {
    for (const t of l.tasks) {
      const ref = t.status === "x" ? t.completedAt || t.due : null;
      if (ref && ref.startsWith(prefix)) {
        if (!doneByList.has(l.name)) doneByList.set(l.name, []);
        doneByList.get(l.name).push(t);
        activeDates.add(ref);
        totalDone++;
      }
    }
  }
  const lines = [`## 工作月报 · ${year}年${monthIndex + 1}月`, "", `- **本月完成**：${totalDone} 项 | **活跃天数**：${activeDates.size} 天`, "", "### ✅ 本月完成清单"];
  if (!totalDone) {
    lines.push("- （本月暂无已完成记录）");
  } else {
    for (const [listName, items] of doneByList.entries()) {
      items.sort((a, b) => (a.completedAt || a.due || "").localeCompare(b.completedAt || b.due || ""));
      lines.push(`- **${listName}**（${items.length} 项）`);
      for (const t of items) {
        lines.push(`  - [x] ${t.title}（${t.completedAt || t.due || ""}）`);
      }
    }
  }
  return lines.join("\n");
}
function renderStatsView(board, store, opts) {
  board.classList.add("sx-stats-board");
  const wrap = board.createDiv("sx-stats");
  wrap.dataset.scrollKey = "stats:main";
  const trendDays = opts?.trendDays === 30 ? 30 : 14;
  const now = today();
  const nowDate = parseDate(now);
  const weekStartDate = addDays(nowDate, -((nowDate.getDay() + 6) % 7));
  const weekStart = fmtDate(weekStartDate);
  const lastWeekStart = fmtDate(addDays(weekStartDate, -7));
  const lastWeekEnd = fmtDate(addDays(weekStartDate, -1));
  const cutoff30 = fmtDate(addDays(nowDate, -29));
  let totalOpen = 0;
  let totalDone = 0;
  let doneToday = 0;
  let doneThisWeek = 0;
  let doneLastWeek = 0;
  let doneLast30 = 0;
  let openToday = 0;
  let overdueCount = 0;
  const doneByDay = new Map();
  const recentDoneByDay = new Map();
  const quadCounts = [0, 0, 0, 0];
  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === " ") {
        totalOpen++;
        if (t.due && t.due <= now) openToday++;
        if (t.postponed > 0 || overdueDays(t.due, now) > 0) overdueCount++;
        if (t.important && t.urgent) quadCounts[0]++;else if (t.important) quadCounts[1]++;else if (t.urgent) quadCounts[2]++;else quadCounts[3]++;
      } else if (t.status === "x") {
        totalDone++;
        if (t.completedAt) {
          doneByDay.set(t.completedAt, (doneByDay.get(t.completedAt) || 0) + 1);
          if (t.completedAt === now) doneToday++;
          if (t.completedAt >= cutoff30 && t.completedAt <= now) doneLast30++;
          if (t.completedAt >= weekStart && t.completedAt <= now) {
            doneThisWeek++;
            if (!recentDoneByDay.has(t.completedAt)) recentDoneByDay.set(t.completedAt, []);
            recentDoneByDay.get(t.completedAt).push({
              list: l.name,
              task: t
            });
          } else if (t.completedAt >= lastWeekStart && t.completedAt <= lastWeekEnd) {
            doneLastWeek++;
          }
        }
      }
    }
  }
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dStr = fmtDate(addDays(nowDate, -i));
    if ((doneByDay.get(dStr) || 0) > 0) streak++;else if (i === 0) continue;else break;
  }
  const topBar = wrap.createDiv("sx-stats-top");
  const intro = topBar.createDiv("sx-stats-intro");
  intro.createDiv("sx-stats-heading").setText("个人效率复盘");
  intro.createDiv("sx-stats-sub").setText(`${now} ${WEEKDAYS[nowDate.getDay()]} · 近30天日均 ${(doneLast30 / 30).toFixed(1)} 项 · 累计完成 ${totalDone} 项`);
  const topBtns = topBar.createDiv("sx-stats-actions");
  const copyDay = topBtns.createEl("button", {
    cls: "sx-btn"
  });
  (0,external_obsidian_namespaceObject.setIcon)(copyDay.createSpan("sx-btn-ic"), "copy");
  copyDay.createSpan().setText("复制日报");
  copyDay.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(buildDailyMarkdownReport(store));
      new external_obsidian_namespaceObject.Notice("今日日报已复制到剪贴板");
    } catch {
      new external_obsidian_namespaceObject.Notice("已生成日报");
    }
  });
  const copyWeek = topBtns.createEl("button", {
    cls: "sx-btn-primary"
  });
  (0,external_obsidian_namespaceObject.setIcon)(copyWeek.createSpan("sx-btn-ic"), "copy");
  copyWeek.createSpan().setText("复制周报");
  copyWeek.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(buildWeeklyMarkdownReport(store));
      new external_obsidian_namespaceObject.Notice("本周周报已复制到剪贴板");
    } catch {
      new external_obsidian_namespaceObject.Notice("已生成周报");
    }
  });
  const kpiGrid = wrap.createDiv("sx-kpi-grid");
  const todayTotal = doneToday + openToday;
  const todayRate = todayTotal ? Math.round(doneToday / todayTotal * 100) : 0;
  const weekDiff = doneThisWeek - doneLastWeek;
  const weekSub = doneLastWeek > 0 ? `较上周 ${weekDiff > 0 ? `+${weekDiff}` : weekDiff === 0 ? "持平" : `${weekDiff}`} · 近30天 ${doneLast30} 项` : `近30天完成 ${doneLast30} 项 · 日均 ${(doneLast30 / 30).toFixed(1)}`;
  const mkKpi = (label, value, sub, icon, tone) => {
    const card = kpiGrid.createDiv(`sx-kpi-card is-${tone}`);
    const head = card.createDiv("sx-kpi-head");
    head.createSpan("sx-kpi-label").setText(label);
    (0,external_obsidian_namespaceObject.setIcon)(head.createSpan("sx-kpi-ic"), icon);
    card.createDiv("sx-kpi-val").setText(value);
    card.createDiv("sx-kpi-sub").setText(sub);
  };
  mkKpi("今日完成", `${doneToday}`, `完成率 ${todayRate}% · 剩余 ${openToday} 项`, "check-circle-2", "green");
  mkKpi("本周完成", `${doneThisWeek}`, weekSub, "calendar-days", "purple");
  mkKpi("连续打卡", `${streak} 天`, streak > 0 ? "保持稳定推进节奏" : "完成今日首项即可点亮", "flame", "orange");
  mkKpi("当前待办", `${totalOpen}`, overdueCount > 0 ? `其中 ${overdueCount} 项已顺延` : "排期健康无积压", "inbox", "blue");
  const midGrid = wrap.createDiv("sx-stats-grid");
  const trendCard = midGrid.createDiv("sx-stats-card");
  const trendHead = trendCard.createDiv("sx-stats-card-head");
  trendHead.createDiv("sx-stats-card-title").setText(`近 ${trendDays} 天完成趋势`);
  if (opts?.onChangeTrendDays) {
    const seg = trendHead.createDiv("sx-seg-group sx-stats-range-seg");
    for (const d of [14, 30]) {
      const b = seg.createEl("button", {
        cls: "sx-seg-btn" + (trendDays === d ? " is-on" : ""),
        text: `${d}天`
      });
      b.addEventListener("click", () => opts.onChangeTrendDays?.(d));
    }
  }
  const daysArr = [];
  let maxDay = 1;
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = addDays(nowDate, -i);
    const ds = fmtDate(d);
    const c = doneByDay.get(ds) || 0;
    if (c > maxDay) maxDay = c;
    const showLbl = trendDays === 14 || i % 5 === 0 || i === 0;
    daysArr.push({
      date: ds,
      label: showLbl ? `${d.getMonth() + 1}/${d.getDate()}` : "",
      count: c
    });
  }
  const chartBox = trendCard.createDiv("sx-bar-chart" + (trendDays === 30 ? " is-dense" : ""));
  for (const item of daysArr) {
    const col = chartBox.createDiv("sx-bar-col" + (item.date === now ? " is-today" : ""));
    col.title = `${item.date}：完成 ${item.count} 项`;
    const val = col.createDiv("sx-bar-val");
    if (item.count > 0 && (trendDays === 14 || item.count >= maxDay * 0.6)) val.setText(String(item.count));
    const track = col.createDiv("sx-bar-track");
    const fill = track.createDiv("sx-bar-fill");
    fill.style.height = item.count > 0 ? `${Math.max(10, Math.round(item.count / maxDay * 100))}%` : "4px";
    if (item.count === 0) fill.classList.add("is-zero");
    col.createDiv("sx-bar-lbl").setText(item.label);
  }
  const quadCard = midGrid.createDiv("sx-stats-card");
  quadCard.createDiv("sx-stats-card-title").setText("待办四象限分布");
  const quadMeta = [{
    name: "Ⅰ 重要且紧急",
    count: quadCounts[0],
    color: "#e11d48"
  }, {
    name: "Ⅱ 重要不紧急",
    count: quadCounts[1],
    color: "#d97706"
  }, {
    name: "Ⅲ 紧急不重要",
    count: quadCounts[2],
    color: "#2563eb"
  }, {
    name: "Ⅳ 不重要不紧急",
    count: quadCounts[3],
    color: "#94a3b8"
  }];
  const quadTotal = quadCounts.reduce((a, b) => a + b, 0) || 1;
  const stackBar = quadCard.createDiv("sx-stack-bar");
  for (const q of quadMeta) {
    if (!q.count) continue;
    const seg = stackBar.createDiv("sx-stack-seg");
    seg.style.width = `${q.count / quadTotal * 100}%`;
    seg.style.background = q.color;
    seg.title = `${q.name}：${q.count} 项`;
  }
  const quadList = quadCard.createDiv("sx-quad-stat-list");
  for (const q of quadMeta) {
    const pct = totalOpen ? Math.round(q.count / totalOpen * 100) : 0;
    const row = quadList.createDiv("sx-quad-stat-row");
    const dot = row.createSpan("sx-quad-stat-dot");
    dot.style.background = q.color;
    row.createSpan("sx-quad-stat-name").setText(q.name);
    row.createSpan("sx-quad-stat-val").setText(`${q.count} 项 (${pct}%)`);
  }
  const listCard = wrap.createDiv("sx-stats-card");
  listCard.createDiv("sx-stats-card-title").setText("各清单进展一览");
  const listRows = listCard.createDiv("sx-list-stat-rows");
  for (const l of store.lists) {
    const open = l.tasks.filter(t => t.status === " ").length;
    const done = l.tasks.filter(t => t.status === "x").length;
    const done30 = l.tasks.filter(t => t.status === "x" && t.completedAt && t.completedAt >= cutoff30).length;
    const total = open + done30;
    const pct = total ? Math.round(done30 / total * 100) : done > 0 ? 100 : 0;
    const r = listRows.createDiv("sx-list-stat-row");
    const left = r.createDiv("sx-list-stat-left");
    const ic = left.createSpan("sx-list-ic c-" + store.colorOf(l.name));
    (0,external_obsidian_namespaceObject.setIcon)(ic, store.iconOf(l.name));
    left.createSpan("sx-list-stat-name").setText(l.name);
    const track = r.createDiv("sx-list-stat-track");
    const fill = track.createDiv("sx-list-stat-fill c-" + store.colorOf(l.name));
    fill.style.width = `${pct}%`;
    r.createSpan("sx-list-stat-meta").setText(`待办 ${open} · 近30天 ${done30} · 累计 ${done}`);
  }

  // 本周已完成事项时间流水
  const logCard = wrap.createDiv("sx-stats-card");
  logCard.createDiv("sx-stats-card-title").setText("本周已完成流水");
  const sortedDays = [...recentDoneByDay.keys()].sort((a, b) => b.localeCompare(a));
  if (!sortedDays.length) {
    logCard.createDiv("sx-empty sx-empty-compact").setText("本周暂无已完成事项");
  } else {
    const logWrap = logCard.createDiv("sx-done-log");
    for (const dStr of sortedDays) {
      const dObj = parseDate(dStr);
      const dayBlock = logWrap.createDiv("sx-done-log-day");
      dayBlock.createDiv("sx-done-log-date").setText(`${dStr.slice(5)} ${dObj ? WEEKDAYS[dObj.getDay()] : ""}`);
      const itemsBox = dayBlock.createDiv("sx-done-log-items");
      for (const it of recentDoneByDay.get(dStr)) {
        const row = itemsBox.createDiv("sx-done-log-row");
        row.createSpan("sx-done-log-check c-" + store.colorOf(it.list)).setText("✓");
        row.createSpan("sx-done-log-title").setText(it.task.title);
      }
    }
  }
}
;// CONCATENATED MODULE: ./work/_transpiled/store.js
// 数据层：Markdown ↔ 任务树，稳定运行时 UID、YAML Frontmatter 无损保留、#标签、清单图标与主题色、手动拖拽排序、批量操作与撤销栈


const FIELD_RE = /\[(重要|紧急)::\s*(是|true|yes|1)\]/g;
const POSTPONE_RE = /\[顺延::\s*(\d+)\]/;
let _uidSeq = 1;
function nextUid() {
  return `sx_${_uidSeq++}`;
}
function blankNode() {
  return {
    title: "",
    status: " ",
    due: null,
    time: null,
    repeat: null,
    important: false,
    urgent: false,
    completedAt: null,
    postponed: 0,
    tags: [],
    note: [],
    children: [],
    id: nextUid()
  };
}

/** 从文本顶部拆分 YAML Frontmatter 与正文 */
function splitFrontmatter(text) {
  const m = /^(---\r?\n[\s\S]*?\r?\n---\r?\n?)/.exec(text);
  if (!m) return {
    frontmatter: "",
    body: text
  };
  return {
    frontmatter: m[1],
    body: text.slice(m[1].length)
  };
}

/** 解析 `- [ ] 标题 #标签 📅 2026-12-05 ⏰ 09:30 🔁 every month [重要::是] ✅ 2026-12-05` */
function parseTaskLine(line) {
  const m = /^(\s*)-\s?(?:\[([ xX-])\]\s?)?(.*)$/.exec(line);
  if (!m) return null;
  const node = blankNode();
  const st = m[2] || " ";
  node.status = st === "x" || st === "X" ? "x" : st === "-" ? "-" : " ";
  let rest = m[3];
  FIELD_RE.lastIndex = 0;
  let fm;
  const fields = {};
  while (fm = FIELD_RE.exec(rest)) {
    fields[fm[1]] = true;
  }
  rest = rest.replace(FIELD_RE, "");
  node.important = !!fields["重要"];
  node.urgent = !!fields["紧急"];
  const pm = POSTPONE_RE.exec(rest);
  if (pm) {
    node.postponed = Number(pm[1]) || 0;
    rest = rest.replace(pm[0], "");
  }
  const dm = /📅\s*(\d{4}-\d{1,2}-\d{1,2})/.exec(rest);
  if (dm) {
    const p = dm[1].split("-");
    node.due = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
    rest = rest.replace(dm[0], "");
  }
  const tm = /⏰\s*(\d{1,2}:\d{2})/.exec(rest);
  if (tm) {
    node.time = tm[1].padStart(5, "0");
    rest = rest.replace(tm[0], "");
  }
  const rmStd = /🔁\s*(every\s+(?:\d+\s+)?(?:day|weekday|week|month|year)s?)\b/i.exec(rest);
  if (rmStd) {
    node.repeat = rmStd[1].trim().toLowerCase();
    rest = rest.replace(rmStd[0], "");
  } else {
    const rmFallback = /🔁\s*([^📅⏰✅❌\[]+)/.exec(rest);
    if (rmFallback) {
      node.repeat = rmFallback[1].trim();
      rest = rest.replace(rmFallback[0], "");
    }
  }
  const cm = /✅\s*(\d{4}-\d{1,2}-\d{1,2})/.exec(rest);
  if (cm) {
    const p = cm[1].split("-");
    node.completedAt = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
    rest = rest.replace(cm[0], "");
  }
  const fm2 = /❌\s*(\d{4}-\d{1,2}-\d{1,2})/.exec(rest);
  if (fm2) {
    const p = fm2[1].split("-");
    node.completedAt = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
    rest = rest.replace(fm2[0], "");
  }

  // 解析原生 Obsidian #标签（空格或行首触发，不影响 [[笔记#章节]]）
  const tags = [];
  rest = rest.replace(/(?:^|\s)#([\u4e00-\u9fa5a-zA-Z0-9_/-]{1,24})(?=\s|$)/g, (_, tag) => {
    if (!tags.includes(tag)) tags.push(tag);
    return " ";
  });
  node.tags = tags;
  node.title = rest.replace(/\s+/g, " ").trim();
  return node;
}
function serializeTask(t, indent = 0) {
  const pad = "  ".repeat(indent);
  let s = `${pad}- [${t.status}] ${t.title}`;
  if (t.tags && t.tags.length) {
    for (const tag of t.tags) s += ` #${tag}`;
  }
  if (t.due) s += ` 📅 ${t.due}`;
  if (t.time) s += ` ⏰ ${t.time}`;
  if (t.repeat) s += ` 🔁 ${t.repeat}`;
  if (t.important) s += " [重要::是]";
  if (t.urgent) s += " [紧急::是]";
  if (t.postponed > 0) s += ` [顺延::${t.postponed}]`;
  if (t.completedAt) s += ` ${t.status === "-" ? "❌" : "✅"} ${t.completedAt}`;
  const lines = [s];
  for (const n of t.note) lines.push(`${pad}  > ${n}`);
  for (const c of t.children) lines.push(serializeTask(c, indent + 1));
  return lines.join("\n");
}
function parseMarkdown(text, idPrefix) {
  const roots = [];
  const stack = [];
  let last = null;
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      last = null;
      continue;
    }
    const leadingMatch = /^[\t ]*/.exec(rawLine);
    const indent = leadingMatch[0].replace(/\t/g, "  ").length;
    if (/^\s*>\s?/.test(rawLine)) {
      if (last) last.node.note.push(rawLine.replace(/^\s*>\s?/, ""));
      continue;
    }
    const node = parseTaskLine(rawLine);
    if (!node) {
      last = null;
      continue;
    }
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);else roots.push(node);
    stack.push({
      node,
      indent
    });
    last = {
      node,
      indent
    };
  }
  if (idPrefix !== undefined) {
    let i = 0;
    const walk = n => {
      n.id = idPrefix + i++;
      n.children.forEach(walk);
    };
    roots.forEach(walk);
  }
  return roots;
}
function serializeTasks(tasks) {
  if (!tasks.length) return "";
  return tasks.map(t => serializeTask(t)).join("\n") + "\n";
}
function walkTasks(tasks, fn, parent = null) {
  for (const t of tasks) {
    fn(t, parent);
    walkTasks(t.children, fn, t);
  }
}
function findTask(tasks, id) {
  let found = null;
  walkTasks(tasks, t => {
    if (t.id === id) found = t;
  });
  return found;
}
function removeTask(tasks, id) {
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id) {
      tasks.splice(i, 1);
      return true;
    }
    if (removeTask(tasks[i].children, id)) return true;
  }
  return false;
}
function detachTask(tasks, id) {
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id) {
      return tasks.splice(i, 1)[0];
    }
    const sub = detachTask(tasks[i].children, id);
    if (sub) return sub;
  }
  return null;
}
function findSiblingsOf(tasks, target) {
  for (const t of tasks) {
    if (t === target) return tasks;
    const r = findSiblingsOf(t.children, target);
    if (r) return r;
  }
  return null;
}
const DEFAULT_LIST_ORDER = ["项目", "事业", "passion项目", "精进", "desert", "free", "投资计划", "家庭生活"];
const DEFAULT_SETTINGS = {
  folder: "时序/事项",
  memoFolder: "时序/备忘录",
  defaultSection: "day",
  hideDone: false,
  hideDoneByView: {
    tasks: true,
    plan: true,
    month: false
  },
  sortMode: "smart",
  autoPostpone: true,
  listOrder: DEFAULT_LIST_ORDER,
  listColors: {},
  listIcons: {},
  boardLayout: "list",
  daySpan: 3
};
function priorityOf(t) {
  return (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
}
function smartSort(rows, mode = "smart") {
  if (mode === "manual") {
    return [...rows].sort((a, b) => {
      const sa = a.task.status === " " ? 0 : 1;
      const sb = b.task.status === " " ? 0 : 1;
      return sa - sb;
    });
  }
  return [...rows].sort((a, b) => {
    const ta = a.task,
      tb = b.task;
    const sa = ta.status === " " ? 0 : 1,
      sb = tb.status === " " ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const da = ta.due || "9999-12-31",
      db = tb.due || "9999-12-31";
    const pa = priorityOf(ta),
      pb = priorityOf(tb);
    if (mode === "time") {
      if (da !== db) return da.localeCompare(db);
      if (pa !== pb) return pb - pa;
    } else {
      if (pa !== pb) return pb - pa;
      if (da !== db) return da.localeCompare(db);
    }
    return (ta.time || "99:99").localeCompare(tb.time || "99:99");
  });
}

/** 12 色精致清单主题调色板（仿时光序） */
const PALETTE = ["blue", "green", "purple", "orange", "teal", "rose", "indigo", "amber", "pink", "sky", "emerald", "slate"];

/** 16 个精选清单图标（仿时光序分类图标） */
const LIST_ICONS = [{
  id: "folder",
  label: "文件夹"
}, {
  id: "briefcase",
  label: "工作"
}, {
  id: "rocket",
  label: "项目"
}, {
  id: "target",
  label: "目标"
}, {
  id: "book-open",
  label: "学习"
}, {
  id: "home",
  label: "家庭"
}, {
  id: "trending-up",
  label: "投资"
}, {
  id: "flame",
  label: "热爱"
}, {
  id: "heart",
  label: "健康"
}, {
  id: "star",
  label: "收藏"
}, {
  id: "compass",
  label: "探索"
}, {
  id: "zap",
  label: "灵感"
}, {
  id: "coffee",
  label: "生活"
}, {
  id: "globe",
  label: "出行"
}, {
  id: "award",
  label: "成就"
}, {
  id: "layers",
  label: "通用"
}];
const FAKE_REPEAT_NAMES = new Set(["每天", "工作日", "每个工作日", "每周", "每月", "每年", "自定义"]);
class TaskStore extends external_obsidian_namespaceObject.Events {
  lists = [];
  saveSettings = async () => {};
  undoStack = [];
  selfWriteTimestamps = new Map();
  constructor(app, getSettings) {
    super();
    this.app = app;
    this.getSettings = getSettings;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get lastUndoLabel() {
    return this.undoStack.length ? this.undoStack[this.undoStack.length - 1].label : "";
  }
  allTags() {
    const map = new Map();
    for (const l of this.lists) {
      for (const t of l.tasks) {
        if (t.status !== " ") continue;
        for (const tag of t.tags || []) {
          map.set(tag, (map.get(tag) || 0) + 1);
        }
      }
    }
    return [...map.entries()].map(([tag, count]) => ({
      tag,
      count
    })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh"));
  }
  isSelfWrite(path) {
    const ts = this.selfWriteTimestamps.get((0,external_obsidian_namespaceObject.normalizePath)(path));
    if (!ts) return false;
    if (Date.now() - ts < 1200) return true;
    this.selfWriteTimestamps.delete((0,external_obsidian_namespaceObject.normalizePath)(path));
    return false;
  }
  markSelfWrite(path) {
    this.selfWriteTimestamps.set((0,external_obsidian_namespaceObject.normalizePath)(path), Date.now());
  }
  formatListFile(list) {
    const pre = list.preamble ? list.preamble.trimEnd() + "\n\n" : "";
    return `${list.frontmatter}# ${list.name}\n\n${pre}` + serializeTasks(list.tasks);
  }
  pushUndo(label, lists) {
    const unique = [...new Set(lists)];
    const snapshots = unique.map(l => ({
      path: l.path,
      name: l.name,
      content: this.formatListFile(l)
    }));
    this.undoStack.push({
      label,
      snapshots
    });
    if (this.undoStack.length > 30) this.undoStack.shift();
  }
  async undo() {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    for (const snap of entry.snapshots) {
      this.markSelfWrite(snap.path);
      const file = this.app.vault.getAbstractFileByPath(snap.path);
      if (file instanceof external_obsidian_namespaceObject.TFile) await this.app.vault.modify(file, snap.content);else await this.app.vault.create(snap.path, snap.content);
    }
    await this.load(false);
    this.trigger("update");
    return entry.label;
  }
  colorOf(name) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    if (!s.listColors[name]) {
      const used = new Set(Object.values(s.listColors));
      s.listColors[name] = PALETTE.find(c => !used.has(c)) || PALETTE[Object.keys(s.listColors).length % PALETTE.length];
      void this.saveSettings();
    }
    return s.listColors[name];
  }
  iconOf(name) {
    const s = this.getSettings();
    if (s.listIcons && s.listIcons[name]) return s.listIcons[name];
    // 根据常见中文清单名给出自然默认图标
    if (/项目|工程|调试/.test(name)) return "rocket";
    if (/事业|工作|办公/.test(name)) return "briefcase";
    if (/学习|精进|阅读|书/.test(name)) return "book-open";
    if (/家庭|生活|家/.test(name)) return "home";
    if (/投资|理财|财务|股/.test(name)) return "trending-up";
    if (/passion|热爱|兴趣/i.test(name)) return "flame";
    if (/健康|运动|健身/.test(name)) return "heart";
    return "folder";
  }
  async setListAppearance(name, color, icon) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    if (!s.listIcons) s.listIcons = {};
    s.listColors[name] = color;
    s.listIcons[name] = icon;
    await this.saveSettings();
    this.trigger("update");
  }
  async setListColor(name, color) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    s.listColors[name] = color;
    await this.saveSettings();
    this.trigger("update");
  }
  sortLists(files) {
    const order = this.getSettings().listOrder || [];
    const idx = n => {
      const i = order.indexOf(n);
      return i < 0 ? 1000 : i;
    };
    return [...files].sort((a, b) => idx(a.basename) - idx(b.basename) || a.basename.localeCompare(b.basename, "zh"));
  }
  async moveList(name, delta) {
    const s = this.getSettings();
    const names = this.sortLists(this.app.vault.getMarkdownFiles().filter(f => f.parent?.path === this.folder)).map(f => f.basename);
    const orig = names.indexOf(name);
    if (orig < 0) return;
    const target = Math.max(0, Math.min(names.length - 1, orig + delta));
    if (target === orig) return;
    names.splice(orig, 1);
    names.splice(target, 0, name);
    s.listOrder = names;
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
  }
  async reorderList(fromName, toName) {
    if (fromName === toName) return;
    const s = this.getSettings();
    const names = this.sortLists(this.app.vault.getMarkdownFiles().filter(f => f.parent?.path === this.folder)).map(f => f.basename);
    const fromIdx = names.indexOf(fromName);
    const toIdx = names.indexOf(toName);
    if (fromIdx < 0 || toIdx < 0) return;
    names.splice(fromIdx, 1);
    names.splice(toIdx, 0, fromName);
    s.listOrder = names;
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
  }
  get folder() {
    return (0,external_obsidian_namespaceObject.normalizePath)(this.getSettings().folder || DEFAULT_SETTINGS.folder);
  }
  get memoFolder() {
    return (0,external_obsidian_namespaceObject.normalizePath)(this.getSettings().memoFolder || DEFAULT_SETTINGS.memoFolder);
  }
  async ensureFolder() {
    const path = this.folder;
    if (!(await this.app.vault.adapter.exists(path))) {
      await this.app.vault.createFolder(path).catch(() => {});
    }
    const files = this.app.vault.getMarkdownFiles().filter(f => f.parent?.path === path);
    if (files.length === 0) {
      const initPath = (0,external_obsidian_namespaceObject.normalizePath)(`${path}/收件箱.md`);
      this.markSelfWrite(initPath);
      await this.app.vault.create(initPath, "# 收件箱\n\n");
    }
  }
  async load(runAutoPostpone = true) {
    await this.ensureFolder();
    const files = this.sortLists(this.app.vault.getMarkdownFiles().filter(f => f.parent?.path === this.folder));
    const oldIdBySig = new Map();
    for (const l of this.lists) {
      walkTasks(l.tasks, t => {
        const sig = `${l.name}|${t.title}|${t.due || ""}|${t.status}`;
        if (!oldIdBySig.has(sig)) oldIdBySig.set(sig, t.id);
      });
    }
    const lists = [];
    for (const f of files) {
      let text = "";
      try {
        text = await this.app.vault.read(f);
      } catch {
        continue;
      }
      const {
        frontmatter,
        body: afterFm
      } = splitFrontmatter(text);
      const body = afterFm.replace(/^\s*#.*\r?\n?/, "");
      // 保留首个任务行之前的普通说明/二级标题，避免插件写入时误删用户笔记
      const bodyLines = body.split(/\r?\n/);
      const firstTaskIdx = bodyLines.findIndex(ln => /^\s*-\s?(?:\[[ xX-]\]\s?)?/.test(ln));
      const preamble = firstTaskIdx > 0 ? bodyLines.slice(0, firstTaskIdx).join("\n").trim() : firstTaskIdx < 0 ? body.trim() : "";
      const tasks = parseMarkdown(firstTaskIdx >= 0 ? bodyLines.slice(firstTaskIdx).join("\n") : "");
      walkTasks(tasks, t => {
        const sig = `${f.basename}|${t.title}|${t.due || ""}|${t.status}`;
        const prev = oldIdBySig.get(sig);
        if (prev) {
          t.id = prev;
          oldIdBySig.delete(sig);
        }
      });
      lists.push({
        name: f.basename,
        path: f.path,
        frontmatter,
        preamble,
        tasks
      });
    }
    this.lists = lists;
    const realNames = new Set(lists.map(l => l.name));
    const s = this.getSettings();
    if (s.listColors) {
      let cleaned = false;
      for (const k of Object.keys(s.listColors)) {
        if (FAKE_REPEAT_NAMES.has(k) && !realNames.has(k)) {
          delete s.listColors[k];
          cleaned = true;
        }
      }
      if (cleaned) void this.saveSettings();
    }
    if (runAutoPostpone && this.getSettings().autoPostpone !== false) {
      await this.applyAutoPostpone();
    }
  }
  async applyAutoPostpone() {
    const now = today();
    let totalCount = 0;
    for (const l of this.lists) {
      let changed = false;
      walkTasks(l.tasks, t => {
        if (t.status === " " && t.due && t.due < now) {
          const days = overdueDays(t.due, now);
          t.postponed = (t.postponed || 0) + days;
          t.due = now;
          changed = true;
          totalCount++;
        }
      });
      if (changed) await this.persist(l, false);
    }
    if (totalCount > 0) this.trigger("update");
    return totalCount;
  }
  async postponeAllOverdue() {
    const now = today();
    const affected = [];
    for (const l of this.lists) {
      let has = false;
      walkTasks(l.tasks, t => {
        if (t.status === " " && t.due && t.due < now) has = true;
      });
      if (has) affected.push(l);
    }
    if (!affected.length) return 0;
    this.pushUndo("全部过期事项顺延到今天", affected);
    let count = 0;
    for (const l of affected) {
      walkTasks(l.tasks, t => {
        if (t.status === " " && t.due && t.due < now) {
          const days = overdueDays(t.due, now);
          t.postponed = (t.postponed || 0) + days;
          t.due = now;
          count++;
        }
      });
      await this.persist(l, false);
    }
    this.trigger("update");
    return count;
  }
  list(name) {
    return this.lists.find(l => l.name === name);
  }
  find(id) {
    for (const l of this.lists) {
      const t = findTask(l.tasks, id);
      if (t) return {
        list: l,
        task: t
      };
    }
    return null;
  }
  async persist(list, emit = true) {
    const text = this.formatListFile(list);
    this.markSelfWrite(list.path);
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file instanceof external_obsidian_namespaceObject.TFile) await this.app.vault.modify(file, text);else await this.app.vault.create(list.path, text);
    if (emit) this.trigger("update");
  }
  async addList(name) {
    const safe = name.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safe) return false;
    const path = (0,external_obsidian_namespaceObject.normalizePath)(`${this.folder}/${safe}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return false;
    this.markSelfWrite(path);
    await this.app.vault.create(path, `# ${safe}\n\n`);
    this.colorOf(safe);
    const s = this.getSettings();
    s.listOrder = [...(s.listOrder || []).filter(n => n !== safe), safe];
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
    return true;
  }
  async deleteList(name) {
    const list = this.list(name);
    if (!list) return false;
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file) {
      this.markSelfWrite(list.path);
      await this.app.vault.delete(file);
    }
    const s = this.getSettings();
    s.listOrder = (s.listOrder || []).filter(n => n !== name);
    if (s.listColors?.[name]) delete s.listColors[name];
    if (s.listIcons?.[name]) delete s.listIcons[name];
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
    return true;
  }
  async renameList(oldName, newName) {
    const safe = newName.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safe || safe === oldName) return false;
    const list = this.list(oldName);
    if (!list) return false;
    const targetPath = (0,external_obsidian_namespaceObject.normalizePath)(`${this.folder}/${safe}.md`);
    if (this.app.vault.getAbstractFileByPath(targetPath)) return false;
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (!file) return false;
    const s = this.getSettings();
    if (s.listColors?.[oldName]) {
      s.listColors[safe] = s.listColors[oldName];
      delete s.listColors[oldName];
    }
    if (s.listIcons?.[oldName]) {
      s.listIcons[safe] = s.listIcons[oldName];
      delete s.listIcons[oldName];
    }
    s.listOrder = (s.listOrder || []).map(n => n === oldName ? safe : n);
    await this.saveSettings();
    this.markSelfWrite(list.path);
    this.markSelfWrite(targetPath);
    await this.app.fileManager.renameFile(file, targetPath);
    const f = this.app.vault.getAbstractFileByPath(targetPath);
    if (f instanceof external_obsidian_namespaceObject.TFile) {
      const content = await this.app.vault.read(f);
      await this.app.vault.modify(f, content.replace(/^#.*$/m, `# ${safe}`));
    }
    await this.load(false);
    this.trigger("update");
    return true;
  }
  async addTask(listName, input, parentId, defaults) {
    const list = this.list(listName);
    if (!list || !input.trim()) return null;
    const p = parseSmartInput(input);
    const mergedTags = [...new Set([...(defaults?.tags || []), ...p.tags])];
    const node = {
      ...blankNode(),
      title: p.title,
      due: p.due ?? defaults?.due ?? null,
      time: p.time ?? defaults?.time ?? null,
      repeat: p.repeat ?? defaults?.repeat ?? null,
      important: p.important || !!defaults?.important,
      urgent: p.urgent || !!defaults?.urgent,
      tags: mergedTags,
      note: defaults?.note ? [...defaults.note] : []
    };
    this.pushUndo(`添加「${node.title}」`, [list]);
    if (parentId) {
      const parent = findTask(list.tasks, parentId);
      if (parent) parent.children.push(node);else list.tasks.push(node);
    } else {
      list.tasks.push(node);
    }
    await this.persist(list);
    return node.id;
  }
  async update(id, patch, emit = true) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    this.pushUndo(`修改「${t.title}」`, [hit.list]);
    if (patch.due !== undefined && patch.due !== t.due) {
      const now = today();
      if (!patch.due) {
        t.postponed = 0;
      } else if (t.due && patch.due > t.due) {
        t.postponed = (t.postponed || 0) + Math.max(0, diffDays(t.due, patch.due));
      } else if (patch.due <= now) {
        t.postponed = 0;
      }
    }
    if (patch.title !== undefined && !patch.title.trim()) {
      delete patch.title;
    }
    Object.assign(t, patch);
    await this.persist(hit.list, emit);
  }
  async toggle(id, fail = false) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    const actionName = t.status !== " " ? `重新打开「${t.title}」` : fail ? `标记失败「${t.title}」` : `完成「${t.title}」`;
    this.pushUndo(actionName, [hit.list]);
    if (t.status !== " ") {
      t.status = " ";
      t.completedAt = null;
    } else {
      t.status = fail ? "-" : "x";
      t.completedAt = today();
      if (!fail && t.repeat) {
        this.spawnNextRepeatIfNeeded(hit.list, t);
      }
    }
    await this.persist(hit.list);
  }
  async remove(id) {
    const hit = this.find(id);
    if (!hit) return;
    this.pushUndo(`删除「${hit.task.title}」`, [hit.list]);
    removeTask(hit.list.tasks, id);
    await this.persist(hit.list);
  }
  async postpone(id, dateStr) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    this.pushUndo(`改期「${t.title}」`, [hit.list]);
    const now = today();
    if (t.due && dateStr > t.due) {
      t.postponed = (t.postponed || 0) + Math.max(0, diffDays(t.due, dateStr));
    } else if (!t.due || dateStr <= now || t.due && dateStr <= t.due) {
      t.postponed = 0;
    }
    t.due = dateStr;
    await this.persist(hit.list);
  }
  async moveTask(id, targetName, beforeTaskId) {
    if (beforeTaskId === id) return id;
    const hit = this.find(id);
    if (hit && beforeTaskId && findTask(hit.task.children, beforeTaskId)) return id;
    const target = this.list(targetName);
    if (!hit || !target) return null;
    if (target === hit.list && !beforeTaskId) return id;
    this.pushUndo(target === hit.list ? `调整「${hit.task.title}」顺序` : `移动「${hit.task.title}」到「${targetName}」`, [hit.list, target]);
    const detached = detachTask(hit.list.tasks, id);
    if (!detached) return null;
    if (beforeTaskId) {
      const idx = target.tasks.findIndex(x => x.id === beforeTaskId);
      if (idx >= 0) target.tasks.splice(idx, 0, detached);else target.tasks.push(detached);
    } else {
      target.tasks.push(detached);
    }
    if (hit.list !== target) await this.persist(hit.list, false);
    await this.persist(target, true);
    return detached.id;
  }

  /** 为已完成的重复事项生成下一期实例（内置防重检查，避免重开再完成时重复生成） */
  spawnNextRepeatIfNeeded(list, t) {
    if (!t.repeat) return;
    const baseDate = t.due || today();
    const next = nextOccurrence(t.repeat, baseDate);
    if (!next) return;
    const siblings = findSiblingsOf(list.tasks, t) || list.tasks;
    const alreadyExists = siblings.some(x => x !== t && x.status === " " && x.title === t.title && x.due === next && x.repeat === t.repeat);
    if (alreadyExists) return;
    const cloneSub = c => ({
      ...blankNode(),
      title: c.title,
      tags: [...(c.tags || [])],
      note: [...c.note],
      children: c.children.map(cloneSub)
    });
    const copy = {
      ...blankNode(),
      title: t.title,
      due: next,
      time: t.time,
      repeat: t.repeat,
      important: t.important,
      urgent: t.urgent,
      tags: [...(t.tags || [])],
      note: [...t.note],
      children: t.children.map(cloneSub)
    };
    const idx = siblings.indexOf(t);
    if (idx >= 0) siblings.splice(idx + 1, 0, copy);else siblings.push(copy);
  }

  // ---------- 批量操作（全部支持一步撤销） ----------

  async batchComplete(ids) {
    const hits = ids.map(id => this.find(id)).filter(x => !!x && x.task.status === " ");
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map(h => h.list))];
    this.pushUndo(`批量完成 ${hits.length} 条事项`, affected);
    const now = today();
    for (const h of hits) {
      h.task.status = "x";
      h.task.completedAt = now;
      if (h.task.repeat) this.spawnNextRepeatIfNeeded(h.list, h.task);
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }
  async batchPostpone(ids, dateStr) {
    const hits = ids.map(id => this.find(id)).filter(x => !!x);
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map(h => h.list))];
    this.pushUndo(`批量改期 ${hits.length} 条事项`, affected);
    const now = today();
    for (const h of hits) {
      const t = h.task;
      if (t.due && dateStr > t.due) t.postponed = (t.postponed || 0) + Math.max(0, diffDays(t.due, dateStr));else if (!t.due || dateStr <= now || t.due && dateStr <= t.due) t.postponed = 0;
      t.due = dateStr;
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }
  async batchMove(ids, targetName) {
    const target = this.list(targetName);
    if (!target) return 0;
    const hits = ids.map(id => this.find(id)).filter(x => !!x && x.list !== target);
    if (!hits.length) return 0;
    const affected = [...new Set([...hits.map(h => h.list), target])];
    this.pushUndo(`批量移动 ${hits.length} 条到「${targetName}」`, affected);
    for (const h of hits) {
      const d = detachTask(h.list.tasks, h.task.id);
      if (d) target.tasks.push(d);
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }
  async batchDelete(ids) {
    const hits = ids.map(id => this.find(id)).filter(x => !!x);
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map(h => h.list))];
    this.pushUndo(`批量删除 ${hits.length} 条事项`, affected);
    for (const h of hits) removeTask(h.list.tasks, h.task.id);
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }
}
;// CONCATENATED MODULE: ./work/_transpiled/modals.js
// 统一弹窗组件 v4.0：时光序风格精致「新建事项」弹窗（快捷日期胶囊+四象限一键选择+备注+自然语言解析）、文本输入、删除确认、清单外观选择器



function isImeEvent(ev) {
  return ev.isComposing || ev.keyCode === 229;
}

/** 渲染智能解析实时预览标签（仅在用户输入了可识别关键词时浮现） */
function renderSmartPreview(container, raw) {
  container.empty();
  const v = raw.trim();
  if (!v) {
    container.style.display = "none";
    return;
  }
  const p = parseSmartInput(v);
  const chips = [];
  if (p.due) chips.push({
    text: `📅 ${humanDate(p.due)}`,
    cls: "sx-chip-date"
  });
  if (p.time) chips.push({
    text: `⏰ ${p.time}`,
    cls: "sx-chip-time"
  });
  if (p.repeat) chips.push({
    text: `🔁 ${humanRepeat(p.repeat)}`,
    cls: "sx-chip-repeat"
  });
  if (p.important && p.urgent) chips.push({
    text: "重要且紧急",
    cls: "sx-chip-q1"
  });else if (p.important) chips.push({
    text: "重要",
    cls: "sx-chip-q2"
  });else if (p.urgent) chips.push({
    text: "紧急",
    cls: "sx-chip-q3"
  });
  for (const tag of p.tags) chips.push({
    text: `#${tag}`,
    cls: "sx-chip-tag"
  });
  if (!chips.length) {
    container.style.display = "none";
    return;
  }
  container.style.display = "flex";
  for (const c of chips) {
    container.createSpan("sx-smart-chip " + c.cls).setText(c.text);
  }
}
class TextPromptModal extends external_obsidian_namespaceObject.Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts;
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-modal");
    this.titleEl.setText(this.opts.title);
    const input = this.contentEl.createEl("input", {
      cls: "sx-modal-input",
      type: "text",
      placeholder: this.opts.placeholder || "",
      value: this.opts.initial || ""
    });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      this.close();
      await this.opts.onSubmit(v);
    };
    input.addEventListener("keydown", ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        this.close();
      }
    });
    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", {
      cls: "sx-btn",
      text: "取消"
    }).addEventListener("click", () => this.close());
    btns.createEl("button", {
      cls: "sx-btn-primary",
      text: this.opts.confirmText || "确定"
    }).addEventListener("click", () => void submit());
    setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  }
  onClose() {
    this.contentEl.empty();
  }
}
class ConfirmModal extends external_obsidian_namespaceObject.Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts;
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-modal");
    this.titleEl.setText(this.opts.title);
    this.contentEl.createDiv("sx-modal-msg").setText(this.opts.message);
    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", {
      cls: "sx-btn",
      text: "取消"
    }).addEventListener("click", () => this.close());
    const okBtn = btns.createEl("button", {
      cls: this.opts.danger ? "sx-btn sx-btn-danger-solid" : "sx-btn-primary",
      text: this.opts.confirmText || "确定"
    });
    okBtn.addEventListener("click", async () => {
      this.close();
      await this.opts.onConfirm();
    });
    setTimeout(() => okBtn.focus(), 30);
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** 仿时光序：清单图标与主题色自定义弹窗（含实时预览、16 图标、12 主题色） */
class ListAppearanceModal extends external_obsidian_namespaceObject.Modal {
  constructor(app, store, listName) {
    super(app);
    this.store = store;
    this.listName = listName;
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.classList.add("sx-modal", "sx-appear-modal");
    this.titleEl.setText("清单外观");
    let selColor = this.store.colorOf(this.listName);
    let selIcon = this.store.iconOf(this.listName);
    const colorNames = {
      blue: "湖蓝",
      green: "翠绿",
      purple: "紫罗兰",
      orange: "暖橙",
      teal: "青碧",
      rose: "玫红",
      indigo: "靛蓝",
      amber: "琥珀",
      pink: "樱粉",
      sky: "天青",
      emerald: "森绿",
      slate: "雅灰"
    };
    const preview = this.contentEl.createDiv("sx-appear-preview");
    const renderPreview = () => {
      preview.empty();
      const badge = preview.createDiv("sx-appear-badge c-" + selColor);
      (0,external_obsidian_namespaceObject.setIcon)(badge, selIcon);
      const info = preview.createDiv("sx-appear-info");
      info.createDiv("sx-appear-name").setText(this.listName);
      info.createDiv("sx-appear-sub").setText(`主题色：${colorNames[selColor] || selColor}`);
    };
    renderPreview();
    this.contentEl.createDiv("sx-appear-sec-title").setText("主题色");
    const colorGrid = this.contentEl.createDiv("sx-appear-colors");
    const colorBtns = [];
    for (const c of PALETTE) {
      const taken = this.store.lists.filter(l => l.name !== this.listName && this.store.colorOf(l.name) === c).map(l => l.name);
      const b = colorGrid.createEl("button", {
        cls: "sx-appear-swatch c-" + c + (c === selColor ? " is-on" : ""),
        title: (colorNames[c] || c) + (taken.length ? `（已用于「${taken.join("、")}」）` : "")
      });
      b.setText(c === selColor ? "✓" : "");
      b.addEventListener("click", () => {
        selColor = c;
        for (const item of colorBtns) {
          item.el.toggleClass("is-on", item.c === selColor);
          item.el.setText(item.c === selColor ? "✓" : "");
        }
        iconGrid.className = "sx-appear-icons c-" + selColor;
        renderPreview();
      });
      colorBtns.push({
        c,
        el: b
      });
    }
    this.contentEl.createDiv("sx-appear-sec-title").setText("图标");
    const iconGrid = this.contentEl.createDiv("sx-appear-icons c-" + selColor);
    const iconBtns = [];
    for (const ic of LIST_ICONS) {
      const b = iconGrid.createEl("button", {
        cls: "sx-appear-icon-btn" + (ic.id === selIcon ? " is-on" : ""),
        title: ic.label
      });
      (0,external_obsidian_namespaceObject.setIcon)(b, ic.id);
      b.addEventListener("click", () => {
        selIcon = ic.id;
        for (const item of iconBtns) item.el.toggleClass("is-on", item.id === selIcon);
        renderPreview();
      });
      iconBtns.push({
        id: ic.id,
        el: b
      });
    }
    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", {
      cls: "sx-btn",
      text: "取消"
    }).addEventListener("click", () => this.close());
    btns.createEl("button", {
      cls: "sx-btn-primary",
      text: "应用"
    }).addEventListener("click", async () => {
      await this.store.setListAppearance(this.listName, selColor, selIcon);
      this.close();
    });
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** 仿时光序旗舰级「新建事项」弹窗：一屏直达标题、备注、快捷日期、时间、四象限、清单、重复与标签 */
class AddTaskModal extends external_obsidian_namespaceObject.Modal {
  constructor(app, store, opts) {
    super(app);
    this.store = store;
    this.opts = opts;
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.classList.add("sx-modal", "sx-addmodal");
    this.titleEl.setText("新建事项");

    // 1. 标题与备注输入卡片（无干扰极简输入）
    const editorCard = this.contentEl.createDiv("sx-add-editor-card");
    const input = editorCard.createEl("input", {
      cls: "sx-add-title-inp",
      type: "text",
      placeholder: ""
    });
    const preview = editorCard.createDiv("sx-smart-preview");
    preview.style.display = "none";
    input.addEventListener("input", () => renderSmartPreview(preview, input.value));
    const noteArea = editorCard.createEl("textarea", {
      cls: "sx-add-note-inp",
      placeholder: "备注（可选）"
    });

    // 2. 快捷日期胶囊 + 精准日期/时间
    const nowStr = today();
    const nowDate = parseDate(nowStr);
    const tmrStr = fmtDate(addDays(nowDate, 1));
    const afterTmrStr = fmtDate(addDays(nowDate, 2));
    const nextMonStr = fmtDate(addDays(nowDate, (8 - nowDate.getDay()) % 7 || 7));
    let curDate = this.opts.dateStr ?? "";
    const dateSection = this.contentEl.createDiv("sx-add-sec");
    dateSection.createDiv("sx-add-sec-lbl").setText("日期与时间");
    const quickDates = dateSection.createDiv("sx-add-pills");
    const datePresets = [{
      label: "今天",
      val: nowStr
    }, {
      label: "明天",
      val: tmrStr
    }, {
      label: "后天",
      val: afterTmrStr
    }, {
      label: "下周一",
      val: nextMonStr
    }, {
      label: "无日期",
      val: ""
    }];
    const presetBtns = [];
    const dtRow = dateSection.createDiv("sx-add-row");
    const dueInput = dtRow.createEl("input", {
      cls: "sx-add-field",
      type: "date",
      value: curDate
    });
    const timeInput = dtRow.createEl("input", {
      cls: "sx-add-field",
      type: "time",
      value: this.opts.timeStr || ""
    });
    const syncDatePills = () => {
      for (const p of presetBtns) p.el.toggleClass("is-on", p.val === curDate);
    };
    for (const p of datePresets) {
      const b = quickDates.createEl("button", {
        cls: "sx-add-pill",
        text: p.label
      });
      b.addEventListener("click", () => {
        curDate = p.val;
        dueInput.value = curDate;
        syncDatePills();
      });
      presetBtns.push({
        val: p.val,
        el: b
      });
    }
    dueInput.addEventListener("change", () => {
      curDate = dueInput.value;
      syncDatePills();
    });
    syncDatePills();

    // 3. 四象限优先级一键胶囊
    let important = !!this.opts.important;
    let urgent = !!this.opts.urgent;
    const priSection = this.contentEl.createDiv("sx-add-sec");
    priSection.createDiv("sx-add-sec-lbl").setText("优先级");
    const priPills = priSection.createDiv("sx-add-pills");
    const priOpts = [{
      label: "重要且紧急",
      imp: true,
      urg: true,
      cls: "is-q1"
    }, {
      label: "重要",
      imp: true,
      urg: false,
      cls: "is-q2"
    }, {
      label: "紧急",
      imp: false,
      urg: true,
      cls: "is-q3"
    }, {
      label: "普通",
      imp: false,
      urg: false,
      cls: "is-q4"
    }];
    const priBtns = [];
    const syncPri = () => {
      for (const x of priBtns) x.el.toggleClass("is-on", x.imp === important && x.urg === urgent);
    };
    for (const o of priOpts) {
      const b = priPills.createEl("button", {
        cls: `sx-add-pill sx-pri-pill ${o.cls}`
      });
      b.createSpan("sx-pri-dot");
      b.createSpan().setText(o.label);
      b.addEventListener("click", () => {
        important = o.imp;
        urgent = o.urg;
        syncPri();
      });
      priBtns.push({
        imp: o.imp,
        urg: o.urg,
        el: b
      });
    }
    syncPri();

    // 4. 清单 · 重复 · 标签
    const metaSection = this.contentEl.createDiv("sx-add-sec");
    metaSection.createDiv("sx-add-sec-lbl").setText("清单与重复");
    const metaRow = metaSection.createDiv("sx-add-row");
    const sel = metaRow.createEl("select", {
      cls: "sx-add-field"
    });
    for (const l of this.store.lists) sel.createEl("option", {
      value: l.name,
      text: l.name
    });
    if (this.opts.defaultList && this.store.list(this.opts.defaultList)) {
      sel.value = this.opts.defaultList;
    }
    const rep = metaRow.createEl("select", {
      cls: "sx-add-field"
    });
    const repOpts = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of repOpts) rep.createEl("option", {
      value: o,
      text: o ? humanRepeat(o) : "不重复"
    });
    if (this.opts.repeat && repOpts.includes(this.opts.repeat)) rep.value = this.opts.repeat;
    const tagInp = metaRow.createEl("input", {
      cls: "sx-add-field sx-add-tag-inp",
      type: "text",
      placeholder: "#标签",
      value: this.opts.defaultTag ? `#${this.opts.defaultTag}` : ""
    });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) {
        input.focus();
        return;
      }
      const listName = sel.value || this.store.lists[0]?.name;
      if (!listName) return;
      const extraTags = tagInp.value.split(/[\s,，]+/).map(x => x.replace(/^#+/, "").trim()).filter(Boolean);
      const noteLines = noteArea.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      await this.store.addTask(listName, v, undefined, {
        due: dueInput.value || null,
        time: timeInput.value || null,
        repeat: rep.value || null,
        important,
        urgent,
        tags: extraTags.length ? extraTags : undefined,
        note: noteLines.length ? noteLines : undefined
      });
      new external_obsidian_namespaceObject.Notice(`已添加到「${listName}」`);
      this.close();
      this.opts.onDone?.(listName);
    };
    input.addEventListener("keydown", ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        this.close();
      }
    });
    noteArea.addEventListener("keydown", ev => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      }
    });
    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", {
      cls: "sx-btn",
      text: "取消"
    }).addEventListener("click", () => this.close());
    btns.createEl("button", {
      cls: "sx-btn-primary",
      text: "创建事项"
    }).addEventListener("click", () => void submit());
    setTimeout(() => input.focus(), 30);
  }
  onClose() {
    this.contentEl.empty();
  }
}
;// CONCATENATED MODULE: ./work/_transpiled/view.js
// 主视图 v3.0：极简专注架构 · 侧边栏可拖拽清单 + 列表/看板双模式 + 绿色热力月历滚动流 + 单列一周 + 多日层叠一天 + 小时时间轴日程 + 悬浮详情抽屉





const VIEW_TYPE_SHIXU = "shixu-view";
const SECTIONS = [{
  key: "list",
  label: "全部",
  group: "事项",
  icon: "inbox"
}, {
  key: "quadrant",
  label: "四象限",
  group: "事项",
  icon: "layout-grid"
}, {
  key: "schedule",
  label: "日程",
  group: "事项",
  icon: "clock"
}, {
  key: "undated",
  label: "待排期",
  group: "事项",
  icon: "archive"
}, {
  key: "repeat",
  label: "重复",
  group: "事项",
  icon: "repeat"
}, {
  key: "memo",
  label: "备忘录",
  group: "记录",
  icon: "sticky-note"
}, {
  key: "day",
  label: "我的一天",
  group: "规划",
  icon: "sun"
}, {
  key: "week",
  label: "我的一周",
  group: "规划",
  icon: "calendar-days"
}, {
  key: "month",
  label: "我的一月",
  group: "规划",
  icon: "calendar"
}, {
  key: "stats",
  label: "统计复盘",
  group: "洞察",
  icon: "bar-chart-3"
}];
const QUICK_FILTERS = [{
  key: "all",
  label: "全部"
}, {
  key: "today",
  label: "今天"
}, {
  key: "overdue",
  label: "已顺延"
}, {
  key: "important",
  label: "重要"
}, {
  key: "urgent",
  label: "紧急"
}, {
  key: "repeat",
  label: "重复"
}];
function renderLinkedText(container, text, onOpenLink) {
  container.empty();
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIdx = 0;
  let m;
  while (m = re.exec(text)) {
    if (m.index > lastIdx) container.appendText(text.slice(lastIdx, m.index));
    const target = m[1].trim();
    const display = (m[2] || m[1]).trim();
    const a = container.createSpan("sx-wikilink");
    a.setText(display);
    a.title = target;
    a.addEventListener("click", ev => {
      ev.stopPropagation();
      onOpenLink(target);
    });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < text.length) container.appendText(text.slice(lastIdx));
}
function renderMarkdownPreview(container, md) {
  container.empty();
  const lines = md.split(/\r?\n/);
  let inCode = false;
  let codeLines = [];
  const appendInline = (el, text) => {
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let last = 0;
    let m;
    while (m = re.exec(text)) {
      if (m.index > last) el.appendText(text.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith("`")) el.createEl("code", {
        text: tok.slice(1, -1)
      });else if (tok.startsWith("**")) el.createEl("strong", {
        text: tok.slice(2, -2)
      });else el.createEl("em", {
        text: tok.slice(1, -1)
      });
      last = m.index + tok.length;
    }
    if (last < text.length) el.appendText(text.slice(last));
  };
  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        inCode = false;
        container.createEl("pre").createEl("code", {
          text: codeLines.join("\n")
        });
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    if (!line.trim()) {
      container.createDiv("sx-md-sp");
      continue;
    }
    const hm = /^(#{1,4})\s+(.+)$/.exec(line);
    if (hm) {
      const h = container.createEl(`h${hm[1].length}`);
      appendInline(h, hm[2]);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const bq = container.createEl("blockquote");
      appendInline(bq, line.replace(/^>\s?/, ""));
      continue;
    }
    const tm = /^\s*-\s+\[([ xX])\]\s+(.+)$/.exec(line);
    if (tm) {
      const row = container.createDiv("sx-md-check" + (tm[1] !== " " ? " is-done" : ""));
      row.createSpan("sx-md-box").setText(tm[1] !== " " ? "☑" : "☐");
      const sp = row.createSpan();
      appendInline(sp, tm[2]);
      continue;
    }
    const lm = /^\s*[-*]\s+(.+)$/.exec(line);
    if (lm) {
      const row = container.createDiv("sx-md-li");
      row.createSpan("sx-md-bullet").setText("•");
      const sp = row.createSpan();
      appendInline(sp, lm[1]);
      continue;
    }
    const p = container.createEl("p");
    appendInline(p, line);
  }
}
class ShixuView extends external_obsidian_namespaceObject.ItemView {
  store;
  section = "day";
  activeListName = null;
  query = "";
  quickFilter = "all";
  activeTag = null;
  selectedId = null;
  focusList = null;
  focusSubtaskInput = false;
  expanded = new Set();
  expandedDoneSubs = new Set();
  collapsedGroups = new Set();
  expandedDoneCols = new Set();
  donePageLimits = new Map();
  statsTrendDays = 14;
  lastRenderedDay = today();
  dayTickTimer = null;
  pendingDetailFlush = null;
  mobileNavOpen = false;
  mobileSearchOpen = false;
  expandedQuad = null;
  quadListFilter = ""; // "" = 全部清单
  quadDateFilter = "all";
  quadCustomDate = "";
  monthCursor = new Date();
  monthSelectedDate = today();
  monthOnlyDone = false;
  needScrollMonthToSelected = false;
  needScrollWeekToToday = false;
  needScrollScheduleToNow = false;
  planOffset = 0;
  scheduleOffset = 0;
  lastAddList = null;
  saveSettings;

  // 批量管理状态
  batchMode = false;
  batchIds = new Set();

  // 备忘录状态
  memoFolder = null;
  selectedMemo = null;
  memoQuery = "";
  memoPreview = false;
  memoRenderToken = 0;
  pendingMemoFlush = null;
  keyHandler = ev => this.onGlobalKey(ev);
  constructor(leaf, store, saveSettings) {
    super(leaf);
    this.store = store;
    this.saveSettings = saveSettings;
  }
  getViewType() {
    return VIEW_TYPE_SHIXU;
  }
  getDisplayText() {
    return "时序";
  }
  getIcon() {
    return "calendar-check";
  }
  setSection(sec) {
    this.section = sec;
    if (sec === "month") this.needScrollMonthToSelected = true;
    if (sec === "week") this.needScrollWeekToToday = true;
    if (sec === "schedule") this.needScrollScheduleToNow = true;
    this.render();
  }
  async onOpen() {
    this.registerEvent(this.store.on("update", () => this.render()));
    this.contentEl.addEventListener("keydown", this.keyHandler);
    this.contentEl.tabIndex = -1;
    this.lastRenderedDay = today();
    const defSec = this.store.getSettings().defaultSection;
    if (defSec && SECTIONS.some(x => x.key === defSec)) {
      this.section = defSec;
    } else {
      this.section = "day";
    }
    if (this.section === "month") this.needScrollMonthToSelected = true;
    if (this.section === "week") this.needScrollWeekToToday = true;
    if (this.section === "schedule") this.needScrollScheduleToNow = true;
    await this.store.load();
    this.render();
    // 长期常驻防跨天失步：每 60 秒检测跨天自动顺延与刷新，并同步日程红线位置
    this.dayTickTimer = window.setInterval(() => {
      const cur = today();
      if (cur !== this.lastRenderedDay) {
        const prevDay = this.lastRenderedDay;
        this.lastRenderedDay = cur;
        if (this.monthSelectedDate === prevDay) this.monthSelectedDate = cur;
        void (async () => {
          if (this.store.getSettings().autoPostpone !== false) {
            await this.store.applyAutoPostpone();
          }
          this.render();
        })();
      } else if (this.section === "schedule" && this.scheduleOffset === 0) {
        const nowLine = this.contentEl.querySelector(".sx-tl-nowline");
        if (nowLine) {
          nowLine.style.top = `${Math.round(new Date().getMinutes() / 60 * 100)}%`;
        }
      }
    }, 60000);
  }
  async onClose() {
    this.contentEl.removeEventListener("keydown", this.keyHandler);
    if (this.dayTickTimer !== null) {
      window.clearInterval(this.dayTickTimer);
      this.dayTickTimer = null;
    }
    if (this.pendingDetailFlush) {
      await this.pendingDetailFlush();
      this.pendingDetailFlush = null;
    }
    if (this.pendingMemoFlush) {
      await this.pendingMemoFlush();
      this.pendingMemoFlush = null;
    }
  }
  async flushPendingEdits() {
    if (this.pendingDetailFlush) {
      const fn = this.pendingDetailFlush;
      this.pendingDetailFlush = null;
      await fn();
    }
    if (this.pendingMemoFlush) {
      const fn = this.pendingMemoFlush;
      this.pendingMemoFlush = null;
      await fn();
    }
  }

  // ---------- 键盘快捷键 ----------

  onGlobalKey(ev) {
    const target = ev.target;
    const inInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

    // 备忘录 Ctrl/Cmd + E 快捷切换编辑与预览
    if (this.section === "memo" && (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "e") {
      ev.preventDefault();
      void (async () => {
        if (this.pendingMemoFlush) await this.pendingMemoFlush();
        this.memoPreview = !this.memoPreview;
        this.render();
      })();
      return;
    }
    if (ev.key === "Escape") {
      if (inInput) {
        target.blur();
      } else if (this.expandedQuad) {
        this.expandedQuad = null;
        this.render();
      } else if (this.batchMode) {
        this.batchMode = false;
        this.batchIds.clear();
        this.render();
      } else if (this.selectedId) {
        void this.flushPendingEdits().then(() => {
          this.selectedId = null;
          this.render();
        });
      } else if (this.query || this.activeTag) {
        this.query = "";
        this.activeTag = null;
        this.render();
      }
      return;
    }
    if (inInput) return;
    if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey) {
      const search = this.contentEl.querySelector(".sx-search");
      if (search) {
        ev.preventDefault();
        search.focus();
        search.select();
      }
      return;
    }
    if (ev.key.toLowerCase() === "n" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      this.openContextAddModal();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z" && !ev.shiftKey) {
      if (this.store.canUndo) {
        ev.preventDefault();
        void this.doUndo();
      }
      return;
    }
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      const taskEls = [...this.contentEl.querySelectorAll(".sx-task[data-id]")];
      if (!taskEls.length) return;
      ev.preventDefault();
      const idx = this.selectedId ? taskEls.findIndex(el => el.dataset.id === this.selectedId) : -1;
      const nextIdx = ev.key === "ArrowDown" ? (idx + 1) % taskEls.length : idx <= 0 ? taskEls.length - 1 : idx - 1;
      this.selectedId = taskEls[nextIdx].dataset.id || null;
      this.render();
      const activeEl = this.contentEl.querySelector(`.sx-task[data-id="${this.selectedId}"]`);
      activeEl?.scrollIntoView({
        block: "nearest"
      });
      return;
    }
    if (ev.key === " " && this.selectedId) {
      ev.preventDefault();
      void this.store.toggle(this.selectedId);
    }
  }
  isCoarsePointer() {
    return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  }

  /** 为移动端抽屉绑定轻滑关闭手势（严格判断水平位移大于垂直位移，绝不干扰正常上下滚动） */
  bindDrawerSwipeClose(el, dir, onClose) {
    let sx = 0;
    let sy = 0;
    let tracking = false;
    el.addEventListener("touchstart", ev => {
      if (ev.touches.length !== 1) return;
      sx = ev.touches[0].clientX;
      sy = ev.touches[0].clientY;
      tracking = true;
    }, {
      passive: true
    });
    el.addEventListener("touchend", ev => {
      if (!tracking || !ev.changedTouches.length) return;
      tracking = false;
      const dx = ev.changedTouches[0].clientX - sx;
      const dy = ev.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dir === "left" && dx < -65 || dir === "right" && dx > 65) {
          onClose();
        }
      }
    }, {
      passive: true
    });
  }
  async doUndo() {
    const label = await this.store.undo();
    if (label) new external_obsidian_namespaceObject.Notice(`已撤销：${label}`);
  }
  openContextAddModal(overrides) {
    let defaultDate = overrides?.dateStr;
    if (defaultDate === undefined) {
      if (this.section === "day" || this.section === "schedule") defaultDate = today();else if (this.section === "month") defaultDate = this.monthSelectedDate;else if (this.section === "quadrant") {
        if (this.quadDateFilter === "today") defaultDate = today();else if (this.quadDateFilter === "custom" && this.quadCustomDate) defaultDate = this.quadCustomDate;
      }
    }
    const defaultList = overrides?.defaultList ?? (this.section === "single-list" ? this.activeListName : null) ?? (this.section === "quadrant" && this.quadListFilter ? this.quadListFilter : null) ?? this.lastAddList;
    new AddTaskModal(this.app, this.store, {
      dateStr: defaultDate,
      timeStr: overrides?.timeStr,
      repeat: overrides?.repeat,
      important: overrides?.important,
      urgent: overrides?.urgent,
      defaultList,
      defaultTag: this.activeTag,
      onDone: l => this.lastAddList = l
    }).open();
  }

  // ---------- 滚动位置保存与恢复 ----------

  captureScroll() {
    const board = this.contentEl.querySelector(".sx-board");
    const cols = new Map();
    this.contentEl.querySelectorAll("[data-scroll-key]").forEach(el => {
      const k = el.dataset.scrollKey;
      if (k) cols.set(k, el.scrollTop);
    });
    const detail = this.contentEl.querySelector(".sx-detail");
    const memoList = this.contentEl.querySelector(".sx-memo-list");
    return {
      boardLeft: board?.scrollLeft || 0,
      boardTop: board?.scrollTop || 0,
      cols,
      detailTop: detail?.scrollTop || 0,
      memoListTop: memoList?.scrollTop || 0
    };
  }
  restoreScroll(snap) {
    const board = this.contentEl.querySelector(".sx-board");
    if (board) {
      board.scrollLeft = snap.boardLeft;
      board.scrollTop = snap.boardTop;
    }
    this.contentEl.querySelectorAll("[data-scroll-key]").forEach(el => {
      const k = el.dataset.scrollKey;
      if (k && snap.cols.has(k)) el.scrollTop = snap.cols.get(k);
    });
    const detail = this.contentEl.querySelector(".sx-detail");
    if (detail) detail.scrollTop = snap.detailTop;
    const memoList = this.contentEl.querySelector(".sx-memo-list");
    if (memoList) memoList.scrollTop = snap.memoListTop;
  }

  // ---------- 主渲染 ----------

  render() {
    const scrollSnap = this.captureScroll();
    const root = this.contentEl;
    root.empty();
    root.classList.add("sx-root");
    if (this.mobileNavOpen) {
      const mBack = root.createDiv("sx-mobile-backdrop");
      mBack.addEventListener("click", () => {
        this.mobileNavOpen = false;
        this.render();
      });
    }
    const railEl = root.createDiv("sx-rail" + (this.mobileNavOpen ? " is-mobile-open" : ""));
    if (this.mobileNavOpen) {
      this.bindDrawerSwipeClose(railEl, "left", () => {
        this.mobileNavOpen = false;
        this.render();
      });
    }
    this.buildRail(railEl);
    const main = root.createDiv("sx-main");
    this.buildHeader(main.createDiv("sx-header"));
    if (this.section === "list" || this.section === "single-list") {
      this.buildFilterBar(main.createDiv("sx-filterbar"));
    } else if (this.section === "quadrant") {
      this.buildQuadFilterBar(main.createDiv("sx-filterbar sx-quad-filterbar"));
    } else if (this.section !== "memo" && this.section !== "stats" && (this.query || this.activeTag)) {
      this.buildActiveFilterBanner(main.createDiv("sx-filterbar"));
    }
    const body = main.createDiv("sx-body");
    const board = body.createDiv("sx-board");
    this.renderCurrentBoard(board);

    // 悬浮抽屉式详情面板（不挤压主视图）
    if (this.selectedId && this.section !== "memo" && this.section !== "stats" && !this.batchMode) {
      const hit = this.store.find(this.selectedId);
      if (hit) {
        const backdrop = body.createDiv("sx-drawer-backdrop");
        backdrop.addEventListener("click", () => {
          void this.flushPendingEdits().then(() => {
            this.selectedId = null;
            this.render();
          });
        });
        const detailEl = body.createDiv("sx-detail");
        this.bindDrawerSwipeClose(detailEl, "right", () => {
          void this.flushPendingEdits().then(() => {
            this.selectedId = null;
            this.render();
          });
        });
        this.buildDetail(detailEl, hit.list, hit.task);
      } else {
        this.selectedId = null;
      }
    }
    if (this.batchMode && this.section !== "memo" && this.section !== "stats") {
      this.buildBatchBar(main.createDiv("sx-batchbar"));
    }
    this.restoreScroll(scrollSnap);

    // 月历选中日仅在明细流容器内部滚动定位，绝不把上方热力月历顶出屏幕！
    if (this.section === "month" && this.needScrollMonthToSelected) {
      this.needScrollMonthToSelected = false;
      const stream = board.querySelector(".sx-month-stream");
      const targetDay = stream?.querySelector(`.sx-month-day-card[data-date="${this.monthSelectedDate}"]`);
      if (stream && targetDay) {
        const top = targetDay.offsetTop - Math.max(0, (stream.clientHeight - targetDay.offsetHeight) / 2);
        stream.scrollTo({
          top: Math.max(0, top),
          behavior: "smooth"
        });
      }
    }
    if (this.section === "week" && this.needScrollWeekToToday) {
      this.needScrollWeekToToday = false;
      const todayCard = board.querySelector(".sx-day-card.is-today");
      if (todayCard) todayCard.scrollIntoView({
        block: "center",
        behavior: "smooth"
      });
    }
    if (this.section === "schedule" && this.needScrollScheduleToNow) {
      this.needScrollScheduleToNow = false;
      const nowRow = board.querySelector(".sx-tl-row.is-now-hour");
      if (nowRow) nowRow.scrollIntoView({
        block: "center",
        behavior: "smooth"
      });
    }
    if (this.focusList) {
      const targetName = this.focusList;
      this.focusList = null;
      const col = board.querySelector(`[data-list="${CSS.escape(targetName)}"]`);
      const input = col?.querySelector(".sx-quickadd input, .sx-addbar input");
      if (input) input.focus();
    }
    if (this.focusSubtaskInput) {
      this.focusSubtaskInput = false;
      const subInput = body.querySelector(".sx-detail .sx-sub-add");
      if (subInput) subInput.focus();
    }
  }
  renderCurrentBoard(board) {
    board.empty();
    board.className = "sx-board";
    switch (this.section) {
      case "list":
        if (this.boardLayout() === "kanban") this.renderKanbanBoard(board);else this.renderFocusedAllList(board);
        break;
      case "single-list":
        this.renderSingleList(board);
        break;
      case "undated":
        this.renderUndatedInbox(board);
        break;
      case "repeat":
        this.renderRepeatBoard(board);
        break;
      case "quadrant":
        this.renderQuadrant(board);
        break;
      case "schedule":
        this.renderHourlySchedule(board);
        break;
      case "memo":
        void this.renderMemo(board);
        break;
      case "month":
        this.renderMonthHeatmap(board);
        break;
      case "day":
        this.renderMultiDayStack(board);
        break;
      case "week":
        this.renderWeekSingleColumn(board);
        break;
      case "stats":
        renderStatsView(board, this.store, {
          trendDays: this.statsTrendDays,
          onChangeTrendDays: d => {
            this.statsTrendDays = d;
            this.render();
          }
        });
        break;
    }
  }

  // ---------- 左侧导航栏（含可拖拽排序的「我的清单」） ----------

  buildRail(el) {
    const logo = el.createDiv("sx-logo");
    (0,external_obsidian_namespaceObject.setIcon)(logo.createSpan("sx-logo-icon"), "calendar-check");
    logo.createSpan("sx-logo-text").setText("时序");
    const addQuick = logo.createEl("button", {
      cls: "sx-logo-add",
      title: "新建事项"
    });
    (0,external_obsidian_namespaceObject.setIcon)(addQuick, "plus");
    addQuick.addEventListener("click", () => {
      new AddTaskModal(this.app, this.store, {
        defaultList: this.activeListName || this.lastAddList,
        onDone: l => this.lastAddList = l
      }).open();
    });
    let lastGroup = "";
    for (const s of SECTIONS) {
      if (s.group && s.group !== lastGroup) {
        lastGroup = s.group;
        el.createDiv("sx-rail-group").setText(s.group);
      }
      const item = el.createDiv("sx-rail-item" + (this.section === s.key ? " is-active" : ""));
      const left = item.createDiv("sx-rail-left");
      (0,external_obsidian_namespaceObject.setIcon)(left.createSpan("sx-rail-icon"), s.icon);
      left.createSpan("sx-rail-label").setText(s.label);
      const cnt = this.railCount(s.key);
      if (cnt !== null && cnt > 0) item.createSpan("sx-rail-badge").setText(String(cnt));
      item.addEventListener("click", async () => {
        if (this.pendingMemoFlush) {
          await this.pendingMemoFlush();
          this.pendingMemoFlush = null;
        }
        this.mobileNavOpen = false;
        this.section = s.key;
        if (s.key === "month") this.needScrollMonthToSelected = true;
        if (s.key === "week") this.needScrollWeekToToday = true;
        if (s.key === "schedule") this.needScrollScheduleToNow = true;
        this.render();
      });
    }

    // 我的清单（侧边栏直接展示，支持上下拖拽自由调整顺序！）
    const listGroupHead = el.createDiv("sx-rail-group sx-rail-group-row");
    listGroupHead.createSpan().setText("我的清单");
    const addListIcon = listGroupHead.createEl("button", {
      cls: "sx-rail-plus",
      title: "新建清单"
    });
    (0,external_obsidian_namespaceObject.setIcon)(addListIcon, "plus");
    addListIcon.addEventListener("click", () => this.promptNewList());
    for (const l of this.store.lists) {
      const isAct = this.section === "single-list" && this.activeListName === l.name;
      const item = el.createDiv("sx-rail-item sx-rail-list-item" + (isAct ? " is-active" : ""));
      item.draggable = true;

      // 侧边栏拖拽重排清单顺序
      item.addEventListener("dragstart", ev => {
        ev.dataTransfer?.setData("text/shixu-col", l.name);
        if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
        item.classList.add("is-dragging");
      });
      item.addEventListener("dragend", () => {
        item.classList.remove("is-dragging");
        el.querySelectorAll(".is-drop-before, .is-drag-over").forEach(x => x.classList.remove("is-drop-before", "is-drag-over"));
      });
      item.addEventListener("dragover", ev => {
        if (ev.dataTransfer?.types.includes("text/shixu-col")) {
          ev.preventDefault();
          item.classList.add("is-drop-before");
        } else if (ev.dataTransfer?.types.includes("text/shixu-task")) {
          ev.preventDefault();
          item.classList.add("is-drag-over");
        }
      });
      item.addEventListener("dragleave", () => {
        item.classList.remove("is-drop-before");
        item.classList.remove("is-drag-over");
      });
      item.addEventListener("drop", async ev => {
        item.classList.remove("is-drop-before");
        item.classList.remove("is-drag-over");
        const fromList = ev.dataTransfer?.getData("text/shixu-col");
        if (fromList && fromList !== l.name) {
          ev.preventDefault();
          await this.store.reorderList(fromList, l.name);
          return;
        }
        const taskId = ev.dataTransfer?.getData("text/shixu-task");
        if (taskId) {
          ev.preventDefault();
          await this.store.moveTask(taskId, l.name);
          new external_obsidian_namespaceObject.Notice(`已移动到「${l.name}」`);
        }
      });
      const left = item.createDiv("sx-rail-left");
      const ic = left.createSpan("sx-list-ic sx-list-ic-xs c-" + this.store.colorOf(l.name));
      (0,external_obsidian_namespaceObject.setIcon)(ic, this.store.iconOf(l.name));
      ic.title = "图标与主题色";
      ic.addEventListener("click", ev => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });
      left.createSpan("sx-rail-label").setText(l.name);
      const openCnt = l.tasks.filter(t => t.status === " ").length;
      if (openCnt > 0) item.createSpan("sx-rail-badge").setText(String(openCnt));
      item.addEventListener("click", async () => {
        if (this.pendingMemoFlush) {
          await this.pendingMemoFlush();
          this.pendingMemoFlush = null;
        }
        this.mobileNavOpen = false;
        this.activeListName = l.name;
        this.section = "single-list";
        this.render();
      });
      item.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        this.openListMenu(ev, l);
      });
    }
  }
  openListMenu(ev, l) {
    const menu = new external_obsidian_namespaceObject.Menu();
    menu.addItem(m => m.setTitle("图标与主题色").setIcon("palette").onClick(() => new ListAppearanceModal(this.app, this.store, l.name).open()));
    menu.addItem(m => m.setTitle("重命名清单").setIcon("pencil").onClick(() => this.promptRenameList(l.name)));
    menu.addItem(m => m.setTitle("上移 / 左移").setIcon("arrow-up").onClick(() => this.store.moveList(l.name, -1)));
    menu.addItem(m => m.setTitle("下移 / 右移").setIcon("arrow-down").onClick(() => this.store.moveList(l.name, 1)));
    menu.addItem(m => m.setTitle("打开文件").setIcon("file-text").onClick(() => this.openFile(l.path)));
    menu.addSeparator();
    menu.addItem(m => m.setTitle("删除清单").setIcon("trash-2").onClick(() => {
      new ConfirmModal(this.app, {
        title: "删除清单",
        message: `确定删除清单「${l.name}」及其 ${l.tasks.length} 条事项吗？`,
        confirmText: "删除",
        danger: true,
        onConfirm: async () => {
          await this.store.deleteList(l.name);
          if (this.activeListName === l.name) {
            this.activeListName = null;
            this.section = "list";
          }
          new external_obsidian_namespaceObject.Notice(`已删除「${l.name}」`);
        }
      }).open();
    }));
    menu.showAtMouseEvent(ev);
  }
  railCount(key) {
    const now = today();
    let n = 0;
    if (key === "list") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " ") n++;
      return n;
    }
    if (key === "quadrant") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && (t.important || t.urgent)) n++;
      return n;
    }
    if (key === "schedule") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && t.due === now && t.time) n++;
      return n;
    }
    if (key === "undated") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && !t.due) n++;
      return n;
    }
    if (key === "day") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && t.due && t.due <= now) n++;
      return n;
    }
    if (key === "repeat") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && t.repeat) n++;
      return n;
    }
    if (key === "memo") {
      return this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(this.store.memoFolder + "/")).length;
    }
    return null;
  }

  // ---------- 视图偏好读取 ----------

  hideKey() {
    if (this.section === "month") return "month";
    if (this.section === "day" || this.section === "week") return "plan";
    return "tasks";
  }
  hideDone() {
    const v = this.store.getSettings().hideDoneByView;
    return !v || v[this.hideKey()] !== false;
  }
  sortMode() {
    const m = this.store.getSettings().sortMode;
    return m === "time" || m === "manual" ? m : "smart";
  }
  boardLayout() {
    return this.store.getSettings().boardLayout === "kanban" ? "kanban" : "list";
  }
  daySpan() {
    const s = this.store.getSettings().daySpan;
    return s === 1 || s === 7 ? s : 3;
  }
  sortRows(rows) {
    return smartSort(rows, this.sortMode());
  }
  sortLabel() {
    const m = this.sortMode();
    return m === "smart" ? "重要优先" : m === "time" ? "时间优先" : "手动排序";
  }

  // ---------- 顶部栏 ----------

  /** 移动端「···」收纳菜单：把低频次级操作优雅收进原生菜单，让手机端顶部永远只有清爽的 1 行！ */
  openMobileMoreMenu(ev) {
    const menu = new external_obsidian_namespaceObject.Menu();
    if (this.section === "day") {
      menu.addItem(m => m.setTitle("前一天").setIcon("chevron-left").onClick(() => {
        this.planOffset -= 1;
        this.render();
      }));
      menu.addItem(m => m.setTitle("回到今天").setIcon("sun").onClick(() => {
        this.planOffset = 0;
        this.render();
      }));
      menu.addItem(m => m.setTitle("后一天").setIcon("chevron-right").onClick(() => {
        this.planOffset += 1;
        this.render();
      }));
      menu.addSeparator();
      for (const sp of [1, 3, 7]) {
        const lbl = sp === 1 ? "仅今天" : `近${sp}天`;
        menu.addItem(m => m.setTitle((this.daySpan() === sp ? "✓ " : "") + lbl).onClick(async () => {
          this.store.getSettings().daySpan = sp;
          await this.saveSettings();
          this.render();
        }));
      }
      menu.addSeparator();
      menu.addItem(m => m.setTitle("复制今日日报").setIcon("copy").onClick(async () => {
        try {
          await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
          new external_obsidian_namespaceObject.Notice("今日日报已复制");
        } catch {}
      }));
    } else if (this.section === "week") {
      menu.addItem(m => m.setTitle("上一周").setIcon("chevron-left").onClick(() => {
        this.planOffset -= 7;
        this.render();
      }));
      menu.addItem(m => m.setTitle("回到本周").setIcon("calendar-days").onClick(() => {
        this.planOffset = 0;
        this.render();
      }));
      menu.addItem(m => m.setTitle("下一周").setIcon("chevron-right").onClick(() => {
        this.planOffset += 7;
        this.render();
      }));
    } else if (this.section === "month") {
      const y = this.monthCursor.getFullYear();
      const mIdx = this.monthCursor.getMonth();
      menu.addItem(m => m.setTitle("上一个月").setIcon("chevron-left").onClick(() => {
        this.monthCursor = new Date(y, mIdx - 1, 1);
        this.monthSelectedDate = fmtDate(this.monthCursor);
        this.needScrollMonthToSelected = true;
        this.render();
      }));
      menu.addItem(m => m.setTitle("回到本月").setIcon("calendar").onClick(() => {
        const d = new Date();
        this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1);
        this.monthSelectedDate = today();
        this.needScrollMonthToSelected = true;
        this.render();
      }));
      menu.addItem(m => m.setTitle("下一个月").setIcon("chevron-right").onClick(() => {
        this.monthCursor = new Date(y, mIdx + 1, 1);
        this.monthSelectedDate = fmtDate(this.monthCursor);
        this.needScrollMonthToSelected = true;
        this.render();
      }));
      menu.addSeparator();
      menu.addItem(m => m.setTitle(this.monthOnlyDone ? "✓ 仅看已完成" : "仅看已完成").onClick(() => {
        this.monthOnlyDone = !this.monthOnlyDone;
        this.render();
      }));
      menu.addItem(m => m.setTitle("复制本月月报").setIcon("copy").onClick(async () => {
        try {
          await navigator.clipboard.writeText(buildMonthlyMarkdownReport(this.store, y, mIdx));
          new external_obsidian_namespaceObject.Notice("本月月报已复制");
        } catch {}
      }));
    } else if (this.section === "schedule") {
      menu.addItem(m => m.setTitle("前一天").setIcon("chevron-left").onClick(() => {
        this.scheduleOffset -= 1;
        this.render();
      }));
      menu.addItem(m => m.setTitle("回到今天").setIcon("clock").onClick(() => {
        this.scheduleOffset = 0;
        this.render();
      }));
      menu.addItem(m => m.setTitle("后一天").setIcon("chevron-right").onClick(() => {
        this.scheduleOffset += 1;
        this.render();
      }));
    }
    if (this.section !== "month" && this.section !== "memo" && this.section !== "stats") {
      menu.addSeparator();
      menu.addItem(m => m.setTitle(this.hideDone() ? "显示已完成" : "隐藏已完成").setIcon("eye").onClick(async () => {
        const st = this.store.getSettings();
        st.hideDoneByView = st.hideDoneByView || {
          tasks: true,
          plan: true,
          month: false
        };
        st.hideDoneByView[this.hideKey()] = !this.hideDone();
        await this.saveSettings();
        this.render();
      }));
      if (this.section !== "schedule") {
        menu.addItem(m => m.setTitle(`切换排序（当前：${this.sortLabel()}）`).setIcon("arrow-up-down").onClick(async () => {
          const st = this.store.getSettings();
          const cur = this.sortMode();
          st.sortMode = cur === "smart" ? "time" : cur === "time" ? "manual" : "smart";
          await this.saveSettings();
          this.render();
        }));
        menu.addItem(m => m.setTitle(this.batchMode ? "退出批量模式" : "批量管理").setIcon("check-square").onClick(() => {
          this.batchMode = !this.batchMode;
          this.batchIds.clear();
          this.render();
        }));
      }
    }
    if (this.store.canUndo) {
      menu.addSeparator();
      menu.addItem(m => m.setTitle(`撤销：${this.store.lastUndoLabel}`).setIcon("undo-2").onClick(() => void this.doUndo()));
    }
    menu.showAtMouseEvent(ev);
  }
  buildHeader(el) {
    const titleWrap = el.createDiv("sx-title-wrap");
    const menuBtn = titleWrap.createEl("button", {
      cls: "sx-mobile-menu-btn",
      title: "菜单"
    });
    (0,external_obsidian_namespaceObject.setIcon)(menuBtn, "menu");
    menuBtn.addEventListener("click", () => {
      this.mobileNavOpen = !this.mobileNavOpen;
      this.render();
    });
    if (this.section === "single-list" && this.activeListName) {
      const l = this.store.list(this.activeListName);
      if (l) {
        const ic = titleWrap.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
        (0,external_obsidian_namespaceObject.setIcon)(ic, this.store.iconOf(l.name));
        ic.title = "更改图标与主题色";
        ic.addEventListener("click", () => new ListAppearanceModal(this.app, this.store, l.name).open());
        titleWrap.createDiv("sx-title").setText(l.name);
      } else {
        titleWrap.createDiv("sx-title").setText("清单");
      }
    } else {
      const s = SECTIONS.find(x => x.key === this.section);
      titleWrap.createDiv("sx-title").setText(s ? s.label : "时序");
    }
    const nav = el.createDiv("sx-nav");
    const navBtn = (label, fn, titleTip) => {
      const b = nav.createEl("button", {
        cls: "sx-btn",
        text: label
      });
      if (titleTip) b.title = titleTip;
      b.addEventListener("click", () => {
        fn();
        this.render();
      });
    };
    if (this.section === "list") {
      const layout = this.boardLayout();
      const sw = nav.createEl("button", {
        cls: "sx-btn",
        title: "切换专注列表与多列看板"
      });
      (0,external_obsidian_namespaceObject.setIcon)(sw.createSpan("sx-btn-ic"), layout === "list" ? "columns" : "list");
      sw.createSpan().setText(layout === "list" ? "看板" : "列表");
      sw.addEventListener("click", async () => {
        this.store.getSettings().boardLayout = layout === "list" ? "kanban" : "list";
        await this.saveSettings();
        this.render();
      });
    }
    if (this.section === "month") {
      const y = this.monthCursor.getFullYear();
      const m = this.monthCursor.getMonth();
      titleWrap.querySelector(".sx-title")?.setText(`${y}年${m + 1}月`);
      navBtn("‹", () => {
        this.monthCursor = new Date(y, m - 1, 1);
        this.monthSelectedDate = fmtDate(this.monthCursor);
        this.needScrollMonthToSelected = true;
      });
      navBtn("本月", () => {
        const d = new Date();
        this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1);
        this.monthSelectedDate = today();
        this.needScrollMonthToSelected = true;
      });
      navBtn("›", () => {
        this.monthCursor = new Date(y, m + 1, 1);
        this.monthSelectedDate = fmtDate(this.monthCursor);
        this.needScrollMonthToSelected = true;
      });
      const mRep = nav.createEl("button", {
        cls: "sx-btn",
        title: "复制本月月报（Markdown）"
      });
      (0,external_obsidian_namespaceObject.setIcon)(mRep.createSpan("sx-btn-ic"), "copy");
      mRep.createSpan().setText("月报");
      mRep.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(buildMonthlyMarkdownReport(this.store, y, m));
          new external_obsidian_namespaceObject.Notice(`${y}年${m + 1}月月报已复制到剪贴板`);
        } catch {
          new external_obsidian_namespaceObject.Notice("已生成月报");
        }
      });
    }
    if (this.section === "day") {
      navBtn("‹", () => this.planOffset -= 1);
      navBtn("今天", () => this.planOffset = 0);
      navBtn("›", () => this.planOffset += 1);
      const spanWrap = nav.createDiv("sx-seg-group");
      for (const sp of [1, 3, 7]) {
        const b = spanWrap.createEl("button", {
          cls: "sx-seg-btn" + (this.daySpan() === sp ? " is-on" : ""),
          text: sp === 1 ? "仅今天" : `近${sp}天`
        });
        b.addEventListener("click", async () => {
          this.store.getSettings().daySpan = sp;
          await this.saveSettings();
          this.render();
        });
      }
      const repBtn = nav.createEl("button", {
        cls: "sx-btn",
        title: "复制今日日报"
      });
      (0,external_obsidian_namespaceObject.setIcon)(repBtn.createSpan("sx-btn-ic"), "copy");
      repBtn.createSpan().setText("日报");
      repBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
          new external_obsidian_namespaceObject.Notice("今日日报已复制到剪贴板");
        } catch {
          new external_obsidian_namespaceObject.Notice("已生成日报");
        }
      });
    }
    if (this.section === "week") {
      navBtn("‹", () => this.planOffset -= 7);
      navBtn("本周", () => this.planOffset = 0);
      navBtn("›", () => this.planOffset += 7);
    }
    if (this.section === "schedule") {
      navBtn("‹", () => this.scheduleOffset -= 1);
      navBtn("今天", () => this.scheduleOffset = 0);
      navBtn("›", () => this.scheduleOffset += 1);
    }
    const isTaskView = this.section !== "memo" && this.section !== "stats";
    if (isTaskView) {
      if (this.section !== "schedule") {
        const sb = nav.createEl("button", {
          cls: "sx-btn sx-sort"
        });
        (0,external_obsidian_namespaceObject.setIcon)(sb.createSpan("sx-btn-ic"), "arrow-up-down");
        sb.createSpan().setText(this.sortLabel());
        sb.addEventListener("click", async () => {
          const st = this.store.getSettings();
          const cur = this.sortMode();
          st.sortMode = cur === "smart" ? "time" : cur === "time" ? "manual" : "smart";
          await this.saveSettings();
          this.render();
        });
      }
      if (this.section !== "month" && this.section !== "schedule") {
        const batchBtn = nav.createEl("button", {
          cls: "sx-btn" + (this.batchMode ? " is-active-btn" : "")
        });
        (0,external_obsidian_namespaceObject.setIcon)(batchBtn.createSpan("sx-btn-ic"), "check-square");
        batchBtn.createSpan().setText(this.batchMode ? "退出批量" : "批量");
        batchBtn.addEventListener("click", () => {
          this.batchMode = !this.batchMode;
          this.batchIds.clear();
          this.render();
        });
      }
      if (this.store.canUndo) {
        const undoBtn = nav.createEl("button", {
          cls: "sx-btn sx-undo-btn",
          title: this.store.lastUndoLabel
        });
        (0,external_obsidian_namespaceObject.setIcon)(undoBtn.createSpan("sx-btn-ic"), "undo-2");
        undoBtn.createSpan().setText("撤销");
        undoBtn.addEventListener("click", () => void this.doUndo());
      }
    }
    const right = el.createDiv("sx-header-right");
    if (isTaskView) {
      const mSearchBtn = right.createEl("button", {
        cls: "sx-mobile-search-btn" + (this.mobileSearchOpen || this.query ? " is-on" : ""),
        title: "搜索"
      });
      (0,external_obsidian_namespaceObject.setIcon)(mSearchBtn, "search");
      mSearchBtn.addEventListener("click", () => {
        this.mobileSearchOpen = !this.mobileSearchOpen;
        this.render();
        if (this.mobileSearchOpen) {
          const inp = this.contentEl.querySelector(".sx-search");
          inp?.focus();
        }
      });
      this.buildSearchBox(right, this.query, val => {
        this.query = val;
        const board = this.contentEl.querySelector(".sx-board");
        if (board) this.renderCurrentBoard(board);
      });
      if (this.section === "month") {
        const onlyDone = right.createEl("label", {
          cls: "sx-toggle"
        });
        const cb = onlyDone.createEl("input", {
          type: "checkbox"
        });
        cb.checked = this.monthOnlyDone;
        cb.addEventListener("change", () => {
          this.monthOnlyDone = cb.checked;
          this.render();
        });
        onlyDone.createSpan().setText("仅已完成");
      } else {
        const hide = right.createEl("label", {
          cls: "sx-toggle"
        });
        const cb = hide.createEl("input", {
          type: "checkbox"
        });
        cb.checked = this.hideDone();
        cb.addEventListener("change", async () => {
          const st = this.store.getSettings();
          st.hideDoneByView = st.hideDoneByView || {
            tasks: true,
            plan: true,
            month: false
          };
          st.hideDoneByView[this.hideKey()] = cb.checked;
          await this.saveSettings();
          this.render();
        });
        hide.createSpan().setText("隐藏已完成");
      }
      const mMoreBtn = right.createEl("button", {
        cls: "sx-mobile-more-btn",
        title: "更多选项"
      });
      (0,external_obsidian_namespaceObject.setIcon)(mMoreBtn, "ellipsis");
      mMoreBtn.addEventListener("click", ev => this.openMobileMoreMenu(ev));
      const hdrAdd = right.createEl("button", {
        cls: "sx-header-add",
        title: "新建事项 (N)"
      });
      (0,external_obsidian_namespaceObject.setIcon)(hdrAdd, "plus");
      hdrAdd.addEventListener("click", () => this.openContextAddModal());
    } else if (this.section === "memo") {
      this.buildSearchBox(right, this.memoQuery, val => {
        this.memoQuery = val;
        const board = this.contentEl.querySelector(".sx-board");
        if (board) void this.renderMemo(board);
      });
    }
  }
  buildSearchBox(parent, initial, onChange) {
    const wrap = parent.createDiv("sx-search-wrap" + (this.mobileSearchOpen || initial ? " is-mobile-open" : ""));
    (0,external_obsidian_namespaceObject.setIcon)(wrap.createSpan("sx-search-ic"), "search");
    const input = wrap.createEl("input", {
      cls: "sx-search",
      type: "text",
      placeholder: ""
    });
    input.value = initial;
    const clearBtn = wrap.createEl("button", {
      cls: "sx-search-clear",
      text: "×",
      title: "清空"
    });
    clearBtn.style.display = initial ? "flex" : "none";
    input.addEventListener("input", () => {
      const v = input.value.trim();
      clearBtn.style.display = v ? "flex" : "none";
      onChange(v);
    });
    clearBtn.addEventListener("click", () => {
      input.value = "";
      clearBtn.style.display = "none";
      onChange("");
      input.focus();
    });
    wrap.addEventListener("mousedown", ev => {
      if (ev.target === wrap) {
        ev.preventDefault();
        input.focus();
      }
    });
  }
  buildFilterBar(el) {
    for (const f of QUICK_FILTERS) {
      const pill = el.createEl("button", {
        cls: "sx-filter-pill" + (this.quickFilter === f.key && !this.activeTag ? " is-active" : ""),
        text: f.label
      });
      pill.addEventListener("click", () => {
        this.quickFilter = f.key;
        this.activeTag = null;
        this.render();
      });
    }
    const tags = this.store.allTags().slice(0, 8);
    if (tags.length) {
      el.createSpan("sx-filter-sep");
      for (const item of tags) {
        const pill = el.createEl("button", {
          cls: "sx-filter-pill sx-filter-tag" + (this.activeTag === item.tag ? " is-active" : ""),
          text: `#${item.tag}`
        });
        pill.addEventListener("click", () => {
          this.activeTag = this.activeTag === item.tag ? null : item.tag;
          this.render();
        });
      }
    }
  }

  /** 四象限专属多维筛选条：按清单、日期范围、是否指定日期、具体某一天 */
  buildQuadFilterBar(el) {
    // 1. 清单下拉筛选
    const sel = el.createEl("select", {
      cls: "sx-quad-filter-sel"
    });
    sel.createEl("option", {
      value: "",
      text: "全部清单"
    });
    for (const l of this.store.lists) {
      sel.createEl("option", {
        value: l.name,
        text: l.name
      });
    }
    sel.value = this.quadListFilter && this.store.list(this.quadListFilter) ? this.quadListFilter : "";
    sel.addEventListener("change", () => {
      this.quadListFilter = sel.value;
      this.render();
    });
    el.createSpan("sx-filter-sep");

    // 2. 日期与排期状态胶囊
    const dateOpts = [{
      key: "all",
      label: "全部"
    }, {
      key: "today",
      label: "今天"
    }, {
      key: "week",
      label: "本周"
    }, {
      key: "month",
      label: "本月"
    }, {
      key: "overdue",
      label: "已顺延"
    }, {
      key: "dated",
      label: "有日期"
    }, {
      key: "undated",
      label: "无日期"
    }];
    for (const o of dateOpts) {
      const p = el.createEl("button", {
        cls: "sx-filter-pill" + (this.quadDateFilter === o.key ? " is-active" : ""),
        text: o.label
      });
      p.addEventListener("click", () => {
        this.quadDateFilter = o.key;
        this.quadCustomDate = "";
        this.render();
      });
    }
    el.createSpan("sx-filter-sep");

    // 3. 指定具体日期选择器
    const dateInp = el.createEl("input", {
      cls: "sx-quad-date-input" + (this.quadDateFilter === "custom" ? " is-active" : ""),
      type: "date",
      value: this.quadCustomDate,
      title: "按指定日期筛选"
    });
    dateInp.addEventListener("change", () => {
      if (dateInp.value) {
        this.quadCustomDate = dateInp.value;
        this.quadDateFilter = "custom";
      } else {
        this.quadCustomDate = "";
        this.quadDateFilter = "all";
      }
      this.render();
    });

    // 有任意筛选条件时展示一键重置 + 命中总数
    if (this.quadListFilter || this.quadDateFilter !== "all" || this.activeTag) {
      const reset = el.createEl("button", {
        cls: "sx-filter-pill sx-filter-reset",
        text: "重置"
      });
      reset.addEventListener("click", () => {
        this.quadListFilter = "";
        this.quadDateFilter = "all";
        this.quadCustomDate = "";
        this.activeTag = null;
        this.render();
      });
      const hideDone = !this.query && this.hideDone();
      let matched = 0;
      for (const l of this.store.lists) {
        if (this.quadListFilter && l.name !== this.quadListFilter) continue;
        for (const t of l.tasks) {
          if ((!hideDone || t.status === " ") && this.matchesQuadDateFilter(t) && this.matchesQuery(t, l.name)) matched++;
        }
      }
      el.createSpan("sx-quad-match-cnt").setText(`共 ${matched} 项`);
    }
  }
  matchesQuadDateFilter(t) {
    if (this.quadDateFilter === "all") return true;
    const now = today();
    const nowObj = parseDate(now);
    switch (this.quadDateFilter) {
      case "today":
        return !!(t.due && (t.due === now || t.due < now && t.status === " "));
      case "week":
        {
          const mon = fmtDate(addDays(nowObj, -((nowObj.getDay() + 6) % 7)));
          const sun = fmtDate(addDays(parseDate(mon), 6));
          return !!(t.due && (t.due >= mon && t.due <= sun || t.due < mon && t.status === " "));
        }
      case "month":
        {
          const prefix = now.slice(0, 7) + "-";
          return !!(t.due && t.due.startsWith(prefix));
        }
      case "overdue":
        return t.status === " " && (t.postponed > 0 || overdueDays(t.due, now) > 0);
      case "dated":
        return !!t.due;
      case "undated":
        return !t.due;
      case "custom":
        return !!this.quadCustomDate && t.due === this.quadCustomDate;
      default:
        return true;
    }
  }
  buildActiveFilterBanner(el) {
    if (this.activeTag) {
      const p = el.createEl("button", {
        cls: "sx-filter-pill sx-filter-tag is-active",
        text: `#${this.activeTag} ×`
      });
      p.addEventListener("click", () => {
        this.activeTag = null;
        this.render();
      });
    }
    if (this.query) {
      const p = el.createEl("button", {
        cls: "sx-filter-pill is-active",
        text: `「${this.query}」 ×`
      });
      p.addEventListener("click", () => {
        this.query = "";
        this.render();
      });
    }
  }
  syncBatchDom() {
    this.contentEl.querySelectorAll(".sx-task[data-id]").forEach(el => {
      const id = el.dataset.id || "";
      const on = this.batchIds.has(id);
      el.classList.toggle("is-selected", on);
      const cb = el.querySelector(".sx-batch-chk");
      if (cb) cb.checked = on;
    });
    const bar = this.contentEl.querySelector(".sx-batchbar");
    if (bar) {
      bar.empty();
      this.buildBatchBar(bar);
    }
  }
  buildBatchBar(el) {
    const ids = [...this.batchIds];
    el.createSpan("sx-batch-count").setText(`已选择 ${ids.length} 项`);
    const acts = el.createDiv("sx-batch-acts");
    const run = async (fn, msg) => {
      if (!ids.length) return;
      const n = await fn();
      this.batchIds.clear();
      this.batchMode = false;
      if (n > 0) new external_obsidian_namespaceObject.Notice(msg(n));
    };
    acts.createEl("button", {
      cls: "sx-btn-primary sx-btn-xs",
      text: "完成"
    }).addEventListener("click", () => void run(() => this.store.batchComplete(ids), n => `已完成 ${n} 条事项`));
    acts.createEl("button", {
      cls: "sx-btn sx-btn-xs",
      text: "今天"
    }).addEventListener("click", () => void run(() => this.store.batchPostpone(ids, today()), n => `已将 ${n} 条改期到今天`));
    acts.createEl("button", {
      cls: "sx-btn sx-btn-xs",
      text: "明天"
    }).addEventListener("click", () => void run(() => this.store.batchPostpone(ids, fmtDate(addDays(parseDate(today()), 1))), n => `已将 ${n} 条改期到明天`));
    const moveSel = acts.createEl("select", {
      cls: "sx-btn sx-btn-xs"
    });
    moveSel.createEl("option", {
      value: "",
      text: "移动到…"
    });
    for (const l of this.store.lists) moveSel.createEl("option", {
      value: l.name,
      text: l.name
    });
    moveSel.addEventListener("change", () => {
      if (!moveSel.value) return;
      const target = moveSel.value;
      void run(() => this.store.batchMove(ids, target), n => `已移动 ${n} 条到「${target}」`);
    });
    acts.createEl("button", {
      cls: "sx-btn sx-btn-xs sx-btn-danger",
      text: "删除"
    }).addEventListener("click", () => void run(() => this.store.batchDelete(ids), n => `已删除 ${n} 条事项`));
  }

  // ---------- 过滤逻辑 ----------

  matchesQuery(t, listName) {
    if (this.activeTag && !(t.tags || []).includes(this.activeTag)) return false;
    if (!this.query) return true;
    const q = this.query.toLowerCase();
    if (listName && listName.toLowerCase().includes(q)) return true;
    if (t.title.toLowerCase().includes(q)) return true;
    if ((t.tags || []).some(tag => ("#" + tag).toLowerCase().includes(q))) return true;
    if (t.note.some(n => n.toLowerCase().includes(q))) return true;
    return t.children.some(c => this.matchesQuery(c, listName));
  }
  matchesQuickFilter(t) {
    if (this.section !== "list" && this.section !== "single-list" || this.quickFilter === "all") return true;
    const now = today();
    switch (this.quickFilter) {
      case "important":
        return t.important;
      case "urgent":
        return t.urgent;
      case "today":
        return t.due === now;
      case "overdue":
        return (t.postponed > 0 || overdueDays(t.due, now) > 0) && t.status === " ";
      case "repeat":
        return !!t.repeat;
      default:
        return true;
    }
  }
  visibleInBoard(t, listName) {
    if (!this.query && this.hideDone() && t.status !== " ") return false;
    if (!this.matchesQuickFilter(t)) return false;
    return this.matchesQuery(t, listName);
  }

  // ---------- 1.「全部」：专注列表模式（默认） & 多列看板模式 ----------

  renderFocusedAllList(board) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "all:list";
    for (const l of this.store.lists) {
      const ordered = this.sortRows(l.tasks.map(task => ({
        list: l,
        task
      }))).filter(r => this.visibleInBoard(r.task, l.name));
      const openCount = ordered.filter(r => r.task.status === " ").length;
      if ((this.query || this.activeTag || this.quickFilter !== "all") && !ordered.length) continue;
      const sec = wrap.createDiv("sx-list-section");
      sec.dataset.list = l.name;
      this.bindListDropTarget(sec, l.name);
      const collapsed = this.collapsedGroups.has(`all:${l.name}`);
      const head = sec.createDiv("sx-list-sec-head");
      const chev = head.createSpan("sx-agenda-chev");
      (0,external_obsidian_namespaceObject.setIcon)(chev, collapsed ? "chevron-right" : "chevron-down");
      const ic = head.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
      (0,external_obsidian_namespaceObject.setIcon)(ic, this.store.iconOf(l.name));
      ic.addEventListener("click", ev => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });
      head.createSpan("sx-col-name").setText(l.name);
      head.createSpan("sx-col-count").setText(String(openCount));
      const addSecBtn = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在「${l.name}」新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(addSecBtn, "plus");
      addSecBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openContextAddModal({
          defaultList: l.name
        });
      });
      const more = head.createSpan("sx-col-more");
      (0,external_obsidian_namespaceObject.setIcon)(more, "ellipsis");
      more.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openListMenu(ev, l);
      });
      head.addEventListener("click", () => {
        if (this.collapsedGroups.has(`all:${l.name}`)) this.collapsedGroups.delete(`all:${l.name}`);else this.collapsedGroups.add(`all:${l.name}`);
        this.render();
      });
      if (!collapsed) {
        const body = sec.createDiv("sx-list-sec-body");
        this.renderTaskGroup(body, ordered, `all:${l.name}`, l.name);
      }
    }
  }
  renderSingleList(board) {
    board.classList.add("sx-single-col-board");
    const l = this.activeListName && this.store.list(this.activeListName) || this.store.lists[0];
    if (!l) return;
    this.activeListName = l.name;
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = `single:${l.name}`;
    const card = wrap.createDiv("sx-list-section");
    card.dataset.list = l.name;
    const ordered = this.sortRows(l.tasks.map(task => ({
      list: l,
      task
    }))).filter(r => this.visibleInBoard(r.task, l.name));
    const body = card.createDiv("sx-list-sec-body");
    this.renderTaskGroup(body, ordered, `single:${l.name}`, l.name);
  }
  renderKanbanBoard(board) {
    // 汇总列
    const allItems = [];
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (this.visibleInBoard(t)) allItems.push({
          list: l,
          task: t
        });
      }
    }
    const sortedAll = this.sortRows(allItems);
    const allCol = board.createDiv("sx-col sx-col-all");
    const allHead = allCol.createDiv("sx-col-head");
    (0,external_obsidian_namespaceObject.setIcon)(allHead.createSpan("sx-col-head-ic"), "layers");
    allHead.createSpan("sx-col-name").setText("全部");
    allHead.createSpan("sx-col-count").setText(String(sortedAll.filter(it => it.task.status === " ").length));
    const allBody = allCol.createDiv("sx-col-body");
    allBody.dataset.scrollKey = "col:__all__";
    this.renderTaskGroup(allBody, sortedAll, "col:__all__");
    for (const l of this.store.lists) {
      const col = board.createDiv("sx-col");
      col.dataset.list = l.name;
      this.bindListDropTarget(col, l.name);
      const head = col.createDiv("sx-col-head");
      head.draggable = true;
      this.bindColumnDrag(head, col, l.name);
      const iconBadge = head.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
      (0,external_obsidian_namespaceObject.setIcon)(iconBadge, this.store.iconOf(l.name));
      iconBadge.addEventListener("click", ev => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });
      head.createSpan("sx-col-name").setText(l.name);
      const ordered = this.sortRows(l.tasks.map(task => ({
        list: l,
        task
      }))).filter(r => this.visibleInBoard(r.task));
      head.createSpan("sx-col-count").setText(String(ordered.filter(r => r.task.status === " ").length));
      const addColBtn = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在「${l.name}」新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(addColBtn, "plus");
      addColBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openContextAddModal({
          defaultList: l.name
        });
      });
      const more = head.createSpan("sx-col-more");
      (0,external_obsidian_namespaceObject.setIcon)(more, "ellipsis");
      more.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openListMenu(ev, l);
      });
      const listEl = col.createDiv("sx-col-body");
      listEl.dataset.scrollKey = `col:${l.name}`;
      this.renderTaskGroup(listEl, ordered, `col:${l.name}`, l.name);
    }
    const addCol = board.createDiv("sx-col sx-col-add");
    (0,external_obsidian_namespaceObject.setIcon)(addCol.createSpan("sx-add-ic"), "plus");
    addCol.createSpan().setText("新建清单");
    addCol.addEventListener("click", () => this.promptNewList());
  }

  // ---------- 2.「待排期（收集箱）」：专门沉淀无日期事项 ----------

  renderUndatedInbox(board) {
    board.classList.add("sx-single-col-board");
    const hideDone = !this.query && this.hideDone();
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "undated:main";
    let totalShown = 0;
    for (const l of this.store.lists) {
      const rows = this.sortRows(l.tasks.filter(t => !t.due && (!hideDone || t.status === " ") && this.matchesQuery(t, l.name)).map(task => ({
        list: l,
        task
      })));
      if (!rows.length) continue;
      totalShown += rows.length;
      const sec = wrap.createDiv("sx-list-section");
      const head = sec.createDiv("sx-list-sec-head");
      const ic = head.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
      (0,external_obsidian_namespaceObject.setIcon)(ic, this.store.iconOf(l.name));
      head.createSpan("sx-col-name").setText(l.name);
      head.createSpan("sx-col-count").setText(String(rows.filter(r => r.task.status === " ").length));
      const body = sec.createDiv("sx-list-sec-body");
      this.renderTaskGroup(body, rows, `undated:${l.name}`, l.name);
    }
    if (!totalShown) this.renderEmpty(wrap, "暂无待排期事项");
  }

  // ---------- 3.「我的一天」：时光序式临近多日层叠聚焦流 ----------

  renderMultiDayStack(board) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "day:stack";
    const todayStr = today();
    const base = addDays(parseDate(todayStr), this.planOffset);
    const span = this.daySpan();
    const hideDone = this.hideDone();
    for (let i = 0; i < span; i++) {
      const dateObj = addDays(base, i);
      const d = fmtDate(dateObj);
      const isToday = d === todayStr;
      const allForDay = [];
      for (const l of this.store.lists) {
        for (const t of l.tasks) {
          if (!this.matchesQuery(t)) continue;
          if (t.due === d) allForDay.push({
            list: l,
            task: t
          });else if (isToday && t.due && t.due < d && t.status === " ") allForDay.push({
            list: l,
            task: t
          });
        }
      }
      const openCount = allForDay.filter(r => r.task.status === " ").length;
      const doneCount = allForDay.filter(r => r.task.status === "x").length;
      const totalCount = allForDay.length;
      const visibleRows = this.sortRows(allForDay.filter(r => !hideDone || r.task.status === " "));
      const card = wrap.createDiv("sx-day-card" + (isToday ? " is-today" : "") + (i === 0 ? " is-primary-day" : ""));
      this.bindDateDropTarget(card, d);
      const collapsed = i > 0 && this.collapsedGroups.has(`day:${d}`);
      const head = card.createDiv("sx-day-card-head");
      if (i > 0) {
        const chev = head.createSpan("sx-agenda-chev");
        (0,external_obsidian_namespaceObject.setIcon)(chev, collapsed ? "chevron-right" : "chevron-down");
        head.style.cursor = "pointer";
        head.addEventListener("click", () => {
          if (this.collapsedGroups.has(`day:${d}`)) this.collapsedGroups.delete(`day:${d}`);else this.collapsedGroups.add(`day:${d}`);
          this.render();
        });
      }
      const md = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
      const rel = d === todayStr ? "今天" : diffDays(todayStr, d) === 1 ? "明天" : diffDays(todayStr, d) === 2 ? "后天" : "";
      head.createSpan("sx-day-card-title").setText(rel ? `${rel} · ${md} ${WEEKDAYS[dateObj.getDay()]}` : `${md} ${WEEKDAYS[dateObj.getDay()]}`);
      head.createSpan("sx-col-count").setText(String(openCount));
      const dayAdd = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在 ${d} 新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(dayAdd, "plus");
      dayAdd.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openContextAddModal({
          dateStr: d
        });
      });
      if (i === 0 && totalCount > 0) {
        const pct = Math.round(doneCount / totalCount * 100);
        const prog = card.createDiv("sx-day-progress");
        const bar = prog.createDiv("sx-day-progress-bar");
        bar.createDiv("sx-day-progress-fill").style.width = `${pct}%`;
        prog.createSpan("sx-day-progress-text").setText(`${doneCount}/${totalCount} (${pct}%)`);
      }
      if (!collapsed) {
        const body = card.createDiv("sx-day-card-body");
        if (!visibleRows.length) body.createDiv("sx-empty sx-empty-compact").setText("暂无事项");else for (const r of visibleRows) this.buildTask(body, r.list, r.task, 0);
      }
    }
  }

  // ---------- 4.「我的一周」：单列纵向清爽排布（告别 7 竖列大片空白） ----------

  renderWeekSingleColumn(board) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "week:stream";
    const todayStr = today();
    const base = addDays(parseDate(todayStr), this.planOffset);
    const monday = addDays(base, -((base.getDay() + 6) % 7));
    const hideDone = this.hideDone();
    for (let i = 0; i < 7; i++) {
      const dateObj = addDays(monday, i);
      const d = fmtDate(dateObj);
      const isToday = d === todayStr;
      const rows = [];
      for (const l of this.store.lists) {
        for (const t of l.tasks) {
          if (!this.matchesQuery(t)) continue;
          if (hideDone && t.status !== " ") continue;
          if (t.due === d) rows.push({
            list: l,
            task: t
          });else if (isToday && t.due && t.due < d && t.status === " ") rows.push({
            list: l,
            task: t
          });
        }
      }
      const sorted = this.sortRows(rows);
      const openCount = sorted.filter(r => r.task.status === " ").length;
      const card = wrap.createDiv("sx-day-card" + (isToday ? " is-today" : ""));
      this.bindDateDropTarget(card, d);
      const head = card.createDiv("sx-day-card-head");
      const md = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
      head.createSpan("sx-day-card-title").setText(`${WEEKDAYS[dateObj.getDay()]} · ${md}${isToday ? "（今天）" : ""}`);
      head.createSpan("sx-col-count").setText(String(openCount));
      const wkAdd = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在 ${d} 新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(wkAdd, "plus");
      wkAdd.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openContextAddModal({
          dateStr: d
        });
      });
      const body = card.createDiv("sx-day-card-body");
      if (!sorted.length) body.createDiv("sx-empty sx-empty-compact").setText("暂无事项");else for (const r of sorted) this.buildTask(body, r.list, r.task, 0);
    }
  }

  // ---------- 5.「我的一月」：左侧紧凑绿色完成度热力月历（无农历节气）+ 右侧连续滚动明细流 ----------

  renderMonthHeatmap(board) {
    board.classList.add("sx-month-board");
    const y = this.monthCursor.getFullYear();
    const m = this.monthCursor.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const todayStr = today();

    // 确保 monthSelectedDate 落在当前展示的月份内
    const monthPrefix = `${y}-${pad(m + 1)}-`;
    if (!this.monthSelectedDate.startsWith(monthPrefix)) {
      this.monthSelectedDate = todayStr.startsWith(monthPrefix) ? todayStr : `${monthPrefix}01`;
    }

    // 按日期归集整月任务（完成记录优先归入 completedAt，未完成归入 due）
    const byDay = new Map();
    const doneCountByDay = new Map();
    const openCountByDay = new Map();
    let monthDoneTotal = 0;
    let activeDays = 0;
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (!this.matchesQuery(t)) continue;
        const bucketDate = t.status === "x" && t.completedAt ? t.completedAt : t.due;
        if (!bucketDate || !bucketDate.startsWith(monthPrefix)) continue;
        if (!byDay.has(bucketDate)) byDay.set(bucketDate, []);
        byDay.get(bucketDate).push({
          list: l,
          task: t
        });
        if (t.status === "x") {
          doneCountByDay.set(bucketDate, (doneCountByDay.get(bucketDate) || 0) + 1);
          monthDoneTotal++;
        } else if (t.status === " ") {
          openCountByDay.set(bucketDate, (openCountByDay.get(bucketDate) || 0) + 1);
        }
      }
    }
    for (const c of doneCountByDay.values()) if (c > 0) activeDays++;
    const split = board.createDiv("sx-month-split");

    // 左侧：紧凑绿色热力月历面板（不显示农历与节气）
    const left = split.createDiv("sx-hm-panel");
    const summary = left.createDiv("sx-hm-summary");
    const sumLeft = summary.createDiv("sx-hm-sum-left");
    sumLeft.createDiv("sx-hm-stat").setText(`本月完成 ${monthDoneTotal} 项`);
    sumLeft.createDiv("sx-hm-stat-sub").setText(`活跃 ${activeDays} 天`);
    const mNav = summary.createDiv("sx-hm-mobile-nav");
    mNav.createEl("button", {
      cls: "sx-hm-mnav-btn",
      text: "‹"
    }).addEventListener("click", () => {
      this.monthCursor = new Date(y, m - 1, 1);
      this.monthSelectedDate = fmtDate(this.monthCursor);
      this.needScrollMonthToSelected = true;
      this.render();
    });
    mNav.createEl("button", {
      cls: "sx-hm-mnav-btn",
      text: "本月"
    }).addEventListener("click", () => {
      const d = new Date();
      this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1);
      this.monthSelectedDate = today();
      this.needScrollMonthToSelected = true;
      this.render();
    });
    mNav.createEl("button", {
      cls: "sx-hm-mnav-btn",
      text: "›"
    }).addEventListener("click", () => {
      this.monthCursor = new Date(y, m + 1, 1);
      this.monthSelectedDate = fmtDate(this.monthCursor);
      this.needScrollMonthToSelected = true;
      this.render();
    });
    const calGrid = left.createDiv("sx-hm-grid");
    for (const w of ["一", "二", "三", "四", "五", "六", "日"]) {
      calGrid.createDiv("sx-hm-wd").setText(w);
    }
    for (let i = 0; i < offset; i++) calGrid.createDiv("sx-hm-cell is-blank");
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
      const doneN = doneCountByDay.get(ds) || 0;
      const openN = openCountByDay.get(ds) || 0;
      const level = doneN === 0 ? 0 : doneN === 1 ? 1 : doneN === 2 ? 2 : doneN <= 4 ? 3 : 4;
      const cell = calGrid.createDiv(`sx-hm-cell hm-${level}` + (ds === todayStr ? " is-today" : "") + (ds === this.monthSelectedDate ? " is-selected" : ""));
      cell.title = `${ds}：已完成 ${doneN} 项，待办 ${openN} 项`;
      this.bindDateDropTarget(cell, ds);
      cell.createSpan("sx-hm-num").setText(String(d));
      if (openN > 0) cell.createSpan("sx-hm-open-dot");
      cell.addEventListener("click", () => {
        this.monthSelectedDate = ds;
        this.needScrollMonthToSelected = true;
        this.render();
      });
    }

    // 热力图例
    const legend = left.createDiv("sx-hm-legend");
    legend.createSpan().setText("少");
    for (let lv = 0; lv <= 4; lv++) legend.createSpan(`sx-hm-leg-box hm-${lv}`);
    legend.createSpan().setText("多");

    // 右侧：整月连续滚动明细流（选中日居中显示，上边为前一天，下边为后一天）
    const right = split.createDiv("sx-month-stream");
    right.dataset.scrollKey = `month-stream:${y}-${m}`;
    const selDateObj = parseDate(this.monthSelectedDate);
    const prevDs = fmtDate(addDays(selDateObj, -1));
    const nextDs = fmtDate(addDays(selDateObj, 1));

    // 整月按日渲染：包含本月所有有任务的日期 + 选中日及其前后紧邻的两天，保证上下上下文连续完整
    const renderDates = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
      if (byDay.has(ds) || ds === this.monthSelectedDate || ds === prevDs || ds === nextDs) {
        renderDates.push(ds);
      }
    }
    for (const ds of renderDates) {
      const dObj = parseDate(ds);
      const rawRows = byDay.get(ds) || [];
      const rows = this.sortRows(this.monthOnlyDone ? rawRows.filter(r => r.task.status === "x") : rawRows);
      const doneN = rows.filter(r => r.task.status === "x").length;
      const openN = rows.filter(r => r.task.status === " ").length;
      const isSelected = ds === this.monthSelectedDate;
      const card = right.createDiv("sx-month-day-card" + (isSelected ? " is-active-day" : "") + (ds === todayStr ? " is-today" : ""));
      card.dataset.date = ds;
      this.bindDateDropTarget(card, ds);
      const head = card.createDiv("sx-day-card-head");
      head.createSpan("sx-day-card-title").setText(`${dObj.getMonth() + 1}月${dObj.getDate()}日 ${WEEKDAYS[dObj.getDay()]}${ds === todayStr ? " · 今天" : ""}`);
      const badgeText = doneN > 0 ? `完成 ${doneN}` + (openN > 0 ? ` · 待办 ${openN}` : "") : openN > 0 ? `待办 ${openN}` : "空闲";
      head.createSpan("sx-col-count").setText(badgeText);
      const mAdd = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在 ${ds} 新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(mAdd, "plus");
      mAdd.addEventListener("click", ev => {
        ev.stopPropagation();
        this.openContextAddModal({
          dateStr: ds
        });
      });
      const body = card.createDiv("sx-day-card-body");
      if (!rows.length) {
        body.createDiv("sx-empty sx-empty-compact").setText("当日无事项");
      } else {
        for (const r of rows) this.buildTask(body, r.list, r.task, 0);
      }
    }
  }

  // ---------- 6.「日程」方案 B：小时级时间轴视图（07:00–23:00） ----------

  renderHourlySchedule(board) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-timeline-wrap");
    wrap.dataset.scrollKey = "schedule:timeline";
    const todayStr = today();
    const dateObj = addDays(parseDate(todayStr), this.scheduleOffset);
    const dStr = fmtDate(dateObj);
    const isToday = dStr === todayStr;
    const hideDone = this.hideDone();
    const dayHead = wrap.createDiv("sx-timeline-datebar");
    dayHead.createSpan("sx-timeline-date").setText(`${dStr} ${WEEKDAYS[dateObj.getDay()]}${isToday ? " · 今天" : ""}`);
    const allDayRows = [];
    const byHour = new Map();
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (hideDone && t.status !== " ") continue;
        if (!this.matchesQuery(t)) continue;
        const matchDay = t.due === dStr || isToday && t.due && t.due < dStr && t.status === " ";
        if (!matchDay) continue;
        if (t.time) {
          const h = Math.max(7, Math.min(23, Number(t.time.split(":")[0]) || 9));
          if (!byHour.has(h)) byHour.set(h, []);
          byHour.get(h).push({
            list: l,
            task: t
          });
        } else {
          allDayRows.push({
            list: l,
            task: t
          });
        }
      }
    }

    // 全天 / 未定具体时间区（可拖到下方小时槽位自动设时间）
    const allDayCard = wrap.createDiv("sx-timeline-allday");
    const adHead = allDayCard.createDiv("sx-timeline-allday-head");
    adHead.createSpan().setText("全天 / 未定时间");
    adHead.createSpan("sx-col-count").setText(String(allDayRows.length));
    if (allDayRows.length) {
      const adBody = allDayCard.createDiv("sx-timeline-allday-body");
      for (const r of this.sortRows(allDayRows)) this.buildTask(adBody, r.list, r.task, 0);
    }

    // 07:00 - 23:00 小时级时间轴
    const grid = wrap.createDiv("sx-timeline-grid");
    const nowHour = new Date().getHours();
    const nowMin = new Date().getMinutes();
    for (let h = 7; h <= 23; h++) {
      const hourStr = `${pad(h)}:00`;
      const row = grid.createDiv("sx-tl-row" + (isToday && h === nowHour ? " is-now-hour" : ""));
      row.createDiv("sx-tl-label").setText(hourStr);
      const slot = row.createDiv("sx-tl-slot");
      if (isToday && h === nowHour) {
        const line = slot.createDiv("sx-tl-nowline");
        line.style.top = `${Math.round(nowMin / 60 * 100)}%`;
      }

      // 拖拽任务到该小时槽位 → 自动设为该日期 + HH:00
      slot.addEventListener("dragover", ev => {
        if (ev.dataTransfer?.types.includes("text/shixu-task")) {
          ev.preventDefault();
          slot.classList.add("is-drag-over");
        }
      });
      slot.addEventListener("dragleave", () => slot.classList.remove("is-drag-over"));
      slot.addEventListener("drop", async ev => {
        slot.classList.remove("is-drag-over");
        const taskId = ev.dataTransfer?.getData("text/shixu-task");
        if (taskId) {
          ev.preventDefault();
          await this.store.update(taskId, {
            due: dStr,
            time: hourStr
          });
          new external_obsidian_namespaceObject.Notice(`已排期至 ${hourStr}`);
        }
      });

      // 单击空白槽位直接在该时间点新建日程
      slot.addEventListener("click", ev => {
        if (ev.target !== slot) return;
        new AddTaskModal(this.app, this.store, {
          dateStr: dStr,
          timeStr: hourStr,
          defaultList: this.lastAddList,
          onDone: ln => this.lastAddList = ln
        }).open();
      });
      const items = (byHour.get(h) || []).sort((a, b) => (a.task.time || "").localeCompare(b.task.time || ""));
      for (const r of items) {
        const block = slot.createDiv("sx-tl-event c-" + this.store.colorOf(r.list.name) + (r.task.status !== " " ? " is-done" : ""));
        this.bindTaskDrag(block, r.task.id);
        const chk = block.createEl("button", {
          cls: "sx-circle c-" + this.store.colorOf(r.list.name)
        });
        chk.setText(r.task.status === "x" ? "✓" : r.task.status === "-" ? "✕" : "");
        chk.addEventListener("click", ev => {
          ev.stopPropagation();
          void this.store.toggle(r.task.id);
        });
        block.createSpan("sx-tl-time").setText(r.task.time || hourStr);
        block.createSpan("sx-tl-title").setText(r.task.title);
        block.addEventListener("click", ev => {
          ev.stopPropagation();
          this.selectedId = r.task.id;
          this.render();
        });
      }
    }
  }

  // ---------- 7.「四象限」（支持单象限全屏放大聚焦） ----------

  renderQuadrant(board) {
    const hideDone = !this.query && this.hideDone();
    const quads = [{
      title: "重要且紧急",
      idx: "Ⅰ",
      cls: "q1",
      imp: true,
      urg: true,
      test: t => t.important && t.urgent
    }, {
      title: "重要不紧急",
      idx: "Ⅱ",
      cls: "q2",
      imp: true,
      urg: false,
      test: t => t.important && !t.urgent
    }, {
      title: "紧急不重要",
      idx: "Ⅲ",
      cls: "q3",
      imp: false,
      urg: true,
      test: t => !t.important && t.urgent
    }, {
      title: "不重要不紧急",
      idx: "Ⅳ",
      cls: "q4",
      imp: false,
      urg: false,
      test: t => !t.important && !t.urgent
    }];
    const grid = board.createDiv("sx-quad-grid" + (this.expandedQuad ? " is-zoomed" : ""));
    for (const q of quads) {
      if (this.expandedQuad && this.expandedQuad !== q.cls) continue;
      const card = grid.createDiv("sx-quad-card " + q.cls);
      card.addEventListener("dragover", ev => {
        if (ev.dataTransfer?.types.includes("text/shixu-task")) {
          ev.preventDefault();
          card.classList.add("is-drag-over");
        }
      });
      card.addEventListener("dragleave", ev => {
        if (!card.contains(ev.relatedTarget)) card.classList.remove("is-drag-over");
      });
      card.addEventListener("drop", async ev => {
        card.classList.remove("is-drag-over");
        const taskId = ev.dataTransfer?.getData("text/shixu-task");
        if (taskId) {
          ev.preventDefault();
          await this.store.update(taskId, {
            important: q.imp,
            urgent: q.urg
          });
          new external_obsidian_namespaceObject.Notice(`已移入「${q.title}」`);
        }
      });
      const head = card.createDiv("sx-quad-head");
      head.createSpan("sx-quad-idx").setText(q.idx);
      head.createSpan("sx-quad-title").setText(q.title);
      const rows = [];
      for (const l of this.store.lists) {
        if (this.quadListFilter && l.name !== this.quadListFilter) continue;
        for (const t of l.tasks) {
          if ((!hideDone || t.status === " ") && q.test(t) && this.matchesQuadDateFilter(t) && this.matchesQuery(t)) {
            rows.push({
              list: l,
              task: t
            });
          }
        }
      }
      const sorted = this.sortRows(rows);
      head.createSpan("sx-col-count").setText(String(sorted.filter(r => r.task.status === " ").length));
      const addDefaultDate = this.quadDateFilter === "today" ? today() : this.quadDateFilter === "custom" ? this.quadCustomDate : undefined;
      const qAddBtn = head.createEl("button", {
        cls: "sx-sec-add-btn",
        title: `在「${q.title}」新建事项`
      });
      (0,external_obsidian_namespaceObject.setIcon)(qAddBtn, "plus");
      qAddBtn.addEventListener("click", () => {
        this.openContextAddModal({
          dateStr: addDefaultDate,
          important: q.imp,
          urgent: q.urg,
          defaultList: this.quadListFilter || null
        });
      });
      const zoomBtn = head.createEl("button", {
        cls: "sx-icon-btn sx-quad-zoom",
        title: this.expandedQuad ? "还原 2×2" : "聚焦此象限"
      });
      (0,external_obsidian_namespaceObject.setIcon)(zoomBtn, this.expandedQuad ? "minimize-2" : "maximize-2");
      zoomBtn.addEventListener("click", () => {
        this.expandedQuad = this.expandedQuad === q.cls ? null : q.cls;
        this.render();
      });
      const body = card.createDiv("sx-quad-body");
      body.dataset.scrollKey = `quad:${q.cls}`;
      if (!sorted.length) this.renderEmpty(body, "暂无事项");else for (const r of sorted) this.buildTask(body, r.list, r.task, 0);
    }
  }

  // ---------- 8.「重复」视图 ----------

  renderRepeatBoard(board) {
    const hideDone = this.hideDone();
    const buckets = [{
      key: "每天",
      icon: "sun",
      items: []
    }, {
      key: "每个工作日",
      icon: "briefcase",
      items: []
    }, {
      key: "每周",
      icon: "calendar-days",
      items: []
    }, {
      key: "每月",
      icon: "calendar",
      items: []
    }, {
      key: "每年",
      icon: "sparkles",
      items: []
    }, {
      key: "自定义",
      icon: "sliders",
      items: []
    }];
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (!t.repeat) continue;
        if (hideDone && t.status !== " ") continue;
        if (!this.matchesQuery(t)) continue;
        const r = humanRepeat(t.repeat);
        const bucket = buckets.find(b => b.key === r) || buckets[buckets.length - 1];
        bucket.items.push({
          list: l,
          task: t
        });
      }
    }
    for (const b of buckets) {
      if (b.key === "每年" && !b.items.length) continue;
      const col = board.createDiv("sx-col");
      const head = col.createDiv("sx-col-head");
      (0,external_obsidian_namespaceObject.setIcon)(head.createSpan("sx-col-head-ic"), b.icon);
      head.createSpan("sx-col-name").setText(b.key);
      head.createSpan("sx-col-count").setText(String(b.items.filter(x => x.task.status === " ").length));
      const repeatMap = {
        每天: "every day",
        每个工作日: "every weekday",
        每周: "every week",
        每月: "every month",
        每年: "every year"
      };
      if (repeatMap[b.key]) {
        const repAdd = head.createEl("button", {
          cls: "sx-sec-add-btn",
          title: `新建「${b.key}」重复事项`
        });
        (0,external_obsidian_namespaceObject.setIcon)(repAdd, "plus");
        repAdd.addEventListener("click", () => {
          this.openContextAddModal({
            dateStr: today(),
            repeat: repeatMap[b.key]
          });
        });
      }
      const body = col.createDiv("sx-col-body");
      body.dataset.scrollKey = `repeat:${b.key}`;
      this.renderTaskGroup(body, this.sortRows(b.items), `repeat:${b.key}`);
    }
  }

  // ---------- 9.「备忘录」（支持拖拽归类 + Ctrl/Cmd+E 切换预览） ----------

  memoCategory(f) {
    const folder = this.store.memoFolder;
    return f.parent?.path === folder ? "未分类" : f.parent?.name || "未分类";
  }
  getMemoSubfolders() {
    const folder = this.store.memoFolder;
    const rootFolder = this.app.vault.getAbstractFileByPath(folder);
    const names = new Set();
    if (rootFolder && rootFolder.children) {
      for (const ch of rootFolder.children) {
        if (ch.children !== undefined) names.add(ch.name);
      }
    }
    return [...names];
  }
  async renderMemo(board) {
    const token = ++this.memoRenderToken;
    board.empty();
    const folder = this.store.memoFolder;
    const files = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(folder + "/"));
    const catSet = new Set([...files.map(f => this.memoCategory(f)), ...this.getMemoSubfolders()]);
    const categories = [...catSet].sort((a, b) => a === "未分类" ? 1 : b === "未分类" ? -1 : a.localeCompare(b, "zh"));
    const wrap = board.createDiv("sx-memo");
    const side = wrap.createDiv("sx-memo-side");
    const mk = (label, value, count) => {
      const it = side.createDiv("sx-rail-item" + (this.memoFolder === value ? " is-active" : ""));
      it.createSpan().setText(label);
      it.createSpan("sx-col-count").setText(String(count));

      // 支持拖拽备忘录到左侧分类完成归类
      if (value !== null) {
        it.addEventListener("dragover", ev => {
          if (ev.dataTransfer?.types.includes("text/shixu-memo")) {
            ev.preventDefault();
            it.classList.add("is-drag-over");
          }
        });
        it.addEventListener("dragleave", () => it.classList.remove("is-drag-over"));
        it.addEventListener("drop", async ev => {
          it.classList.remove("is-drag-over");
          const memoPath = ev.dataTransfer?.getData("text/shixu-memo");
          if (!memoPath) return;
          ev.preventDefault();
          const f = this.app.vault.getAbstractFileByPath(memoPath);
          if (!(f instanceof external_obsidian_namespaceObject.TFile)) return;
          if (this.pendingMemoFlush) await this.pendingMemoFlush();
          const dir = value === "未分类" ? folder : `${folder}/${value}`;
          await this.app.vault.createFolder((0,external_obsidian_namespaceObject.normalizePath)(dir)).catch(() => {});
          const target = (0,external_obsidian_namespaceObject.normalizePath)(`${dir}/${f.name}`);
          if (target === f.path) return;
          await this.app.fileManager.renameFile(f, target);
          if (this.selectedMemo === f.path) this.selectedMemo = target;
          new external_obsidian_namespaceObject.Notice(`已归类至「${value}」`);
          this.render();
        });
      }
      it.addEventListener("click", async () => {
        if (this.pendingMemoFlush) {
          await this.pendingMemoFlush();
          this.pendingMemoFlush = null;
        }
        this.memoFolder = value;
        this.selectedMemo = null;
        this.render();
      });
    };
    mk("全部", null, files.length);
    for (const c of categories) mk(c, c, files.filter(x => this.memoCategory(x) === c).length);
    const addCat = side.createDiv("sx-rail-item sx-rail-add");
    addCat.setText("＋ 新建分类");
    addCat.addEventListener("click", () => {
      new TextPromptModal(this.app, {
        title: "新建备忘录分类",
        onSubmit: async name => {
          const safe = name.replace(/[\\/:*?"<>|]/g, "_");
          await this.app.vault.createFolder((0,external_obsidian_namespaceObject.normalizePath)(`${folder}/${safe}`)).catch(() => {});
          this.memoFolder = safe;
          this.selectedMemo = null;
          this.render();
        }
      }).open();
    });
    const listEl = wrap.createDiv("sx-memo-list");
    listEl.dataset.scrollKey = "memo:list";
    const q = this.memoQuery.toLowerCase();
    const shown = files.filter(f => (this.memoFolder === null || this.memoCategory(f) === this.memoFolder) && (!q || f.basename.toLowerCase().includes(q))).sort((a, b) => b.stat.mtime - a.stat.mtime);
    const addBtn = listEl.createDiv("sx-memo-add");
    (0,external_obsidian_namespaceObject.setIcon)(addBtn.createSpan("sx-btn-ic"), "plus");
    addBtn.createSpan().setText("新建备忘录");
    addBtn.addEventListener("click", () => this.createMemo());
    if (!shown.length) {
      this.renderEmpty(listEl, "暂无备忘录");
    } else {
      for (const f of shown) {
        const it = listEl.createDiv("sx-memo-item" + (this.selectedMemo === f.path ? " is-selected" : ""));
        it.draggable = true;
        it.addEventListener("dragstart", ev => {
          ev.dataTransfer?.setData("text/shixu-memo", f.path);
          if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
        });
        it.createDiv("sx-memo-title").setText(f.basename);
        it.createDiv("sx-memo-meta").setText(this.memoCategory(f) + " · " + humanDate(fmtDate(new Date(f.stat.mtime))));
        it.addEventListener("click", async () => {
          if (this.pendingMemoFlush) {
            await this.pendingMemoFlush();
            this.pendingMemoFlush = null;
          }
          this.selectedMemo = f.path;
          this.render();
        });
      }
    }
    const detail = wrap.createDiv("sx-memo-detail");
    const file = shown.find(f => f.path === this.selectedMemo) || shown[0];
    if (!file) {
      this.renderEmpty(detail, "选择或新建一条备忘录");
      return;
    }
    this.selectedMemo = file.path;
    let content = "";
    try {
      content = await this.app.vault.read(file);
    } catch {
      return;
    }
    if (token !== this.memoRenderToken || !detail.isConnected) return;
    const headRow = detail.createDiv("sx-memo-head");
    const title = headRow.createEl("input", {
      cls: "sx-detail-title",
      type: "text",
      value: file.basename
    });
    title.addEventListener("change", async () => {
      const v = title.value.trim().replace(/[\\/:*?"<>|]/g, "_");
      if (!v || v === file.basename) {
        title.value = file.basename;
        return;
      }
      const target = (0,external_obsidian_namespaceObject.normalizePath)(`${file.parent.path}/${v}.md`);
      if (this.app.vault.getAbstractFileByPath(target)) {
        new external_obsidian_namespaceObject.Notice("同名备忘录已存在");
        title.value = file.basename;
        return;
      }
      await this.app.fileManager.renameFile(file, target);
      this.selectedMemo = target;
      this.render();
    });
    const modeBtn = headRow.createEl("button", {
      cls: "sx-btn sx-btn-xs",
      text: this.memoPreview ? "返回编辑" : "预览",
      title: "Ctrl/Cmd + E"
    });
    modeBtn.addEventListener("click", async () => {
      if (this.pendingMemoFlush) await this.pendingMemoFlush();
      this.memoPreview = !this.memoPreview;
      this.render();
    });
    let saveTimer = null;
    let dirty = false;
    let currentVal = content;
    const foot = detail.createDiv("sx-memo-foot");
    const statusEl = foot.createSpan("sx-memo-status");
    const updateCount = (txt, suffix = "已同步") => {
      statusEl.setText(`${txt.replace(/\s/g, "").length} 字 · ${suffix}`);
    };
    const flushSave = async () => {
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      if (!dirty) return;
      dirty = false;
      await this.app.vault.modify(file, currentVal);
      const nowD = new Date();
      const hm = `${String(nowD.getHours()).padStart(2, "0")}:${String(nowD.getMinutes()).padStart(2, "0")}`;
      if (statusEl.isConnected) updateCount(currentVal, `已保存 ${hm}`);
    };
    this.pendingMemoFlush = flushSave;
    if (this.memoPreview) {
      const prevEl = detail.createDiv("sx-memo-preview");
      renderMarkdownPreview(prevEl, content);
      detail.insertBefore(prevEl, foot);
    } else {
      const ta = detail.createEl("textarea", {
        cls: "sx-memo-content"
      });
      ta.value = content;
      ta.addEventListener("input", () => {
        currentVal = ta.value;
        dirty = true;
        updateCount(currentVal, "保存中…");
        if (saveTimer !== null) window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => void flushSave(), 600);
      });
      detail.insertBefore(ta, foot);
    }
    updateCount(content);
    const btns = foot.createDiv("sx-detail-btns");
    const others = categories.filter(c => c !== this.memoCategory(file));
    if (others.length) {
      const sel = btns.createEl("select", {
        cls: "sx-btn"
      });
      sel.createEl("option", {
        text: "移动到分类…",
        value: ""
      });
      for (const o of others) sel.createEl("option", {
        value: o,
        text: o
      });
      sel.addEventListener("change", async () => {
        if (!sel.value) return;
        await flushSave();
        const dir = sel.value === "未分类" ? folder : `${folder}/${sel.value}`;
        await this.app.vault.createFolder((0,external_obsidian_namespaceObject.normalizePath)(dir)).catch(() => {});
        const target = (0,external_obsidian_namespaceObject.normalizePath)(`${dir}/${file.name}`);
        await this.app.fileManager.renameFile(file, target);
        this.selectedMemo = target;
        this.render();
      });
    }
    btns.createEl("button", {
      cls: "sx-btn",
      text: "打开笔记"
    }).addEventListener("click", async () => {
      await flushSave();
      this.openFile(file.path);
    });
    btns.createEl("button", {
      cls: "sx-btn sx-btn-danger",
      text: "删除"
    }).addEventListener("click", () => {
      new ConfirmModal(this.app, {
        title: "删除备忘录",
        message: `确定删除备忘录「${file.basename}」吗？`,
        confirmText: "删除",
        danger: true,
        onConfirm: async () => {
          dirty = false;
          if (saveTimer !== null) window.clearTimeout(saveTimer);
          await this.app.vault.delete(file);
          this.selectedMemo = null;
          this.render();
          new external_obsidian_namespaceObject.Notice("已删除");
        }
      }).open();
    });
  }
  createMemo() {
    const folder = this.store.memoFolder;
    const dir = this.memoFolder === null || this.memoFolder === "未分类" ? folder : `${folder}/${this.memoFolder}`;
    new TextPromptModal(this.app, {
      title: "新建备忘录",
      onSubmit: async name => {
        const safe = name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
        if (!safe) return;
        await this.app.vault.createFolder((0,external_obsidian_namespaceObject.normalizePath)(dir)).catch(() => {});
        const target = (0,external_obsidian_namespaceObject.normalizePath)(`${dir}/${safe}.md`);
        if (this.app.vault.getAbstractFileByPath(target)) {
          new external_obsidian_namespaceObject.Notice("同名备忘录已存在");
          return;
        }
        const f = await this.app.vault.create(target, "");
        this.selectedMemo = f.path;
        this.memoPreview = false;
        this.render();
      }
    }).open();
  }

  // ---------- 通用任务分组、拖拽、添加与行渲染 ----------

  renderTaskGroup(container, rows, colKey, allowInlineDropList) {
    const openRows = rows.filter(r => r.task.status === " ");
    const doneRows = rows.filter(r => r.task.status !== " ");
    if (!openRows.length && !doneRows.length) {
      this.renderEmpty(container, "暂无事项");
      return;
    }
    for (const r of openRows) this.buildTask(container, r.list, r.task, 0, allowInlineDropList);
    if (doneRows.length) {
      const expanded = !!this.query || this.expandedDoneCols.has(colKey);
      const sec = container.createDiv("sx-done-group");
      const head = sec.createDiv("sx-done-head");
      (0,external_obsidian_namespaceObject.setIcon)(head.createSpan("sx-done-chev"), expanded ? "chevron-down" : "chevron-right");
      head.createSpan().setText(`已完成 (${doneRows.length})`);
      head.addEventListener("click", () => {
        if (this.expandedDoneCols.has(colKey)) this.expandedDoneCols.delete(colKey);else this.expandedDoneCols.add(colKey);
        this.render();
      });
      if (expanded) {
        const sortedDone = [...doneRows].sort((a, b) => (b.task.completedAt || b.task.due || "").localeCompare(a.task.completedAt || a.task.due || ""));
        const limit = this.donePageLimits.get(colKey) || 20;
        const slice = sortedDone.slice(0, limit);
        for (const r of slice) this.buildTask(sec, r.list, r.task, 0);
        if (sortedDone.length > limit) {
          const remain = sortedDone.length - limit;
          const moreBtn = sec.createEl("button", {
            cls: "sx-load-more-btn",
            text: `加载更多（剩余 ${remain} 条）`
          });
          moreBtn.addEventListener("click", () => {
            this.donePageLimits.set(colKey, limit + 30);
            this.render();
          });
        }
      }
    }
  }
  bindTaskDrag(row, taskId, inlineListName) {
    if (this.isCoarsePointer()) return;
    row.draggable = true;
    row.addEventListener("dragstart", ev => {
      ev.stopPropagation();
      ev.dataTransfer?.setData("text/shixu-task", taskId);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
      row.classList.add("is-dragging");
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("is-dragging");
      this.contentEl.querySelectorAll(".is-drag-over, .is-drop-before").forEach(el => el.classList.remove("is-drag-over", "is-drop-before"));
    });
    if (inlineListName) {
      row.addEventListener("dragover", ev => {
        if (!ev.dataTransfer?.types.includes("text/shixu-task")) return;
        ev.preventDefault();
        ev.stopPropagation();
        row.classList.add("is-drop-before");
      });
      row.addEventListener("dragleave", () => row.classList.remove("is-drop-before"));
      row.addEventListener("drop", async ev => {
        row.classList.remove("is-drop-before");
        const draggedId = ev.dataTransfer?.getData("text/shixu-task");
        if (!draggedId || draggedId === taskId) return;
        ev.preventDefault();
        ev.stopPropagation();
        const st = this.store.getSettings();
        if (st.sortMode !== "manual") {
          st.sortMode = "manual";
          await this.saveSettings();
        }
        await this.store.moveTask(draggedId, inlineListName, taskId);
      });
    }
  }
  bindListDropTarget(col, listName) {
    col.addEventListener("dragover", ev => {
      if (ev.dataTransfer?.types.includes("text/shixu-task") || ev.dataTransfer?.types.includes("text/shixu-col")) {
        ev.preventDefault();
        col.classList.add("is-drag-over");
      }
    });
    col.addEventListener("dragleave", ev => {
      if (!col.contains(ev.relatedTarget)) col.classList.remove("is-drag-over");
    });
    col.addEventListener("drop", async ev => {
      col.classList.remove("is-drag-over");
      const taskId = ev.dataTransfer?.getData("text/shixu-task");
      if (taskId) {
        ev.preventDefault();
        await this.store.moveTask(taskId, listName);
        return;
      }
      const fromList = ev.dataTransfer?.getData("text/shixu-col");
      if (fromList && fromList !== listName) {
        ev.preventDefault();
        await this.store.reorderList(fromList, listName);
      }
    });
  }
  bindColumnDrag(head, col, listName) {
    head.addEventListener("dragstart", ev => {
      ev.dataTransfer?.setData("text/shixu-col", listName);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
      col.classList.add("is-dragging");
    });
    head.addEventListener("dragend", () => {
      col.classList.remove("is-dragging");
      this.contentEl.querySelectorAll(".is-drag-over").forEach(el => el.classList.remove("is-drag-over"));
    });
  }
  bindDateDropTarget(el, dateStr) {
    el.addEventListener("dragover", ev => {
      if (ev.dataTransfer?.types.includes("text/shixu-task")) {
        ev.preventDefault();
        el.classList.add("is-drag-over");
      }
    });
    el.addEventListener("dragleave", ev => {
      if (!el.contains(ev.relatedTarget)) el.classList.remove("is-drag-over");
    });
    el.addEventListener("drop", async ev => {
      el.classList.remove("is-drag-over");
      const taskId = ev.dataTransfer?.getData("text/shixu-task");
      if (taskId) {
        ev.preventDefault();
        await this.store.postpone(taskId, dateStr);
        new external_obsidian_namespaceObject.Notice(`已改期至 ${humanDate(dateStr)}`);
      }
    });
  }
  buildQuickAdd(col, listName) {
    const wrap = col.createDiv("sx-quickadd");
    const box = wrap.createDiv("sx-quickadd-box");
    (0,external_obsidian_namespaceObject.setIcon)(box.createSpan("sx-quickadd-ic"), "plus");
    const input = box.createEl("input", {
      type: "text",
      placeholder: ""
    });
    const preview = wrap.createDiv("sx-smart-preview");
    preview.style.display = "none";
    box.addEventListener("mousedown", ev => {
      if (ev.target === box) {
        ev.preventDefault();
        input.focus();
      }
    });
    input.addEventListener("input", () => renderSmartPreview(preview, input.value));
    input.addEventListener("keydown", async ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        const v = input.value.trim();
        if (!v) return;
        this.focusList = listName;
        await this.store.addTask(listName, v, undefined, this.activeTag ? {
          tags: [this.activeTag]
        } : undefined);
        input.value = "";
        preview.style.display = "none";
      } else if (ev.key === "Escape") {
        input.blur();
      }
    });
  }
  async smartAdd(raw, opts) {
    let target = opts.listName || this.store.lists[0]?.name || "收件箱";
    let text = raw;
    const mm = /^([^:：]{1,20})[:：]\s*(.+)$/.exec(raw);
    if (mm && this.store.list(mm[1])) {
      target = mm[1];
      text = mm[2];
    }
    await this.store.addTask(target, text, undefined, {
      due: opts.date || null,
      repeat: opts.repeat || null,
      important: opts.flags?.important,
      urgent: opts.flags?.urgent,
      tags: this.activeTag ? [this.activeTag] : undefined
    });
  }
  buildAddBar(parent, opts = {}) {
    const outer = parent.createDiv("sx-addbar-wrap");
    const bar = outer.createDiv("sx-addbar");
    const sel = bar.createEl("select", {
      cls: "sx-addbar-list"
    });
    for (const l of this.store.lists) sel.createEl("option", {
      value: l.name,
      text: l.name
    });
    const preferred = this.lastAddList && this.store.list(this.lastAddList) ? this.lastAddList : this.store.lists[0]?.name;
    if (preferred) sel.value = preferred;
    (0,external_obsidian_namespaceObject.setIcon)(bar.createSpan("sx-quickadd-ic"), "plus");
    const input = bar.createEl("input", {
      type: "text",
      placeholder: ""
    });
    const preview = outer.createDiv("sx-smart-preview");
    preview.style.display = "none";
    input.addEventListener("input", () => renderSmartPreview(preview, input.value));
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      this.lastAddList = sel.value;
      await this.smartAdd(v, {
        date: opts.date,
        listName: sel.value,
        repeat: opts.repeat,
        flags: opts.flags
      });
      input.value = "";
      preview.style.display = "none";
      opts.onAdded?.();
    };
    input.addEventListener("keydown", ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      } else if (ev.key === "Escape") {
        input.blur();
      }
    });
    bar.addEventListener("mousedown", ev => {
      if (ev.target === bar) {
        ev.preventDefault();
        input.focus();
      }
    });
    return {
      input,
      sel
    };
  }
  renderEmpty(parent, text) {
    const empty = parent.createDiv("sx-empty");
    (0,external_obsidian_namespaceObject.setIcon)(empty.createDiv("sx-empty-ic"), "check-circle-2");
    empty.createDiv("sx-empty-text").setText(text);
  }
  openWikiLink(link) {
    const ws = this.app.workspace;
    if (typeof ws.openLinkText === "function") {
      ws.openLinkText(link, "");
    } else {
      const f = this.app.vault.getMarkdownFiles().find(x => x.basename === link || x.path === link);
      if (f) this.openFile(f.path);else new external_obsidian_namespaceObject.Notice(`未找到笔记：${link}`);
    }
  }
  buildTask(parent, list, t, depth = 0, inlineDropList) {
    const pr = (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
    const isBatchChecked = this.batchMode && this.batchIds.has(t.id);
    const row = parent.createDiv("sx-task" + (t.status !== " " ? " is-done" : "") + (t.status === "-" ? " is-fail" : "") + (pr && t.status === " " ? ` sx-p${pr}` : "") + (t.id === this.selectedId || isBatchChecked ? " is-selected" : ""));
    row.dataset.id = t.id;
    if (!this.batchMode) this.bindTaskDrag(row, t.id, depth === 0 ? inlineDropList : undefined);
    const line = row.createDiv("sx-task-line");
    if (depth > 0) line.style.paddingLeft = `${10 + depth * 18}px`;
    if (this.batchMode && depth === 0) {
      const chk = line.createEl("input", {
        cls: "sx-batch-chk",
        type: "checkbox"
      });
      chk.checked = isBatchChecked;
      chk.addEventListener("click", ev => ev.stopPropagation());
      chk.addEventListener("change", () => {
        if (chk.checked) this.batchIds.add(t.id);else this.batchIds.delete(t.id);
        this.syncBatchDom();
      });
    } else {
      const circle = line.createEl("button", {
        cls: "sx-circle c-" + this.store.colorOf(list.name)
      });
      circle.setText(t.status === "x" ? "✓" : t.status === "-" ? "✕" : "");
      circle.addEventListener("click", ev => {
        ev.stopPropagation();
        void this.store.toggle(t.id);
      });
      circle.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        this.taskMenu(ev, t, list);
      });
    }
    const text = line.createDiv("sx-task-text");
    const title = text.createDiv("sx-task-title");
    const titleSpan = title.createSpan("sx-title-text");
    renderLinkedText(titleSpan, t.title, link => this.openWikiLink(link));
    titleSpan.addEventListener("dblclick", ev => {
      if (this.batchMode) return;
      ev.stopPropagation();
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "sx-inline-edit";
      inp.value = t.title;
      titleSpan.replaceWith(inp);
      inp.focus();
      inp.select();
      inp.addEventListener("click", cev => cev.stopPropagation());
      let done = false;
      const commit = async save => {
        if (done) return;
        done = true;
        const v = inp.value.trim();
        if (save && v && v !== t.title) await this.store.update(t.id, {
          title: v
        });else this.render();
      };
      inp.addEventListener("keydown", kev => {
        if (isImeEvent(kev)) return;
        if (kev.key === "Enter") void commit(true);else if (kev.key === "Escape") void commit(false);
      });
      inp.addEventListener("blur", () => void commit(true));
    });
    if (t.children.length) {
      const done = t.children.filter(c => c.status !== " ").length;
      title.createSpan("sx-task-prog").setText(`${done}/${t.children.length}`);
    }

    // 左右对称单行排布：所有辅助信息（备注图标、标签、重复、日期、顺延）统一右对齐，确保所有任务行高完全一致
    const meta = line.createDiv("sx-task-meta");
    if (t.note.length) {
      const noteIc = meta.createSpan("sx-meta-note-ic");
      (0,external_obsidian_namespaceObject.setIcon)(noteIc, "sticky-note");
      noteIc.title = t.note.join("\n");
    }
    if (t.status === " ") {
      for (const tg of t.tags || []) {
        const chip = meta.createSpan("sx-task-tag");
        chip.setText("#" + tg);
        chip.addEventListener("click", ev => {
          ev.stopPropagation();
          this.activeTag = this.activeTag === tg ? null : tg;
          this.render();
        });
      }
      if (t.repeat) meta.createSpan("sx-meta-rep").setText("↻ " + humanRepeat(t.repeat));
      const od = t.postponed || overdueDays(t.due);
      const isOverdue = overdueDays(t.due) > 0;
      if (t.due) {
        meta.createSpan("sx-meta-due" + (isOverdue ? " is-overdue" : "")).setText(humanDate(t.due) + (t.time ? ` ${t.time}` : ""));
      } else if (t.time) {
        meta.createSpan("sx-meta-due").setText(t.time);
      }
      if (od > 0) meta.createSpan("sx-meta-od").setText(`已顺延${od}天`);
    } else {
      const d = parseDate(t.completedAt);
      const wd = d ? " " + WEEKDAYS[d.getDay()] : "";
      meta.createSpan().setText((t.status === "x" ? "已完成 " : "已失败 ") + (t.completedAt ? `${t.completedAt}${wd}` : ""));
    }
    if (!meta.childElementCount && !meta.textContent) meta.remove();
    if (t.children.length) {
      const open = this.expanded.has(t.id);
      const chev = line.createEl("button", {
        cls: "sx-chevron" + (open ? " is-open" : "")
      });
      (0,external_obsidian_namespaceObject.setIcon)(chev, open ? "chevron-down" : "chevron-right");
      chev.addEventListener("click", ev => {
        ev.stopPropagation();
        if (this.expanded.has(t.id)) this.expanded.delete(t.id);else this.expanded.add(t.id);
        this.render();
      });
    }
    line.addEventListener("click", () => {
      if (this.batchMode && depth === 0) {
        if (this.batchIds.has(t.id)) this.batchIds.delete(t.id);else this.batchIds.add(t.id);
        this.syncBatchDom();
        return;
      }
      this.selectedId = t.id;
      this.render();
    });
    line.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      this.taskMenu(ev, t, list);
    });

    // 移动端长按（500ms）弹出快捷菜单（替代鼠标右键，手指移动超过 10px 自动取消绝不干扰上下滑动）
    let lpTimer = null;
    let lpX = 0;
    let lpY = 0;
    let lpFired = false;
    line.addEventListener("touchstart", ev => {
      if (ev.touches.length !== 1) return;
      lpFired = false;
      lpX = ev.touches[0].clientX;
      lpY = ev.touches[0].clientY;
      lpTimer = window.setTimeout(() => {
        lpTimer = null;
        lpFired = true;
        try {
          navigator.vibrate?.(15);
        } catch {}
        this.taskMenu({
          clientX: lpX,
          clientY: lpY,
          pageX: lpX,
          pageY: lpY
        }, t, list);
      }, 500);
    }, {
      passive: true
    });
    line.addEventListener("touchmove", ev => {
      if (lpTimer === null || !ev.touches.length) return;
      if (Math.hypot(ev.touches[0].clientX - lpX, ev.touches[0].clientY - lpY) > 10) {
        window.clearTimeout(lpTimer);
        lpTimer = null;
      }
    }, {
      passive: true
    });
    const cancelLp = () => {
      if (lpTimer !== null) {
        window.clearTimeout(lpTimer);
        lpTimer = null;
      }
    };
    line.addEventListener("touchend", ev => {
      cancelLp();
      if (lpFired) ev.preventDefault();
    });
    line.addEventListener("touchcancel", cancelLp, {
      passive: true
    });
    if (this.expanded.has(t.id)) {
      const openSubs = t.children.filter(c => c.status === " ");
      const doneSubs = t.children.filter(c => c.status !== " ");
      for (const c of openSubs) this.buildTask(row, list, c, depth + 1);
      if (doneSubs.length) {
        const showDoneSubs = !!this.query || this.expandedDoneSubs.has(t.id);
        const subToggle = row.createDiv("sx-sub-done-toggle");
        subToggle.style.paddingLeft = `${14 + (depth + 1) * 18}px`;
        (0,external_obsidian_namespaceObject.setIcon)(subToggle.createSpan("sx-done-chev"), showDoneSubs ? "chevron-down" : "chevron-right");
        subToggle.createSpan().setText(`已完成子任务 (${doneSubs.length})`);
        subToggle.addEventListener("click", ev => {
          ev.stopPropagation();
          if (this.expandedDoneSubs.has(t.id)) this.expandedDoneSubs.delete(t.id);else this.expandedDoneSubs.add(t.id);
          this.render();
        });
        if (showDoneSubs) {
          for (const c of doneSubs) this.buildTask(row, list, c, depth + 1);
        }
      }
    }
  }
  taskMenu(ev, t, list) {
    const menu = new external_obsidian_namespaceObject.Menu();
    menu.addItem(m => m.setTitle(t.status === " " ? "标记完成" : "重新打开").setIcon("check").onClick(() => this.store.toggle(t.id)));
    if (t.status === " ") {
      menu.addItem(m => m.setTitle("标记失败").setIcon("x").onClick(() => this.store.toggle(t.id, true)));
    }
    menu.addSeparator();
    menu.addItem(m => m.setTitle("改期到今天").setIcon("sun").onClick(() => this.store.postpone(t.id, today())));
    menu.addItem(m => m.setTitle("改期到明天").setIcon("sunrise").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today()), 1)))));
    menu.addItem(m => m.setTitle("顺延一周").setIcon("calendar-plus").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today()), 7)))));
    const others = this.store.lists.filter(l => l.name !== list.name);
    if (others.length) {
      menu.addSeparator();
      menu.addItem(m => {
        m.setTitle("移动到清单").setIcon("folder-input");
        const sub = m.setSubmenu?.();
        if (sub) {
          for (const l of others) {
            sub.addItem(s => s.setTitle(l.name).onClick(() => void this.store.moveTask(t.id, l.name)));
          }
        }
      });
    }
    menu.addSeparator();
    menu.addItem(m => m.setTitle("编辑详情").setIcon("edit-3").onClick(() => {
      this.selectedId = t.id;
      this.render();
    }));
    menu.addItem(m => m.setTitle("删除").setIcon("trash-2").onClick(async () => {
      await this.store.remove(t.id);
      if (this.selectedId === t.id) this.selectedId = null;
      new external_obsidian_namespaceObject.Notice("已删除");
    }));
    menu.showAtMouseEvent(ev);
  }

  // ---------- 悬浮详情抽屉 ----------

  buildDetail(el, list, t) {
    const head = el.createDiv("sx-detail-head");
    const backBtn = head.createEl("button", {
      cls: "sx-mobile-back-btn",
      text: "‹ 返回"
    });
    backBtn.addEventListener("click", () => {
      void this.flushPendingEdits().then(() => {
        this.selectedId = null;
        this.render();
      });
    });
    const listPill = head.createDiv("sx-detail-listpill");
    const ic = listPill.createSpan("sx-list-ic sx-list-ic-sm c-" + this.store.colorOf(list.name));
    (0,external_obsidian_namespaceObject.setIcon)(ic, this.store.iconOf(list.name));
    listPill.createSpan().setText(list.name);
    const close = head.createEl("button", {
      cls: "sx-icon-btn",
      title: "关闭"
    });
    (0,external_obsidian_namespaceObject.setIcon)(close, "x");
    close.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });
    const title = el.createEl("input", {
      cls: "sx-detail-title",
      type: "text",
      value: t.title
    });
    title.addEventListener("change", () => {
      const v = title.value.trim();
      if (!v) title.value = t.title;else if (v !== t.title) void this.store.update(t.id, {
        title: v
      });
    });
    title.addEventListener("keydown", ev => {
      if (!isImeEvent(ev) && ev.key === "Enter") title.blur();
    });
    const row = el.createDiv("sx-detail-row");
    const due = row.createEl("input", {
      type: "date",
      value: t.due || ""
    });
    due.addEventListener("change", () => void this.store.update(t.id, {
      due: due.value || null
    }));
    const time = row.createEl("input", {
      type: "time",
      value: t.time || ""
    });
    time.addEventListener("change", () => void this.store.update(t.id, {
      time: time.value || null
    }));
    if (t.status === " ") {
      const base = parseDate(today());
      const quickRow = el.createDiv("sx-detail-row sx-detail-quick");
      const q = (label, dateStr) => quickRow.createEl("button", {
        cls: "sx-btn sx-btn-xs",
        text: label
      }).addEventListener("click", () => {
        if (dateStr === null) void this.store.update(t.id, {
          due: null
        });else void this.store.postpone(t.id, dateStr);
      });
      q("今天", today());
      q("明天", fmtDate(addDays(base, 1)));
      q("周末", fmtDate(addDays(base, (6 - base.getDay() + 7) % 7 || 6)));
      q("下周", fmtDate(addDays(base, 7)));
      q("下月", fmtDate(new Date(base.getFullYear(), base.getMonth() + 1, Math.min(base.getDate(), new Date(base.getFullYear(), base.getMonth() + 2, 0).getDate()))));
      if (t.due) q("清除", null);
    }
    const metaRow = el.createDiv("sx-detail-row");
    const rep = metaRow.createEl("select");
    const options = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of options) rep.createEl("option", {
      value: o,
      text: o ? humanRepeat(o) : "不重复"
    });
    if (t.repeat && !options.includes(t.repeat)) rep.createEl("option", {
      value: t.repeat,
      text: humanRepeat(t.repeat)
    });
    rep.value = t.repeat || "";
    rep.addEventListener("change", () => void this.store.update(t.id, {
      repeat: rep.value || null
    }));
    const ls = metaRow.createEl("select");
    for (const l of this.store.lists) ls.createEl("option", {
      value: l.name,
      text: `清单：${l.name}`
    });
    ls.value = list.name;
    ls.addEventListener("change", async () => {
      if (ls.value === list.name) return;
      await this.store.moveTask(t.id, ls.value);
    });
    const flags = el.createDiv("sx-detail-row");
    const mkFlag = (label, key, cls) => {
      const lab = flags.createEl("label", {
        cls: `sx-flag ${cls}` + (t[key] ? " is-on" : "")
      });
      const cb = lab.createEl("input", {
        type: "checkbox"
      });
      cb.checked = t[key];
      lab.createSpan().setText(label);
      cb.addEventListener("change", () => void this.store.update(t.id, {
        [key]: cb.checked
      }));
    };
    mkFlag("重要", "important", "is-imp");
    mkFlag("紧急", "urgent", "is-urg");
    if (t.postponed > 0) flags.createSpan("sx-detail-od-badge").setText(`顺延 ${t.postponed} 天`);
    el.createDiv("sx-detail-label").setText("标签");
    const tagRow = el.createDiv("sx-detail-tags");
    for (const tg of t.tags || []) {
      const pill = tagRow.createSpan("sx-detail-tag-pill");
      pill.createSpan().setText("#" + tg);
      const rm = pill.createSpan("sx-tag-rm");
      rm.setText("×");
      rm.addEventListener("click", () => {
        void this.store.update(t.id, {
          tags: (t.tags || []).filter(x => x !== tg)
        });
      });
    }
    const tagInput = tagRow.createEl("input", {
      cls: "sx-tag-input",
      type: "text",
      placeholder: "+ 标签"
    });
    tagInput.addEventListener("keydown", ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        const clean = tagInput.value.trim().replace(/^#+/, "").replace(/\s+/g, "");
        if (clean && !(t.tags || []).includes(clean)) {
          void this.store.update(t.id, {
            tags: [...(t.tags || []), clean]
          });
        }
        tagInput.value = "";
      }
    });
    el.createDiv("sx-detail-label").setText("备注");
    const note = el.createEl("textarea", {
      cls: "sx-detail-note"
    });
    note.value = t.note.join("\n");
    let noteTimer = null;
    let noteDirty = false;
    const flushNote = async (emit = false) => {
      if (noteTimer !== null) {
        window.clearTimeout(noteTimer);
        noteTimer = null;
      }
      if (!noteDirty) return;
      noteDirty = false;
      const nextNote = note.value.split(/\r?\n/).filter(x => x.trim());
      if (nextNote.join("\n") !== t.note.join("\n")) {
        await this.store.update(t.id, {
          note: nextNote
        }, emit);
      }
    };
    this.pendingDetailFlush = () => flushNote(false);
    note.addEventListener("input", () => {
      noteDirty = true;
      if (noteTimer !== null) window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => void flushNote(false), 600);
    });
    note.addEventListener("blur", () => {
      void flushNote(true);
    });
    const subHead = el.createDiv("sx-detail-subhead");
    subHead.createDiv("sx-detail-label").setText("子任务");
    if (t.children.length) {
      const done = t.children.filter(c => c.status !== " ").length;
      subHead.createSpan("sx-col-count").setText(`${done}/${t.children.length}`);
    }
    const renderDetailSub = c => {
      const r = el.createDiv("sx-subtask" + (c.status !== " " ? " is-done" : ""));
      const cb = r.createEl("input", {
        type: "checkbox"
      });
      cb.checked = c.status !== " ";
      cb.addEventListener("change", () => void this.store.toggle(c.id));
      const ti = r.createEl("input", {
        type: "text",
        value: c.title
      });
      ti.addEventListener("change", () => {
        if (ti.value.trim()) void this.store.update(c.id, {
          title: ti.value.trim()
        });else ti.value = c.title;
      });
      const del = r.createEl("button", {
        text: "×"
      });
      del.addEventListener("click", () => void this.store.remove(c.id));
    };
    const openDetailSubs = t.children.filter(c => c.status === " ");
    const doneDetailSubs = t.children.filter(c => c.status !== " ");
    for (const c of openDetailSubs) renderDetailSub(c);
    if (doneDetailSubs.length) {
      const dKey = "detail:" + t.id;
      const showDone = this.expandedDoneSubs.has(dKey);
      const tog = el.createDiv("sx-sub-done-toggle sx-sub-done-detail");
      (0,external_obsidian_namespaceObject.setIcon)(tog.createSpan("sx-done-chev"), showDone ? "chevron-down" : "chevron-right");
      tog.createSpan().setText(`已完成子任务 (${doneDetailSubs.length})`);
      tog.addEventListener("click", () => {
        if (this.expandedDoneSubs.has(dKey)) this.expandedDoneSubs.delete(dKey);else this.expandedDoneSubs.add(dKey);
        this.render();
      });
      if (showDone) {
        for (const c of doneDetailSubs) renderDetailSub(c);
      }
    }
    const addSubBox = el.createDiv("sx-quickadd-box sx-sub-add-box");
    (0,external_obsidian_namespaceObject.setIcon)(addSubBox.createSpan("sx-quickadd-ic"), "plus");
    const addSub = addSubBox.createEl("input", {
      cls: "sx-sub-add",
      type: "text",
      placeholder: ""
    });
    addSub.addEventListener("keydown", async ev => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter" && addSub.value.trim()) {
        ev.preventDefault();
        this.focusSubtaskInput = true;
        await this.store.addTask(list.name, addSub.value.trim(), t.id);
        addSub.value = "";
      }
    });
    const btns = el.createDiv("sx-detail-btns");
    btns.createEl("button", {
      cls: "sx-btn-primary",
      text: t.status === " " ? "完成" : "重新打开"
    }).addEventListener("click", () => void this.store.toggle(t.id));
    if (t.status === " ") btns.createEl("button", {
      cls: "sx-btn",
      text: "失败"
    }).addEventListener("click", () => void this.store.toggle(t.id, true));
    btns.createEl("button", {
      cls: "sx-btn",
      text: "打开文件"
    }).addEventListener("click", () => this.openFile(list.path));
    btns.createEl("button", {
      cls: "sx-btn sx-btn-danger",
      text: "删除"
    }).addEventListener("click", async () => {
      await this.store.remove(t.id);
      this.selectedId = null;
      this.render();
      new external_obsidian_namespaceObject.Notice("已删除");
    });
  }
  openFile(path) {
    if (!path) return;
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f) this.app.workspace.getLeaf(false).openFile(f);
  }
  promptNewList() {
    new TextPromptModal(this.app, {
      title: "新建清单",
      onSubmit: async name => {
        if (this.store.list(name)) {
          new external_obsidian_namespaceObject.Notice(`已存在清单「${name}」`);
          return;
        }
        await this.store.addList(name);
        new external_obsidian_namespaceObject.Notice(`已创建「${name}」`);
      }
    }).open();
  }
  promptRenameList(oldName) {
    new TextPromptModal(this.app, {
      title: `重命名「${oldName}」`,
      initial: oldName,
      onSubmit: async name => {
        if (name === oldName) return;
        if (this.store.list(name)) {
          new external_obsidian_namespaceObject.Notice(`已存在清单「${name}」`);
          return;
        }
        await this.store.renameList(oldName, name);
        if (this.activeListName === oldName) this.activeListName = name;
        if (this.quadListFilter === oldName) this.quadListFilter = name;
        if (this.lastAddList === oldName) this.lastAddList = name;
        new external_obsidian_namespaceObject.Notice(`已重命名为「${name}」`);
      }
    }).open();
  }
}
;// CONCATENATED MODULE: ./work/_transpiled/main.js





class ShixuPlugin extends external_obsidian_namespaceObject.Plugin {
  settings = {
    ...DEFAULT_SETTINGS
  };
  store;
  reloadTimer = null;
  async onload() {
    let loaded = {};
    try {
      const raw = await this.loadData();
      if (raw && typeof raw === "object") loaded = raw;
    } catch (e) {
      console.error("[时序] data.json 解析异常，已自动回退默认配置:", e);
    }
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.settings.hideDoneByView = Object.assign({}, DEFAULT_SETTINGS.hideDoneByView, loaded.hideDoneByView || {});
    this.settings.listColors = Object.assign({}, loaded.listColors || {});
    this.settings.listIcons = Object.assign({}, loaded.listIcons || {});
    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();
    this.registerView(VIEW_TYPE_SHIXU, leaf => new ShixuView(leaf, this.store, () => this.saveSettings()));
    this.addRibbonIcon("calendar-check", "打开时序", () => this.activate());
    this.addCommand({
      id: "open",
      name: "打开时序",
      callback: () => this.activate()
    });
    this.addCommand({
      id: "open-day",
      name: "打开我的一天",
      callback: () => this.activate("day")
    });
    this.addCommand({
      id: "open-list",
      name: "打开全部事项",
      callback: () => this.activate("list")
    });
    this.addCommand({
      id: "open-quadrant",
      name: "打开四象限",
      callback: () => this.activate("quadrant")
    });
    this.addCommand({
      id: "open-week",
      name: "打开我的一周",
      callback: () => this.activate("week")
    });
    this.addCommand({
      id: "open-month",
      name: "打开我的一月",
      callback: () => this.activate("month")
    });
    this.addCommand({
      id: "open-schedule",
      name: "打开日程时间轴",
      callback: () => this.activate("schedule")
    });
    this.addCommand({
      id: "open-stats",
      name: "打开统计复盘",
      callback: () => this.activate("stats")
    });
    this.addCommand({
      id: "quick-add",
      name: "快速新建事项",
      callback: async () => {
        if (!this.store.lists.length) await this.store.load();
        new AddTaskModal(this.app, this.store, {}).open();
      }
    });
    this.addCommand({
      id: "copy-daily-report",
      name: "复制今日日报",
      callback: async () => {
        if (!this.store.lists.length) await this.store.load();
        try {
          await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
          new external_obsidian_namespaceObject.Notice("今日日报已复制到剪贴板");
        } catch {
          new external_obsidian_namespaceObject.Notice("已生成日报");
        }
      }
    });
    const onVaultChange = (file, oldPath) => {
      if (this.store.isSelfWrite(file.path) || oldPath && this.store.isSelfWrite(oldPath)) return;
      const inTaskFolder = this.isInFolder(file.path, this.store.folder) || (oldPath ? this.isInFolder(oldPath, this.store.folder) : false);
      const inMemoFolder = this.isInFolder(file.path, this.store.memoFolder) || (oldPath ? this.isInFolder(oldPath, this.store.memoFolder) : false);
      if (!inTaskFolder && !inMemoFolder) return;
      this.scheduleReload(inTaskFolder);
    };
    this.registerEvent(this.app.vault.on("modify", f => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("create", f => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("delete", f => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("rename", (f, oldPath) => onVaultChange(f, oldPath)));
    this.addSettingTab(new ShixuSettingTab(this.app, this));
  }
  onunload() {
    if (this.reloadTimer !== null) {
      window.clearTimeout(this.reloadTimer);
      this.reloadTimer = null;
    }
  }
  isInFolder(filePath, folder) {
    return filePath === folder || filePath.startsWith(folder + "/");
  }
  scheduleReload(reloadTasks) {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(async () => {
      this.reloadTimer = null;
      if (reloadTasks) await this.store.load(false);
      this.store.trigger("update");
    }, 250);
  }
  async activate(section) {
    const {
      workspace
    } = this.app;
    let leaf = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_SHIXU);
    if (leaves.length) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({
        type: VIEW_TYPE_SHIXU,
        active: true
      });
    }
    workspace.revealLeaf(leaf);
    if (section && leaf.view instanceof ShixuView) {
      leaf.view.setSection(section);
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
}
class ShixuSettingTab extends external_obsidian_namespaceObject.PluginSettingTab {
  plugin;
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const {
      containerEl
    } = this;
    containerEl.empty();
    containerEl.addClass("sx-settings");
    containerEl.createEl("h2", {
      text: "时序 · 基础设置"
    });
    new external_obsidian_namespaceObject.Setting(containerEl).setName("默认打开页面").setDesc("每次打开时序插件时默认显示的视图（推荐「我的一天」）").addDropdown(d => {
      d.addOption("day", "我的一天").addOption("list", "全部").addOption("quadrant", "四象限").addOption("schedule", "日程").addOption("week", "我的一周").addOption("month", "我的一月").addOption("undated", "待排期").addOption("repeat", "重复").addOption("memo", "备忘录").addOption("stats", "统计复盘");
      d.setValue(this.plugin.settings.defaultSection || "day");
      d.onChange(async v => {
        this.plugin.settings.defaultSection = v;
        await this.plugin.saveSettings();
      });
    });
    new external_obsidian_namespaceObject.Setting(containerEl).setName("事项文件夹").setDesc("存放清单 Markdown 的目录，每个清单对应一个 .md 文件").addText(t => t.setValue(this.plugin.settings.folder).onChange(async v => {
      this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
      await this.plugin.saveSettings();
      await this.plugin.store.load();
      this.plugin.store.trigger("update");
    }));
    new external_obsidian_namespaceObject.Setting(containerEl).setName("备忘录文件夹").setDesc("存放备忘录 Markdown 的目录，子文件夹即分类").addText(t => t.setValue(this.plugin.settings.memoFolder).onChange(async v => {
      this.plugin.settings.memoFolder = v.trim() || DEFAULT_SETTINGS.memoFolder;
      await this.plugin.saveSettings();
      this.plugin.store.trigger("update");
    }));
    new external_obsidian_namespaceObject.Setting(containerEl).setName("默认排序方式").setDesc("重要优先：先重要紧急后到期日；时间优先：先到期日后重要紧急；手动排序：按拖拽顺序排列").addDropdown(d => {
      d.addOption("smart", "重要优先").addOption("time", "时间优先").addOption("manual", "手动排序");
      d.setValue(this.plugin.settings.sortMode || "smart");
      d.onChange(async v => {
        this.plugin.settings.sortMode = v;
        await this.plugin.saveSettings();
        this.plugin.store.trigger("update");
      });
    });
    new external_obsidian_namespaceObject.Setting(containerEl).setName("到期未完成自动顺延").setDesc("打开及午夜跨天时自动把过期未完成的事项顺延到今天，并累计“已顺延 N 天”").addToggle(t => {
      t.setValue(this.plugin.settings.autoPostpone !== false);
      t.onChange(async v => {
        this.plugin.settings.autoPostpone = v;
        await this.plugin.saveSettings();
      });
    });
    containerEl.createEl("h2", {
      text: "使用帮助与快捷语法"
    });
    const help = containerEl.createDiv("sx-help-box");
    const addSection = (title, items) => {
      help.createEl("h3", {
        text: title
      });
      const ul = help.createEl("ul");
      for (const it of items) ul.createEl("li", {
        text: it
      });
    };
    addSection("1. 新建事项与自然语言语法", ["点击任意视图表头或卡片右侧「＋」按钮（或按快捷键 N），即可打开时光序风格「新建事项」弹窗，一站式设置日期、时间、四象限、清单、重复、标签与备注", "弹窗标题栏同时支持自然语言解析：如「明天下午3点 提交方案 #项目 重要」「每天早上8点 吃药」"]);
    addSection("2. 长期使用与全量历史搜索", ["所有历史记录原样保留在对应清单 Markdown 文件中，无需拆文件归档；已完成分组默认折叠并分页加载，万条记录依然流畅", "顶部搜索框（快捷键 /）自动进行全量历史检索，输入关键词即可命中并展开所有历史已完成与待办事项（支持标题、备注、#标签与清单名）"]);
    addSection("3. 鼠标与键盘快捷键", ["单击圆圈：完成 / 重新打开；右键任务行：标记失败、快捷改期、移动清单、删除；双击标题：原地改名", "点击左侧清单图标或清单菜单：自定义 16 种图标与 12 种主题色；拖拽侧边栏清单可自由调整排序", "N 新建事项 ｜ / 全局搜索 ｜ ↑/↓ 切换任务 ｜ Space 完成/重开 ｜ Ctrl/Cmd + Z 多步撤销 ｜ Esc 关闭抽屉或清空搜索"]);
  }
}
module.exports = __webpack_exports__;
/******/ })()
;