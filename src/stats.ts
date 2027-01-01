// 统计与复盘仪表盘 v3.2：KPI 四联卡（含周环比与近30天日均）+ 14/30天趋势切换 + 四象限分布 + 清单进度 + 本周已完成流水 + 一键复制日报/周报/月报 + 历史归档
import { Notice, setIcon } from "obsidian";
import { WEEKDAYS, addDays, fmtDate, fmtDuration, fmtMinutesHuman, fmtTargetMinutes, overdueDays, pad, parseDate, parseDateOrToday, today } from "./dates";
import { TaskNode, TaskStore } from "./store";

export function buildDailyMarkdownReport(store: TaskStore): string {
  const now = today();
  const nowDate = parseDateOrToday(now);
  const tomorrow = fmtDate(addDays(nowDate, 1));
  const doneToday: { list: string; t: TaskNode }[] = [];
  const openToday: { list: string; t: TaskNode }[] = [];
  const nextTomorrow: { list: string; t: TaskNode }[] = [];

  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === "x" && t.completedAt === now) doneToday.push({ list: l.name, t });
      else if (t.status === " " && t.due && t.due <= now) openToday.push({ list: l.name, t });
      else if (t.status === " " && t.due === tomorrow) nextTomorrow.push({ list: l.name, t });
    }
  }

  const lines: string[] = [
    `## 工作日报 · ${now} ${WEEKDAYS[nowDate.getDay()]}`,
    "",
    `- **今日完成**：${doneToday.length} 项 | **待跟进**：${openToday.length} 项`,
    "",
    "### ✅ 今日已完成",
  ];
  if (!doneToday.length) lines.push("- （暂无）");
  else for (const x of doneToday) lines.push(`- [x] [${x.list}] ${x.t.title}`);

  lines.push("", "### 🔄 待跟进 / 进行中");
  if (!openToday.length) lines.push("- （今日计划已全部清零）");
  else {
    for (const x of openToday) {
      const flag = x.t.important && x.t.urgent ? "（重要且紧急）" : x.t.important ? "（重要）" : "";
      lines.push(`- [ ] [${x.list}] ${x.t.title}${flag}`);
    }
  }

  lines.push("", `### 📅 明日计划（${tomorrow}）`);
  if (!nextTomorrow.length) lines.push("- （暂无排期）");
  else for (const x of nextTomorrow) lines.push(`- [ ] [${x.list}] ${x.t.title}${x.t.time ? ` ${x.t.time}` : ""}`);

  return lines.join("\n");
}

export function buildWeeklyMarkdownReport(store: TaskStore): string {
  const now = today();
  const nowDate = parseDateOrToday(now);
  const weekStartDate = addDays(nowDate, -((nowDate.getDay() + 6) % 7));
  const weekStart = fmtDate(weekStartDate);
  const weekEnd = fmtDate(addDays(weekStartDate, 6));
  const nextWeekEnd = fmtDate(addDays(weekStartDate, 13));

  const doneByList = new Map<string, TaskNode[]>();
  const nextWeekPlan: { list: string; t: TaskNode }[] = [];
  let totalDone = 0;

  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === "x" && t.completedAt && t.completedAt >= weekStart && t.completedAt <= weekEnd) {
        if (!doneByList.has(l.name)) doneByList.set(l.name, []);
        doneByList.get(l.name)?.push(t);
        totalDone++;
      } else if (t.status === " " && t.due && t.due > weekEnd && t.due <= nextWeekEnd) {
        nextWeekPlan.push({ list: l.name, t });
      }
    }
  }

  const lines: string[] = [
    `## 工作周报 · ${weekStart} ~ ${weekEnd}`,
    "",
    `- **本周完成**：${totalDone} 项 | **下周排期**：${nextWeekPlan.length} 项`,
    "",
    "### ✅ 本周已完成",
  ];
  if (!totalDone) {
    lines.push("- （本周暂无已完成记录）");
  } else {
    for (const [listName, items] of doneByList.entries()) {
      lines.push(`- **${listName}**（${items.length} 项）`);
      for (const t of items) lines.push(`  - [x] ${t.title}（${t.completedAt}）`);
    }
  }

  lines.push("", "### 📅 下周重点计划");
  if (!nextWeekPlan.length) lines.push("- （暂无排期）");
  else for (const x of nextWeekPlan) lines.push(`- [ ] [${x.list}] ${x.t.title}（${x.t.due}）`);

  return lines.join("\n");
}

export function buildMonthlyMarkdownReport(store: TaskStore, year: number, monthIndex: number): string {
  const prefix = `${year}-${pad(monthIndex + 1)}-`;
  const doneByList = new Map<string, TaskNode[]>();
  const activeDates = new Set<string>();
  let totalDone = 0;

  for (const l of store.lists) {
    for (const t of l.tasks) {
      const ref = t.status === "x" ? (t.completedAt || t.due) : null;
      if (ref && ref.startsWith(prefix)) {
        if (!doneByList.has(l.name)) doneByList.set(l.name, []);
        doneByList.get(l.name)?.push(t);
        activeDates.add(ref);
        totalDone++;
      }
    }
  }

  const lines: string[] = [
    `## 工作月报 · ${year}年${monthIndex + 1}月`,
    "",
    `- **本月完成**：${totalDone} 项 | **活跃天数**：${activeDates.size} 天`,
    "",
    "### ✅ 本月完成清单",
  ];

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

export function renderStatsView(
  board: HTMLElement,
  store: TaskStore,
  opts?: { trendDays?: 14 | 30; onChangeTrendDays?: (d: 14 | 30) => void }
) {
  board.classList.add("sx-stats-board");
  const wrap = board.createDiv("sx-stats");
  wrap.dataset.scrollKey = "stats:main";

  const trendDays = opts?.trendDays === 30 ? 30 : 14;
  const now = today();
  const nowDate = parseDateOrToday(now);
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
  const doneByDay = new Map<string, number>();
  const recentDoneByDay = new Map<string, { list: string; task: TaskNode }[]>();
  const quadCounts = [0, 0, 0, 0];

  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === " ") {
        totalOpen++;
        if (t.due && t.due <= now) openToday++;
        if (t.postponed > 0 || overdueDays(t.due, now) > 0) overdueCount++;
        if (t.important && t.urgent) quadCounts[0]++;
        else if (t.important) quadCounts[1]++;
        else if (t.urgent) quadCounts[2]++;
        else quadCounts[3]++;
      } else if (t.status === "x") {
        totalDone++;
        if (t.completedAt) {
          doneByDay.set(t.completedAt, (doneByDay.get(t.completedAt) || 0) + 1);
          if (t.completedAt === now) doneToday++;
          if (t.completedAt >= cutoff30 && t.completedAt <= now) doneLast30++;
          if (t.completedAt >= weekStart && t.completedAt <= now) {
            doneThisWeek++;
            if (!recentDoneByDay.has(t.completedAt)) recentDoneByDay.set(t.completedAt, []);
            recentDoneByDay.get(t.completedAt)?.push({ list: l.name, task: t });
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
    if ((doneByDay.get(dStr) || 0) > 0) streak++;
    else if (i === 0) continue;
    else break;
  }

  const topBar = wrap.createDiv("sx-stats-top");
  const intro = topBar.createDiv("sx-stats-intro");
  intro.createDiv("sx-stats-heading").setText("个人效率复盘");
  intro.createDiv("sx-stats-sub").setText(`${now} ${WEEKDAYS[nowDate.getDay()]} · 近30天日均 ${(doneLast30 / 30).toFixed(1)} 项 · 累计完成 ${totalDone} 项`);

  const topBtns = topBar.createDiv("sx-stats-actions");

  const copyDay = topBtns.createEl("button", { cls: "sx-btn" });
  setIcon(copyDay.createSpan("sx-btn-ic"), "copy");
  copyDay.createSpan().setText("复制日报");
  copyDay.addEventListener("click", () => {
    void (async () => {
    try {
      await navigator.clipboard.writeText(buildDailyMarkdownReport(store));
      new Notice("今日日报已复制到剪贴板");
    } catch {
      new Notice("已生成日报");
    }
    })();
  });

  const copyWeek = topBtns.createEl("button", { cls: "sx-btn-primary" });
  setIcon(copyWeek.createSpan("sx-btn-ic"), "copy");
  copyWeek.createSpan().setText("复制周报");
  copyWeek.addEventListener("click", () => {
    void (async () => {
    try {
      await navigator.clipboard.writeText(buildWeeklyMarkdownReport(store));
      new Notice("本周周报已复制到剪贴板");
    } catch {
      new Notice("已生成周报");
    }
    })();
  });

  const kpiGrid = wrap.createDiv("sx-kpi-grid");
  const todayTotal = doneToday + openToday;
  const todayRate = todayTotal ? Math.round((doneToday / todayTotal) * 100) : 0;
  const weekDiff = doneThisWeek - doneLastWeek;
  const weekSub =
    doneLastWeek > 0
      ? `较上周 ${weekDiff > 0 ? `+${weekDiff}` : weekDiff === 0 ? "持平" : `${weekDiff}`} · 近30天 ${doneLast30} 项`
      : `近30天完成 ${doneLast30} 项 · 日均 ${(doneLast30 / 30).toFixed(1)}`;

  const mkKpi = (label: string, value: string, sub: string, icon: string, tone: string) => {
    const card = kpiGrid.createDiv(`sx-kpi-card is-${tone}`);
    const head = card.createDiv("sx-kpi-head");
    head.createSpan("sx-kpi-label").setText(label);
    setIcon(head.createSpan("sx-kpi-ic"), icon);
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
    for (const d of [14, 30] as const) {
      const b = seg.createEl("button", { cls: "sx-seg-btn" + (trendDays === d ? " is-on" : ""), text: `${d}天` });
      b.addEventListener("click", () => opts.onChangeTrendDays?.(d));
    }
  }

  const daysArr: { date: string; label: string; count: number }[] = [];
  let maxDay = 1;
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = addDays(nowDate, -i);
    const ds = fmtDate(d);
    const c = doneByDay.get(ds) || 0;
    if (c > maxDay) maxDay = c;
    const showLbl = trendDays === 14 || i % 5 === 0 || i === 0;
    daysArr.push({ date: ds, label: showLbl ? `${d.getMonth() + 1}/${d.getDate()}` : "", count: c });
  }

  const chartBox = trendCard.createDiv("sx-bar-chart" + (trendDays === 30 ? " is-dense" : ""));
  for (const item of daysArr) {
    const col = chartBox.createDiv("sx-bar-col" + (item.date === now ? " is-today" : ""));
    col.title = `${item.date}：完成 ${item.count} 项`;
    const val = col.createDiv("sx-bar-val");
    if (item.count > 0 && (trendDays === 14 || item.count >= maxDay * 0.6)) val.setText(String(item.count));
    const track = col.createDiv("sx-bar-track");
    const fill = track.createDiv("sx-bar-fill");
    fill.style.height = item.count > 0 ? `${Math.max(10, Math.round((item.count / maxDay) * 100))}%` : "4px";
    if (item.count === 0) fill.classList.add("is-zero");
    col.createDiv("sx-bar-lbl").setText(item.label);
  }

  const quadCard = midGrid.createDiv("sx-stats-card");
  quadCard.createDiv("sx-stats-card-title").setText("待办四象限分布");
  const quadMeta = [
    { name: "Ⅰ 重要且紧急", count: quadCounts[0], color: "#e11d48" },
    { name: "Ⅱ 重要不紧急", count: quadCounts[1], color: "#d97706" },
    { name: "Ⅲ 紧急不重要", count: quadCounts[2], color: "#2563eb" },
    { name: "Ⅳ 不重要不紧急", count: quadCounts[3], color: "#94a3b8" },
  ];
  const quadTotal = quadCounts.reduce((a, b) => a + b, 0) || 1;
  const stackBar = quadCard.createDiv("sx-stack-bar");
  for (const q of quadMeta) {
    if (!q.count) continue;
    const seg = stackBar.createDiv("sx-stack-seg");
    seg.style.width = `${(q.count / quadTotal) * 100}%`;
    seg.style.background = q.color;
    seg.title = `${q.name}：${q.count} 项`;
  }
  const quadList = quadCard.createDiv("sx-quad-stat-list");
  for (const q of quadMeta) {
    const pct = totalOpen ? Math.round((q.count / totalOpen) * 100) : 0;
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
    const open = l.tasks.filter((t) => t.status === " ").length;
    const done = l.tasks.filter((t) => t.status === "x").length;
    const done30 = l.tasks.filter((t) => t.status === "x" && t.completedAt && t.completedAt >= cutoff30).length;
    const total = open + done30;
    const pct = total ? Math.round((done30 / total) * 100) : done > 0 ? 100 : 0;

    const r = listRows.createDiv("sx-list-stat-row");
    const left = r.createDiv("sx-list-stat-left");
    const ic = left.createSpan("sx-list-ic c-" + store.colorOf(l.name));
    setIcon(ic, store.iconOf(l.name));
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
      for (const it of recentDoneByDay.get(dStr) ?? []) {
        const row = itemsBox.createDiv("sx-done-log-row");
        row.createSpan("sx-done-log-check c-" + store.colorOf(it.list)).setText("✓");
        row.createSpan("sx-done-log-title").setText(it.task.title);
      }
    }
  }
}

export function buildTimerMarkdownReport(store: TaskStore, rangeDays = 7): string {
  const now = today();
  const nowDate = parseDateOrToday(now);
  const dates: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    dates.push(fmtDate(addDays(nowDate, -i)));
  }
  let totalSec = 0;
  const byTask = new Map<string, { title: string; listName: string; seconds: number; days: number; targetMinutes: number | null }>();
  const dayLines: string[] = [];
  const logs = store.getTimerLogs();
  const act = store.getActiveTimer();

  for (const d of [...dates].reverse()) {
    const entries = [...(logs[d] || [])];
    const mapDay = new Map<string, { title: string; listName: string; seconds: number; targetMinutes: number | null }>();
    for (const e of entries) {
      mapDay.set(e.taskKey, { title: e.title, listName: e.listName, seconds: e.seconds, targetMinutes: e.targetMinutes ?? null });
    }
    if (act && (act.date === d || now === d)) {
      const live = store.getActiveElapsedSeconds();
      const prev = mapDay.get(act.taskKey);
      if (prev) prev.seconds += live;
      else if (live > 0) mapDay.set(act.taskKey, { title: act.title, listName: act.listName, seconds: live, targetMinutes: act.targetMinutes });
    }
    const dayArr = [...mapDay.entries()].filter(([, v]) => v.seconds > 0).sort((a, b) => b[1].seconds - a[1].seconds);
    if (!dayArr.length) continue;
    const dayTotal = dayArr.reduce((acc, [, v]) => acc + v.seconds, 0);
    totalSec += dayTotal;
    dayLines.push(`- **${d}**（共 ${fmtMinutesHuman(dayTotal)}）：` + dayArr.map(([, v]) => `${v.title} ${fmtMinutesHuman(v.seconds)}`).join(" · "));
    for (const [key, v] of dayArr) {
      const prev = byTask.get(key);
      if (prev) {
        prev.seconds += v.seconds;
        prev.days += 1;
        if (v.targetMinutes) prev.targetMinutes = v.targetMinutes;
      } else {
        byTask.set(key, { title: v.title, listName: v.listName, seconds: v.seconds, days: 1, targetMinutes: v.targetMinutes });
      }
    }
  }

  const lines: string[] = [
    `## ⏱️ 时序计时统计（近 ${rangeDays} 天，截至 ${now}）`,
    "",
    `- 累计专注：**${fmtMinutesHuman(totalSec)}**`,
    `- 今日专注：**${fmtMinutesHuman(store.getTotalLoggedSeconds(now))}**`,
    "",
  ];
  if (byTask.size) {
    lines.push("### 各任务累计时长");
    for (const item of [...byTask.values()].sort((a, b) => b.seconds - a.seconds)) {
      const tgt = item.targetMinutes ? `（每日目标 ${fmtTargetMinutes(item.targetMinutes)}）` : "";
      lines.push(`- [${item.listName}] ${item.title}${tgt}：**${fmtMinutesHuman(item.seconds)}**（活跃 ${item.days} 天）`);
    }
    lines.push("");
  }
  if (dayLines.length) {
    lines.push("### 每日计时记录");
    lines.push(...dayLines);
  } else {
    lines.push("暂无计时记录。");
  }
  return lines.join("\n");
}

export function renderTimerStatsView(
  container: HTMLElement,
  store: TaskStore,
  rangeDays: 7 | 14 | 30,
  onRangeChange: (d: 7 | 14 | 30) => void,
  onOpenTask: (taskId: string) => void
) {
  const now = today();
  const nowDate = parseDateOrToday(now);
  const dates: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    dates.push(fmtDate(addDays(nowDate, -i)));
  }

  const logs = store.getTimerLogs();
  const act = store.getActiveTimer();

  // 收集所有带计时目标的活跃任务，以及近 rangeDays 天内有计时记录的任务
  interface TaskTimerSummary {
    key: string;
    title: string;
    listName: string;
    taskId: string | null;
    targetMinutes: number | null;
    todaySec: number;
    rangeSec: number;
    activeDays: number;
    isRunning: boolean;
  }

  const taskMap = new Map<string, TaskTimerSummary>();
  for (const l of store.lists) {
    for (const t of l.tasks) {
      if (t.status === " " && (t.timerEnabled || (t.targetMinutes && t.targetMinutes > 0) || store.isTaskTiming(t.id, l.name, t.title))) {
        const key = store.taskTimerKey(l.name, t.title);
        if (!taskMap.has(key)) {
          taskMap.set(key, {
            key,
            title: t.title,
            listName: l.name,
            taskId: t.id,
            targetMinutes: t.targetMinutes ?? null,
            todaySec: store.getTaskLoggedSeconds(now, l.name, t.title),
            rangeSec: 0,
            activeDays: 0,
            isRunning: store.isTaskTiming(t.id, l.name, t.title),
          });
        }
      }
    }
  }

  const dailyTotals: { date: string; seconds: number; entries: { key: string; title: string; listName: string; seconds: number; targetMinutes: number | null }[] }[] = [];
  let rangeTotalSec = 0;
  let activeDaysCount = 0;
  let goalHitDays = 0;

  for (const d of dates) {
    const dayMap = new Map<string, { title: string; listName: string; seconds: number; targetMinutes: number | null }>();
    for (const e of logs[d] || []) {
      dayMap.set(e.taskKey, { title: e.title, listName: e.listName, seconds: e.seconds, targetMinutes: e.targetMinutes ?? null });
    }
    if (act && (act.date === d || now === d)) {
      const live = store.getActiveElapsedSeconds();
      const prev = dayMap.get(act.taskKey);
      if (prev) prev.seconds += live;
      else dayMap.set(act.taskKey, { title: act.title, listName: act.listName, seconds: live, targetMinutes: act.targetMinutes });
    }

    const entries = [...dayMap.entries()]
      .map(([key, v]) => ({ key, ...v }))
      .filter((x) => x.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds);

    const daySec = entries.reduce((acc, x) => acc + x.seconds, 0);
    dailyTotals.push({ date: d, seconds: daySec, entries });
    rangeTotalSec += daySec;
    if (daySec > 0) activeDaysCount++;

    const hitAnyGoal = entries.some((x) => x.targetMinutes && x.targetMinutes > 0 && x.seconds >= x.targetMinutes * 60);
    if (hitAnyGoal) goalHitDays++;

    for (const e of entries) {
      let item = taskMap.get(e.key);
      if (!item) {
        const liveHit = store.lists
          .find((l) => l.name === e.listName)
          ?.tasks.find((t) => t.title.trim() === e.title.trim() && t.status === " ");
        item = {
          key: e.key,
          title: e.title,
          listName: e.listName,
          taskId: liveHit ? liveHit.id : null,
          targetMinutes: liveHit?.targetMinutes ?? e.targetMinutes ?? null,
          todaySec: store.getTaskLoggedSeconds(now, e.listName, e.title),
          rangeSec: 0,
          activeDays: 0,
          isRunning: liveHit ? store.isTaskTiming(liveHit.id, e.listName, e.title) : (act?.taskKey === e.key),
        };
        taskMap.set(e.key, item);
      }
      item.rangeSec += e.seconds;
      item.activeDays += 1;
      if (!item.targetMinutes && e.targetMinutes) item.targetMinutes = e.targetMinutes;
    }
  }

  const todayTotalSec = store.getTotalLoggedSeconds(now);
  const avgSec = activeDaysCount > 0 ? Math.round(rangeTotalSec / activeDaysCount) : 0;
  const timedTasks = [...taskMap.values()].sort((a, b) => {
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    if (a.todaySec !== b.todaySec) return b.todaySec - a.todaySec;
    return b.rangeSec - a.rangeSec;
  });
  const tasksWithTarget = timedTasks.filter((t) => t.targetMinutes && t.targetMinutes > 0);
  const todayTargetsHit = tasksWithTarget.filter((t) => t.todaySec >= (t.targetMinutes || 0) * 60).length;

  const wrap = container.createDiv("sx-stats sx-timer-stats");

  // 顶部工具栏：范围切换 + 复制报表
  const topBar = wrap.createDiv("sx-stats-actions");
  const rangeSeg = topBar.createDiv("sx-seg");
  const ranges: (7 | 14 | 30)[] = [7, 14, 30];
  for (const r of ranges) {
    const rb = rangeSeg.createEl("button", { cls: "sx-seg-btn" + (rangeDays === r ? " is-active" : ""), text: `近${r}天` });
    rb.addEventListener("click", () => onRangeChange(r));
  }

  const copyBtn = topBar.createEl("button", { cls: "sx-btn" });
  setIcon(copyBtn.createSpan("sx-btn-ic"), "copy");
  copyBtn.createSpan().setText("复制计时报表");
  copyBtn.addEventListener("click", () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(buildTimerMarkdownReport(store, rangeDays));
        new Notice("已复制计时统计报表");
      } catch {
        new Notice("复制失败，请检查剪贴板权限");
      }
    })();
  });

  // 1. 2x2 KPI 四联卡
  const kpi = wrap.createDiv("sx-kpi-grid");
  const addKpi = (val: string, label: string, sub: string, cls = "", liveKey?: string) => {
    const c = kpi.createDiv(`sx-kpi-card ${cls}`);
    const vEl = c.createDiv("sx-kpi-val");
    vEl.setText(val);
    if (liveKey) vEl.dataset.timerLive = liveKey;
    c.createDiv("sx-kpi-label").setText(label);
    if (sub) c.createDiv("sx-kpi-sub").setText(sub);
  };
  addKpi(
    fmtMinutesHuman(todayTotalSec),
    "今日累计专注",
    act ? `正在计时：${act.title}` : "点击任意任务即可开始计时",
    act ? "is-accent" : "",
    "today-total"
  );
  addKpi(
    fmtMinutesHuman(rangeTotalSec),
    `近 ${rangeDays} 天累计`,
    `活跃 ${activeDaysCount} 天`,
    ""
  );
  addKpi(
    fmtMinutesHuman(avgSec),
    "活跃日均时长",
    activeDaysCount ? `按近 ${rangeDays} 天活跃日计算` : "暂无活跃记录",
    ""
  );
  addKpi(
    tasksWithTarget.length ? `${todayTargetsHit}/${tasksWithTarget.length}` : `${goalHitDays} 天`,
    tasksWithTarget.length ? "今日目标达标" : "目标达标天数",
    tasksWithTarget.length ? `近 ${rangeDays} 天共 ${goalHitDays} 天达标` : "为任务设置每日目标可追踪达标",
    todayTargetsHit > 0 && todayTargetsHit === tasksWithTarget.length && tasksWithTarget.length > 0 ? "is-done" : ""
  );

  // 2. 每日专注时长柱状图
  const trendCard = wrap.createDiv("sx-stats-card");
  trendCard.createDiv("sx-stats-card-title").setText(`每日专注时长趋势（近 ${rangeDays} 天）`);
  const maxDaySec = Math.max(60, ...dailyTotals.map((d) => d.seconds));
  const bars = trendCard.createDiv("sx-trend-bars" + (rangeDays === 30 ? " is-dense" : ""));
  for (let i = 0; i < dailyTotals.length; i++) {
    const item = dailyTotals[i];
    const col = bars.createDiv("sx-trend-col" + (item.date === now ? " is-today" : ""));
    const labelStr = item.seconds > 0 ? fmtMinutesHuman(item.seconds) : "";
    col.title = `${item.date}：${fmtMinutesHuman(item.seconds)}`;
    const barWrap = col.createDiv("sx-trend-bar-wrap");
    const fill = barWrap.createDiv("sx-trend-bar sx-timer-bar-fill" + (item.seconds === 0 ? " is-zero" : ""));
    fill.style.height = item.seconds > 0 ? `${Math.max(10, Math.round((item.seconds / maxDaySec) * 100))}%` : "4px";
    if (rangeDays <= 14 || item.seconds > 0) {
      col.createDiv("sx-trend-num").setText(rangeDays === 30 && item.seconds < 60 ? "" : labelStr);
    } else {
      col.createDiv("sx-trend-num").setText("");
    }
    const showLbl = rangeDays <= 14 || i === 0 || i === dailyTotals.length - 1 || i % 5 === 0;
    col.createDiv("sx-trend-lbl").setText(showLbl ? item.date.slice(5) : "");
  }

  // 3. 各计时任务进度与快捷开关
  const tasksCard = wrap.createDiv("sx-stats-card");
  tasksCard.createDiv("sx-stats-card-title").setText("计时任务进度与快捷计时");
  if (!timedTasks.length) {
    tasksCard.createDiv("sx-empty sx-empty-compact").setText("暂无计时任务——新建或打开任意任务，设置每日计时目标或点击「开始计时」即可追踪。");
  } else {
    const listWrap = tasksCard.createDiv("sx-timer-task-list");
    for (const item of timedTasks) {
      const row = listWrap.createDiv("sx-timer-task-row" + (item.isRunning ? " is-running" : ""));
      const left = row.createDiv("sx-timer-task-main");
      const titleRow = left.createDiv("sx-timer-task-head");
      titleRow.createSpan(`sx-dot c-${store.colorOf(item.listName)}`);
      const titleBtn = titleRow.createSpan("sx-timer-task-name");
      titleBtn.setText(item.title);
      if (item.taskId) {
        titleBtn.addClass("is-clickable");
        const tid = item.taskId;
        titleBtn.addEventListener("click", () => onOpenTask(tid));
      }
      if (item.targetMinutes && item.targetMinutes > 0) {
        titleRow.createSpan("sx-timer-target-badge").setText(`每日 ${fmtTargetMinutes(item.targetMinutes)}`);
      }

      const metaRow = left.createDiv("sx-timer-task-meta");
      const todayEl = metaRow.createSpan("sx-timer-task-today");
      const todayText = item.isRunning ? fmtDuration(item.todaySec) : fmtMinutesHuman(item.todaySec);
      const targetStr = item.targetMinutes ? ` / ${fmtTargetMinutes(item.targetMinutes)}` : "";
      todayEl.setText(`今日 ${todayText}${targetStr}`);
      if (item.isRunning) todayEl.dataset.timerLive = "active-task-today";
      metaRow.createSpan("sx-timer-task-range").setText(`近${rangeDays}天 ${fmtMinutesHuman(item.rangeSec)} · ${item.activeDays}天`);

      if (item.targetMinutes && item.targetMinutes > 0) {
        const pct = Math.min(100, Math.round((item.todaySec / (item.targetMinutes * 60)) * 100));
        const prog = left.createDiv("sx-timer-prog-track");
        const fill = prog.createDiv("sx-timer-prog-fill" + (pct >= 100 ? " is-hit" : ""));
        fill.style.width = `${pct}%`;
      }

      if (item.taskId) {
        const tid = item.taskId;
        const btn = row.createEl("button", {
          cls: "sx-timer-ctrl-btn" + (item.isRunning ? " is-running" : ""),
          text: item.isRunning ? "⏸ 暂停" : "▶ 计时",
        });
        btn.addEventListener("click", () => {
          void store.toggleTimer(tid);
        });
      }
    }
  }

  // 4. 每日计时明细记录（倒序）
  const logCard = wrap.createDiv("sx-stats-card");
  logCard.createDiv("sx-stats-card-title").setText("每日计时明细");
  const activeDaysList = [...dailyTotals].reverse().filter((d) => d.seconds > 0);
  if (!activeDaysList.length) {
    logCard.createDiv("sx-empty sx-empty-compact").setText(`近 ${rangeDays} 天暂无计时记录`);
  } else {
    const logWrap = logCard.createDiv("sx-done-log");
    for (const day of activeDaysList) {
      const dObj = parseDate(day.date);
      const dayBlock = logWrap.createDiv("sx-done-log-day");
      const dayHead = dayBlock.createDiv("sx-timer-day-head");
      dayHead.createSpan("sx-done-log-date").setText(`${day.date} ${dObj ? WEEKDAYS[dObj.getDay()] : ""}`);
      dayHead.createSpan("sx-timer-day-sum").setText(`共 ${fmtMinutesHuman(day.seconds)}`);
      const itemsBox = dayBlock.createDiv("sx-done-log-items");
      for (const e of day.entries) {
        const r = itemsBox.createDiv("sx-timer-log-row");
        r.createSpan(`sx-dot c-${store.colorOf(e.listName)}`);
        r.createSpan("sx-timer-log-title").setText(e.title);
        const pct = day.seconds > 0 ? Math.max(6, Math.round((e.seconds / day.seconds) * 100)) : 0;
        const miniBar = r.createDiv("sx-timer-log-bar");
        miniBar.createDiv("sx-timer-log-bar-fill").style.width = `${pct}%`;
        const durTxt = e.targetMinutes && e.targetMinutes > 0
          ? `${fmtMinutesHuman(e.seconds)} / ${fmtTargetMinutes(e.targetMinutes)}`
          : fmtMinutesHuman(e.seconds);
        r.createSpan("sx-timer-log-dur").setText(durTxt);
      }
    }
  }
}
