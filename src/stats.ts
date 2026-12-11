// 统计与复盘仪表盘 v3.2：KPI 四联卡（含周环比与近30天日均）+ 14/30天趋势切换 + 四象限分布 + 清单进度 + 本周已完成流水 + 一键复制日报/周报/月报 + 历史归档
import { Notice, setIcon } from "obsidian";
import { WEEKDAYS, addDays, fmtDate, overdueDays, pad, parseDate, parseDateOrToday, today } from "./dates";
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
