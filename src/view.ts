// 主视图：左侧导航 + 事项分栏看板 + 右侧详情面板
import { ItemView, Menu, Modal, Notice, WorkspaceLeaf, setIcon, normalizePath, TFile } from "obsidian";
import { humanDate, humanRepeat, overdueDays, today, addDays, fmtDate, parseDate, WEEKDAYS } from "./dates";
import { dayLabel, isFestival, isTerm } from "./lunar";
import { ListInfo, TaskNode, TaskStore, walkTasks, smartSort, PALETTE } from "./store";

export const VIEW_TYPE_SHIXU = "shixu-view";

type Section = "list" | "quadrant" | "schedule" | "undated" | "repeat" | "memo" | "day" | "week" | "month";

const SECTIONS: { key: Section; label: string; group: string }[] = [
  { key: "list", label: "全部", group: "事项" },
  { key: "quadrant", label: "四象限", group: "事项" },
  { key: "schedule", label: "日程", group: "事项" },
  { key: "undated", label: "清单", group: "事项" },
  { key: "repeat", label: "重复", group: "事项" },
  { key: "memo", label: "备忘录", group: "记录" },
  { key: "day", label: "我的一天", group: "规划" },
  { key: "week", label: "我的一周", group: "规划" },
  { key: "month", label: "我的一月", group: "规划" },
];

export class ShixuView extends ItemView {
  private store: TaskStore;
  private section: Section = "list";
  private query = "";
  private selectedId: string | null = null;
  private focusList: string | null = null;
  private expanded = new Set<string>();
  private monthCursor = new Date();
  private planOffset = 0;
  private saveSettings: () => Promise<void>;

  constructor(leaf: WorkspaceLeaf, store: TaskStore, saveSettings: () => Promise<void>) {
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

  async onOpen() {
    this.registerEvent(this.store.on("update", () => this.render()));
    await this.store.load();
    this.render();
  }

  async onClose() {}

  // ---------- 渲染 ----------

  private render() {
    const root = this.contentEl;
    root.empty();
    root.addClass("sx-root");
    this.buildRail(root.createDiv("sx-rail"));

    const main = root.createDiv("sx-main");
    this.buildHeader(main.createDiv("sx-header"));
    const body = main.createDiv("sx-body");
    const board = body.createDiv("sx-board");

    switch (this.section) {
      case "list":
        this.renderBoard(board);
        break;
      case "undated":
        this.renderBoard(board);
        break;
      case "repeat":
        this.renderBoard(board, (t) => !!t.repeat, true);
        break;
      case "quadrant":
        this.renderQuadrant(board);
        break;
      case "memo":
        this.renderMemo(board);
        break;
      case "month":
        this.renderMonth(board);
        break;
      case "schedule":
      case "day":
        this.renderDays(board, 1);
        break;
      case "week":
        this.renderDays(board, 7);
        break;
    }

    if (this.selectedId) {
      const hit = this.store.find(this.selectedId);
      if (hit) this.buildDetail(body.createDiv("sx-detail"), hit.list, hit.task);
      else this.selectedId = null;
    }

    // 连续添加：重绘后把焦点还给同一个清单的输入框
    if (this.focusList) {
      const cols = board.querySelectorAll(".sx-col");
      cols.forEach((c) => {
        if (c.querySelector(".sx-col-name")?.textContent === this.focusList) {
          const input = c.querySelector(".sx-quickadd input") as HTMLInputElement | null;
          if (input) input.focus();
        }
      });
      this.focusList = null;
    }
  }

  private buildRail(el: HTMLElement) {
    const logo = el.createDiv("sx-logo");
    setIcon(logo.createSpan("sx-logo-icon"), "calendar-check");
    logo.createSpan().setText("时序");
    let lastGroup = "";
    for (const s of SECTIONS) {
      if (s.group && s.group !== lastGroup) {
        lastGroup = s.group;
        el.createDiv("sx-rail-group").setText(s.group);
      }
      const item = el.createDiv("sx-rail-item" + (this.section === s.key ? " is-active" : ""));
      item.createSpan().setText(s.label);
      const cnt = this.railCount(s.key);
      if (cnt !== null) item.createSpan("sx-col-count").setText(String(cnt));
      item.addEventListener("click", () => {
        this.section = s.key;
        this.render();
      });
    }
    const spacer = el.createDiv("sx-rail-spacer");
    void spacer;
    const add = el.createDiv("sx-rail-item sx-rail-add");
    add.setText("＋ 新建清单");
    add.addEventListener("click", () => this.promptNewList());
  }

  /** 左侧导航的未完成数量（与时光序一致） */
  private railCount(key: Section): number | null {
    let n = 0;
    if (key === "list") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => { if (t.status === " ") n++; });
      return n;
    }
    if (key === "quadrant") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => { if (t.status === " " && (t.important || t.urgent)) n++; });
      return n;
    }
    if (key === "repeat") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => { if (t.status === " " && t.repeat) n++; });
      return n;
    }
    if (key === "memo") {
      return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(this.store.memoFolder + "/")).length;
    }
    return null;
  }

  /** 当前视图对应的“隐藏已完成”分组：tasks = 清单类视图，plan = 日/周，month = 月历 */
  private hideKey(): "tasks" | "plan" | "month" {
    if (this.section === "month") return "month";
    if (this.section === "day" || this.section === "week") return "plan";
    return "tasks";
  }

  private hideDone(): boolean {
    const v = this.store.getSettings().hideDoneByView;
    return !v || v[this.hideKey()] !== false;
  }

  // ---------- 排序 ----------
  private sortMode(): "smart" | "time" {
    return this.store.getSettings().sortMode === "time" ? "time" : "smart";
  }
  private sortRows<T extends { task: TaskNode }>(rows: T[]): T[] {
    return smartSort(rows, this.sortMode());
  }
  private sortLabel(): string {
    return this.sortMode() === "smart" ? "重要优先" : "时间优先";
  }

  private buildHeader(el: HTMLElement) {
    const title = el.createDiv("sx-title");
    const s = SECTIONS.find((x) => x.key === this.section)!;
    title.setText(this.section === "memo" ? "备忘录" : `${s.group} · ${s.label}`);
    const nav = el.createDiv("sx-nav");
    const navBtn = (label: string, fn: () => void) => {
      const b = nav.createEl("button", { cls: "sx-btn", text: label });
      b.addEventListener("click", () => {
        fn();
        this.render();
      });
    };
    if (this.section === "month") {
      const y = this.monthCursor.getFullYear();
      const m = this.monthCursor.getMonth();
      title.setText(`${y}年${m + 1}月`);
      navBtn("‹", () => (this.monthCursor = new Date(y, m - 1, 1)));
      navBtn("本月", () => {
        const d = new Date();
        this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1);
      });
      navBtn("›", () => (this.monthCursor = new Date(y, m + 1, 1)));
    }
    if (this.section === "day" || this.section === "week") {
      const step = this.section === "day" ? 1 : 7;
      navBtn("‹", () => (this.planOffset -= step));
      navBtn(this.section === "day" ? "今天" : "本周", () => (this.planOffset = 0));
      navBtn("›", () => (this.planOffset += step));
    }
    if (this.section === "list" || this.section === "undated" || this.section === "repeat" || this.section === "quadrant") {
      const sb = nav.createEl("button", { cls: "sx-btn sx-sort", text: "排序：" + this.sortLabel() });
      sb.title = "点击切换：重要优先 ↔ 时间优先";
      sb.addEventListener("click", async () => {
        const st = this.store.getSettings();
        st.sortMode = this.sortMode() === "smart" ? "time" : "smart";
        await this.saveSettings();
        this.render();
      });
      const search = el.createEl("input", { cls: "sx-search", type: "search", placeholder: "搜索事项" });
      search.value = this.query;
      search.addEventListener("input", () => {
        this.query = search.value.trim();
        const board = this.contentEl.querySelector(".sx-board") as HTMLElement;
        if (board) {
          board.empty();
          if (this.section === "list") this.renderBoard(board);
          else if (this.section === "undated") this.renderBoard(board);
          else if (this.section === "repeat") this.renderBoard(board, (t) => !!t.repeat, true);
          else this.renderQuadrant(board);
        }
      });
    }
    if (this.section === "memo") return;
    const hide = el.createDiv("sx-toggle");
    const cb = hide.createEl("input", { type: "checkbox" });
    cb.checked = this.hideDone();
    cb.addEventListener("change", async () => {
      const st = this.store.getSettings();
      st.hideDoneByView = st.hideDoneByView || { tasks: true, plan: true, month: false };
      st.hideDoneByView[this.hideKey()] = cb.checked;
      await this.saveSettings();
      this.render();
    });
    hide.createSpan().setText("隐藏已完成");
  }

  // ---------- 分栏看板 ----------

  private matches(t: TaskNode): boolean {
    if (!this.query) return true;
    const q = this.query.toLowerCase();
    let hit = t.title.toLowerCase().includes(q) || t.note.some((n) => n.toLowerCase().includes(q));
    if (!hit) walkTasks(t.children, (c) => (hit = hit || c.title.toLowerCase().includes(q)));
    return hit;
  }

  private visible(t: TaskNode, filter?: (t: TaskNode) => boolean): boolean {
    if (this.hideDone() && t.status !== " ") return false;
    if (filter && !filter(t) && t.children.length === 0) return false;
    return this.matches(t);
  }

  private renderBoard(board: HTMLElement, filter?: (t: TaskNode) => boolean, groupByRepeat = false) {
    const hideDone = this.hideDone();
    const groups: { title: string; lists: ListInfo[] }[] = [];
    if (groupByRepeat) {
      for (const key of ["每天", "每周", "每月", "自定义"]) {
        const tasks: TaskNode[] = [];
        for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
          if (t.repeat && (!hideDone || t.status === " ")) {
            const r = humanRepeat(t.repeat);
            if (key === "自定义" ? !["每天", "每周", "每月"].includes(r) : r === key) tasks.push(t);
          }
        });
        groups.push({ title: key, lists: [{ name: key, path: "", tasks }] });
      }
    } else {
      for (const l of this.store.lists) groups.push({ title: l.name, lists: [l] });
    }

    if (!groupByRepeat && !filter) this.buildAggregate(board);

    for (const g of groups) {
      const l = g.lists[0];
      const col = board.createDiv("sx-col");
      const head = col.createDiv("sx-col-head");
      const dot = head.createSpan("sx-dot c-" + this.store.colorOf(l.name));
      void dot;
      head.createSpan("sx-col-name").setText(g.title);
      const count = l.tasks.filter((t) => t.status === " ").length;
      head.createSpan("sx-col-count").setText(String(count));
      if (!groupByRepeat) {
        const more = head.createSpan("sx-col-more");
        setIcon(more, "ellipsis");
        more.addEventListener("click", (ev) => {
          const menu = new Menu();
          menu.addItem((m) => m.setTitle("重命名清单").onClick(() => this.promptRenameList(l.name)));
          menu.addItem((m) => m.setTitle("清单颜色").onClick(() => this.showColorPicker(ev as MouseEvent, l.name)));
          menu.addItem((m) => m.setTitle("左移").onClick(() => this.store.moveList(l.name, -1)));
          menu.addItem((m) => m.setTitle("右移").onClick(() => this.store.moveList(l.name, 1)));
          menu.addItem((m) => m.setTitle("打开文件").onClick(() => this.openFile(l.path)));
          menu.addItem((m) => m.setTitle("删除清单").onClick(async () => {
            if (!window.confirm(`确定删除清单「${l.name}」及其 ${l.tasks.length} 条事项？`)) return;
            const f = this.app.vault.getAbstractFileByPath(l.path);
            if (f) await this.app.vault.delete(f as any);
            await this.store.load();
            this.store.trigger("update");
          }));
          menu.showAtMouseEvent(ev as MouseEvent);
        });
      }
      const listEl = col.createDiv("sx-col-body");
      let any = false;
      const ordered = this.sortRows(l.tasks.map((task) => ({ task }))).map((r) => r.task);
      for (const t of ordered) {
        if (this.visible(t, filter)) {
          any = true;
          this.buildTask(listEl, l, t);
        }
      }
      if (!any) listEl.createDiv("sx-empty").setText(this.query ? "无匹配事项" : "暂无事项");
      if (!groupByRepeat) this.buildQuickAdd(col, l.name);
    }
    if (groupByRepeat) return;
    const addCol = board.createDiv("sx-col sx-col-add");
    addCol.setText("＋ 清单");
    addCol.addEventListener("click", () => this.promptNewList());
  }

  /** 「全部」汇总列：所有清单的事项按清单颜色区分，待办优先、按日期排序 */
  private buildAggregate(board: HTMLElement) {
    const hideDone = this.hideDone();
    const items: { list: ListInfo; task: TaskNode }[] = [];
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (hideDone && t.status !== " ") continue;
        if (!this.matches(t)) continue;
        items.push({ list: l, task: t });
      }
    }
    const sortedAll = this.sortRows(items);
    items.length = 0;
    items.push(...sortedAll);
    const col = board.createDiv("sx-col sx-col-all");
    const head = col.createDiv("sx-col-head");
    head.createSpan("sx-col-name").setText("全部");
    let openTotal = 0;
    for (const l of this.store.lists) walkTasks(l.tasks, (t) => { if (t.status === " " && this.matches(t)) openTotal++; });
    head.createSpan("sx-col-count").setText(String(openTotal));
    const body = col.createDiv("sx-col-body");
    if (!items.length) body.createDiv("sx-empty").setText(this.query ? "无匹配事项" : "暂无事项");
    for (const it of items) this.buildTask(body, it.list, it.task);
  }

  private buildQuickAdd(col: HTMLElement, listName: string) {
    const wrap = col.createDiv("sx-quickadd");
    const input = wrap.createEl("input", { type: "text", placeholder: "输入事项，回车添加（支持：明天 / 周五 / 每月 / 重要）" });
    input.addEventListener("keydown", async (ev) => {
      if ((ev as KeyboardEvent).key === "Enter") {
        const v = input.value.trim();
        if (!v) return;
        this.focusList = listName;
        await this.store.addTask(listName, v);
        input.value = "";
      }
    });
  }

  private buildTask(parent: HTMLElement, list: ListInfo, t: TaskNode, depth = 0) {
    const pr = (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
    const row = parent.createDiv("sx-task" + (t.status !== " " ? " is-done" : "") + (pr ? ` sx-p${pr}` : "") + (t.id === this.selectedId ? " is-selected" : ""));
    row.dataset.id = t.id;
    const line = row.createDiv("sx-task-line");
    line.style.paddingLeft = `${depth * 18}px`;

    const circle = line.createEl("button", { cls: "sx-circle c-" + this.store.colorOf(list.name) });
    circle.setText(t.status === "x" ? "✓" : t.status === "-" ? "✕" : "");
    circle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.store.toggle(t.id);
    });
    circle.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.taskMenu(ev as MouseEvent, t, list);
    });

    const text = line.createDiv("sx-task-text");
    const title = text.createDiv("sx-task-title");
    title.createSpan("sx-title-text").setText(t.title);
    if (t.children.length) {
      const prog = title.createSpan("sx-task-prog");
      const done = t.children.filter((c) => c.status !== " ").length;
      prog.setText(`${done}/${t.children.length}`);
    }
    if (t.status === " ") {
      const meta = text.createDiv("sx-task-meta");
      const od = t.postponed || overdueDays(t.due);
      const parts: string[] = [];
      if (t.due) parts.push(humanDate(t.due) + (od > 0 ? ` 已顺延${od}天` : "") + (t.time ? ` ${t.time}` : ""));
      if (t.repeat) parts.push("🔁 " + humanRepeat(t.repeat));
      meta.setText(parts.join("  "));
    } else {
      const meta = text.createDiv("sx-task-meta");
      const d = parseDate(t.completedAt);
      const wd = d ? " " + WEEKDAYS[d.getDay()] : "";
      meta.setText((t.status === "x" ? "完成 " : "失败 ") + (t.completedAt ? `${t.completedAt}${wd}` : ""));
    }
    if (t.note.length) text.createDiv("sx-task-note").setText(t.note.join(" "));

    // 折叠箭头固定在行尾（有子任务时始终显示）
    if (t.children.length) {
      const open = this.expanded.has(t.id);
      const chev = line.createEl("button", { cls: "sx-chevron" + (open ? " is-open" : "") });
      setIcon(chev, open ? "chevron-down" : "chevron-right");
      chev.title = open ? "折叠子任务" : "展开子任务";
      chev.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (this.expanded.has(t.id)) this.expanded.delete(t.id);
        else this.expanded.add(t.id);
        this.render();
      });
    }

    line.addEventListener("click", () => {
      this.selectedId = t.id;
      this.render();
    });
    if (this.expanded.has(t.id)) {
      const hideDone = this.hideDone();
      for (const c of t.children) if (!hideDone || c.status === " ") this.buildTask(row, list, c, depth + 1);
    }
  }

  private taskMenu(ev: MouseEvent, t: TaskNode, list: ListInfo) {
    const menu = new Menu();
    menu.addItem((m) => m.setTitle(t.status === " " ? "完成" : "重新打开").onClick(() => this.store.toggle(t.id)));
    if (t.status === " ") menu.addItem((m) => m.setTitle("标记失败").onClick(() => this.store.toggle(t.id, true)));
    menu.addItem((m) => m.setTitle("顺延到今天").onClick(() => this.store.postpone(t.id, today())));
    menu.addItem((m) => m.setTitle("顺延到明天").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today())!, 1)))));
    menu.addItem((m) => m.setTitle("顺延一周").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today())!, 7)))));
    const others = this.store.lists.filter((l) => l.name !== list.name);
    if (others.length) {
      menu.addItem((m) => {
        m.setTitle("移动到清单");
        const sub = (m as any).setSubmenu();
        for (const l of others) sub.addItem((s: any) => s.setTitle(l.name).onClick(() => this.store.moveTask(t.id, l.name)));
      });    }
    menu.addItem((m) => m.setTitle("编辑").onClick(() => {
      this.selectedId = t.id;
      this.render();
    }));
    menu.addItem((m) => m.setTitle("删除").onClick(async () => {
      await this.store.remove(t.id);
      if (this.selectedId === t.id) this.selectedId = null;
      new Notice("已删除");
    }));
    menu.showAtMouseEvent(ev);
  }

  // ---------- 日程 / 规划：按天分卡片 ----------

  private renderDays(board: HTMLElement, days: number) {
    const start = addDays(parseDate(today())!, this.planOffset);
    if (days === 7) start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const hideDone = this.hideDone();
    if (days === 7) board.addClass("sx-week");
    for (let i = 0; i < days; i++) {
      const d = fmtDate(addDays(start, i));
      const isToday = d === today();
      const col = board.createDiv("sx-col sx-day" + (days === 1 ? " sx-day-single" : "") + (isToday ? " is-today" : ""));
      const head = col.createDiv("sx-col-head");
      const dateObj = parseDate(d)!;
      const md = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
      head.createSpan("sx-col-name").setText(days === 1 ? `${isToday ? "今天 · " : ""}${md} ${WEEKDAYS[dateObj.getDay()]}` : `${d.slice(5)} ${WEEKDAYS[dateObj.getDay()]}`);
      const cnt = head.createSpan("sx-col-count");
      void cnt;
      const body = col.createDiv("sx-col-body");
      let any = false;
      const rows: { list: ListInfo; task: TaskNode }[] = [];
      for (const l of this.store.lists) {
        walkTasks(l.tasks, (t) => {
          if (hideDone && t.status !== " ") return;
          // 当天（含已完成）；今天及以前的未完成事项顺延显示在“今天”
          if (t.due === d) rows.push({ list: l, task: t });
          else if (isToday && t.due && t.due < d && t.status === " ") rows.push({ list: l, task: t });
        });
      }
      const sortedDay = this.sortRows(rows);
      rows.length = 0;
      rows.push(...sortedDay);
      for (const r of rows) {
        any = true;
        this.buildTask(body, r.list, r.task);
      }
      if (!any) body.createDiv("sx-empty").setText("暂无事项");
      this.buildAddBar(col, { date: d });
    }
  }

  /** 解析“清单名: 标题 …”后添加；未写清单名则加到指定（或第一个）清单 */
  private async smartAdd(raw: string, dateStr?: string, listName?: string, flags?: { important?: boolean; urgent?: boolean }) {
    let target = listName || this.store.lists[0]?.name || "全部";
    let text = raw;
    const mm = /^([^:：]{1,20})[:：]\s*(.+)$/.exec(raw);
    if (mm && this.store.list(mm[1])) {
      target = mm[1];
      text = mm[2];
    }
    const extra = [dateStr || "", flags?.important ? "重要" : "", flags?.urgent ? "紧急" : ""].filter(Boolean).join(" ");
    await this.store.addTask(target, extra ? `${text} ${extra}` : text);
  }

  /**
   * 统一的快速添加条：[清单选择] [标题输入]。
   * 日/周/四象限/月历等任何位置新增的事项，都能在添加前直接选清单；写“清单名: 标题”亦可覆盖。
   */
  private lastAddList: string | null = null;
  private buildAddBar(parent: HTMLElement, opts: { date?: string; flags?: { important?: boolean; urgent?: boolean }; placeholder?: string; onAdded?: () => void } = {}) {
    const bar = parent.createDiv("sx-addbar");
    const sel = bar.createEl("select", { cls: "sx-addbar-list" });
    for (const l of this.store.lists) sel.createEl("option", { value: l.name, text: l.name });
    const preferred = this.lastAddList && this.store.list(this.lastAddList) ? this.lastAddList : this.store.lists[0]?.name;
    if (preferred) sel.value = preferred;
    const input = bar.createEl("input", { type: "text", placeholder: opts.placeholder || "添加事项，回车保存" });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      this.lastAddList = sel.value;
      await this.smartAdd(v, opts.date, sel.value, opts.flags);
      input.value = "";
      opts.onAdded?.();
      input.focus();
    };
    input.addEventListener("keydown", (ev) => {
      const k = (ev as KeyboardEvent).key;
      if (k === "Enter") submit();
      if (k === "Escape") input.blur();
    });
    bar.addEventListener("mousedown", (ev) => {
      // 点击条子空白处也能聚焦输入
      if (ev.target === bar) input.focus();
    });
    return { input, sel };
  }

  // ---------- 四象限 ----------

  private renderQuadrant(board: HTMLElement) {
    const hideDone = this.hideDone();
    const quads: { title: string; idx: string; cls: string; test: (t: TaskNode) => boolean; imp: boolean; urg: boolean }[] = [
      { title: "重要且紧急", idx: "Ⅰ", cls: "q1", imp: true, urg: true, test: (t) => t.important && t.urgent },
      { title: "重要不紧急", idx: "Ⅱ", cls: "q2", imp: true, urg: false, test: (t) => t.important && !t.urgent },
      { title: "紧急不重要", idx: "Ⅲ", cls: "q3", imp: false, urg: true, test: (t) => !t.important && t.urgent },
      { title: "不重要不紧急", idx: "Ⅳ", cls: "q4", imp: false, urg: false, test: (t) => !t.important && !t.urgent },
    ];
    const grid = board.createDiv("sx-quad-grid");
    for (const q of quads) {
      const col = grid.createDiv("sx-quad-card " + q.cls);
      const head = col.createDiv("sx-quad-head");
      head.createSpan("sx-quad-idx").setText(q.idx);
      head.createSpan("sx-quad-title").setText(q.title);
      const rows: { list: ListInfo; task: TaskNode }[] = [];
      for (const l of this.store.lists)
        walkTasks(l.tasks, (t) => {
          if ((!hideDone || t.status === " ") && q.test(t) && this.matches(t)) rows.push({ list: l, task: t });
        });
      const sorted = this.sortRows(rows);
      sorted.sort((a, b) => (a.task.status === " " ? 0 : 1) - (b.task.status === " " ? 0 : 1));
      head.createSpan("sx-col-count").setText(String(rows.filter((r) => r.task.status === " ").length));
      const body = col.createDiv("sx-quad-body");
      if (!rows.length) body.createDiv("sx-empty").setText("暂无事项");
      for (const r of sorted) this.buildTask(body, r.list, r.task);
      this.buildAddBar(col, { flags: { important: q.imp, urgent: q.urg }, placeholder: "＋ 添加到此象限" });
    }
  }

  /** 月历格子里的“＋”：弹窗选择清单并输入标题 */
  private promptAddToDate(ds: string) {
    new AddTaskModal(this.app, this.store, ds, () => this.render()).open();
  }

  // ---------- 月历 ----------

  private renderMonth(board: HTMLElement) {
    const y = this.monthCursor.getFullYear();
    const m = this.monthCursor.getMonth();
    const offset = (new Date(y, m, 1).getDay() + 6) % 7; // 周一开头
    const days = new Date(y, m + 1, 0).getDate();
    const hideDone = this.hideDone();
    const byDay = new Map<string, { list: ListInfo; task: TaskNode }[]>();
    for (const l of this.store.lists)
      walkTasks(l.tasks, (t) => {
        if (!t.due || (hideDone && t.status !== " ")) return;
        if (!byDay.has(t.due)) byDay.set(t.due, []);
        byDay.get(t.due)!.push({ list: l, task: t });
      });
    const grid = board.createDiv("sx-month");
    for (const w of ["一", "二", "三", "四", "五", "六", "日"]) grid.createDiv("sx-month-wd").setText("周" + w);
    const todayStr = today();
    for (let i = 0; i < offset; i++) grid.createDiv("sx-month-cell is-blank");
    for (let d = 1; d <= days; d++) {
      const dateObj = new Date(y, m, d);
      const ds = fmtDate(dateObj);
      const cell = grid.createDiv("sx-month-cell" + (ds === todayStr ? " is-today" : ""));
      this.buildMonthCell(cell, dateObj, ds, byDay.get(ds) || []);
    }
    // 补齐末尾空格，保证固定 6 行满高（表头 7 格 + 日期 42 格）
    const trailing = 42 - offset - days;
    for (let i = 0; i < trailing; i++) grid.createDiv("sx-month-cell is-blank");
  }

  private buildMonthCell(cell: HTMLElement, dateObj: Date, ds: string, rows: { list: ListInfo; task: TaskNode }[]) {
    const todayStr = today();
      const top = cell.createDiv("sx-month-top");
      const num = top.createSpan("sx-month-date");
      num.setText(String(dateObj.getDate()));
      num.addEventListener("click", () => {
        // 点击日期 → 跳到该日的“我的一天”
        const diff = Math.round((parseDate(ds)!.getTime() - parseDate(todayStr)!.getTime()) / 86400000);
        this.planOffset = diff;
        this.section = "day";
        this.render();
      });
      const label = dayLabel(dateObj);
      if (label) top.createSpan("sx-month-lunar" + (isFestival(dateObj) || isTerm(dateObj) ? " is-special" : "")).setText(label);
      const list = cell.createDiv("sx-month-items");
      const max = 5;
      for (const r of rows.slice(0, max)) {
        const it = list.createDiv("sx-month-item" + barClass(r.task));
        it.setText((r.task.status === "x" ? "✓ " : r.task.status === "-" ? "✕ " : "") + r.task.title);
        it.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.selectedId = r.task.id;
          this.render();
        });
      }
      if (rows.length > max) {
        const more = cell.createDiv("sx-month-more");
        more.setText(`还有 ${rows.length - max} 条`);
        more.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const diff = Math.round((parseDate(ds)!.getTime() - parseDate(todayStr)!.getTime()) / 86400000);
          this.planOffset = diff;
          this.section = "day";
          this.render();
        });
      }
      const add = cell.createDiv("sx-month-add");
      add.setText("＋");
      add.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.promptAddToDate(ds);
      });
  }

  // ---------- 备忘录 ----------

  private memoFolder: string | null = null; // null = 全部
  private selectedMemo: string | null = null;

  private memoCategory(f: any): string {
    const folder = this.store.memoFolder;
    return f.parent?.path === folder ? "未分类" : f.parent!.name;
  }

  private async renderMemo(board: HTMLElement) {
    const folder = this.store.memoFolder;
    const files = this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(folder + "/"));
    const categories = [...new Set(files.map((f) => this.memoCategory(f)))].sort();
    const wrap = board.createDiv("sx-memo");
    const side = wrap.createDiv("sx-memo-side");
    const mk = (label: string, value: string | null, count: number) => {
      const it = side.createDiv("sx-rail-item" + (this.memoFolder === value ? " is-active" : ""));
      it.createSpan().setText(label);
      it.createSpan("sx-col-count").setText(String(count));
      it.addEventListener("click", () => {
        this.memoFolder = value;
        this.selectedMemo = null;
        this.render();
      });
    };
    mk("全部", null, files.length);
    for (const c of categories) mk(c, c, files.filter((x) => this.memoCategory(x) === c).length);
    const addCat = side.createDiv("sx-rail-item sx-rail-add");
    addCat.setText("＋ 新建分类");
    addCat.addEventListener("click", () =>
      this.promptText("新分类名称", "", async (name) => {
        if (!name) return;
        await this.app.vault.createFolder(normalizePath(`${folder}/${name}`)).catch(() => {});
        this.memoFolder = name;
        this.render();
      })
    );

    const listEl = wrap.createDiv("sx-memo-list");
    const shown = files.filter((f) => this.memoFolder === null || this.memoCategory(f) === this.memoFolder).sort((a, b) => b.stat.mtime - a.stat.mtime);
    if (!shown.length) listEl.createDiv("sx-empty").setText("暂无备忘录");
    for (const f of shown) {
      const it = listEl.createDiv("sx-memo-item" + (this.selectedMemo === f.path ? " is-selected" : ""));
      it.createDiv("sx-memo-title").setText(f.basename);
      it.createDiv("sx-memo-meta").setText(this.memoCategory(f) + " · " + humanDate(fmtDate(new Date(f.stat.mtime))));
      it.addEventListener("click", () => {
        this.selectedMemo = f.path;
        this.render();
      });
    }
    const addBtn = listEl.createDiv("sx-memo-add");
    addBtn.setText("＋ 新建备忘录");
    addBtn.addEventListener("click", () => this.createMemo());

    const detail = wrap.createDiv("sx-memo-detail");
    const file = shown.find((f) => f.path === this.selectedMemo) || shown[0];
    if (!file) {
      detail.createDiv("sx-empty").setText("选择或新建一条备忘录");
      return;
    }
    const title = detail.createEl("input", { cls: "sx-detail-title", type: "text", value: file.basename });
    title.addEventListener("change", async () => {
      const v = title.value.trim();
      if (!v || v === file.basename) {
        title.value = file.basename;
        return;
      }
      const target = normalizePath(`${file.parent!.path}/${v}.md`);
      if (this.app.vault.getAbstractFileByPath(target)) {
        new Notice("同名备忘录已存在");
        title.value = file.basename;
        return;
      }
      await this.app.fileManager.renameFile(file as any, target);
      this.selectedMemo = target;
      this.render();
    });
    const ta = detail.createEl("textarea", { cls: "sx-memo-content" });
    ta.value = await this.app.vault.read(file);
    let saveTimer: number | undefined;
    ta.addEventListener("input", () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(async () => {
        await this.app.vault.modify(file, ta.value);
        new Notice("已保存");
      }, 600);
    });
    const btns = detail.createDiv("sx-detail-btns");
    const others = categories.filter((c) => c !== this.memoCategory(file));
    if (others.length) {
      const sel = btns.createEl("select", { cls: "sx-btn" });
      sel.createEl("option", { text: "移动到分类…", value: "" });
      for (const o of others) sel.createEl("option", { value: o, text: o });
      sel.addEventListener("change", async () => {
        if (!sel.value) return;
        const dir = sel.value === "未分类" ? folder : `${folder}/${sel.value}`;
        await this.app.vault.createFolder(normalizePath(dir)).catch(() => {});
        const target = normalizePath(`${dir}/${file.name}`);
        await this.app.fileManager.renameFile(file as any, target);
        this.selectedMemo = target;
        this.render();
      });
    }
    btns.createEl("button", { cls: "sx-btn sx-btn-danger", text: "删除" }).addEventListener("click", async () => {
      if (!window.confirm(`删除备忘录「${file.basename}」？`)) return;
      await this.app.vault.delete(file as any);
      this.selectedMemo = null;
      this.render();
    });
    btns.createEl("button", { cls: "sx-btn", text: "在笔记中打开" }).addEventListener("click", () => this.openFile(file.path));
  }

  private async createMemo() {
    const folder = this.store.memoFolder;
    const dir = this.memoFolder === null || this.memoFolder === "未分类" ? folder : `${folder}/${this.memoFolder}`;
    this.promptText("备忘录标题", "", async (name) => {
      if (!name) return;
      const safe = name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
      await this.app.vault.createFolder(normalizePath(dir)).catch(() => {});
      const f = await this.app.vault.create(normalizePath(`${dir}/${safe}.md`), "");
      this.selectedMemo = f.path;
      this.render();
    });
  }

  private promptText(placeholder: string, initial: string, done: (v: string) => void) {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = placeholder;
    input.value = initial;
    const modal = document.createElement("div");
    modal.addClass("sx-prompt");
    modal.appendChild(input);
    document.body.appendChild(modal);
    input.focus();
    input.select();
    let finished = false;
    const finish = (v: string) => {
      if (finished) return;
      finished = true;
      modal.remove();
      done(v);
    };
    input.addEventListener("keydown", (ev) => {
      if ((ev as KeyboardEvent).key === "Enter") finish(input.value.trim());
      if ((ev as KeyboardEvent).key === "Escape") finish("");
    });
    input.addEventListener("blur", () => setTimeout(() => finish(input.value.trim()), 150));
  }

  // ---------- 详情面板 ----------

  private buildDetail(el: HTMLElement, list: ListInfo, t: TaskNode) {
    const close = el.createEl("button", { cls: "sx-detail-close", text: "×" });
    close.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });

    const title = el.createEl("input", { cls: "sx-detail-title", type: "text", value: t.title });
    title.addEventListener("change", () => this.store.update(t.id, { title: title.value }));

    const row = el.createDiv("sx-detail-row");
    const due = row.createEl("input", { type: "date", value: t.due || "" });
    due.addEventListener("change", () => this.store.update(t.id, { due: due.value || null }));
    const time = row.createEl("input", { type: "time", value: t.time || "" });
    time.addEventListener("change", () => this.store.update(t.id, { time: time.value || null }));
    if (t.status === " ") {
      const base = parseDate(today())!;
      const quickRow = el.createDiv("sx-detail-row sx-detail-quick");
      const q = (label: string, off: number, month = false) =>
        quickRow.createEl("button", { cls: "sx-btn", text: label, title: "改期" }).addEventListener("click", () =>
          this.store.postpone(t.id, month ? fmtDate(new Date(base.getFullYear(), base.getMonth() + 1, base.getDate())) : fmtDate(addDays(base, off)))
        );
      q("今天", 0);
      q("明天", 1);
      q("周末", (6 - base.getDay() + 7) % 7 || 6);
      q("下周", 7);
      q("下月", 0, true);
    }

    const repeatRow = el.createDiv("sx-detail-row");
    const rep = repeatRow.createEl("select");
    const options = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of options) rep.createEl("option", { value: o, text: o ? humanRepeat(o) : "不重复" });
    if (t.repeat && !options.includes(t.repeat)) rep.createEl("option", { value: t.repeat, text: t.repeat });
    rep.value = t.repeat || "";
    rep.addEventListener("change", () => this.store.update(t.id, { repeat: rep.value || null }));

    // 所属清单：任意位置添加的事项都可在这里改归属
    const listRow = el.createDiv("sx-detail-row");
    listRow.createSpan("sx-detail-label-inline").setText("清单");
    const ls = listRow.createEl("select");
    for (const l of this.store.lists) {
      ls.createEl("option", { value: l.name, text: l.name });
    }
    ls.value = list.name;
    ls.addEventListener("change", async () => {
      if (ls.value === list.name) return;
      await this.store.moveTask(t.id, ls.value);
      this.selectedId = null;
      this.render();
    });

    const flags = el.createDiv("sx-detail-row");
    const mk = (label: string, key: "important" | "urgent") => {
      const lab = flags.createEl("label", { cls: "sx-flag" + (t[key] ? " is-on" : "") });
      const cb = lab.createEl("input", { type: "checkbox" });
      cb.checked = t[key];
      lab.createSpan().setText(label);
      cb.addEventListener("change", () => this.store.update(t.id, { [key]: cb.checked }));
    };
    mk("重要", "important");
    mk("紧急", "urgent");

    const note = el.createEl("textarea", { cls: "sx-detail-note", placeholder: "备注" });
    note.value = t.note.join("\n");
    note.addEventListener("change", () => this.store.update(t.id, { note: note.value.split(/\r?\n/).filter((x) => x.trim()) }));

    el.createDiv("sx-detail-label").setText("子任务");
    for (const c of t.children) {
      const r = el.createDiv("sx-subtask");
      const cb = r.createEl("input", { type: "checkbox" });
      cb.checked = c.status !== " ";
      cb.addEventListener("change", () => this.store.toggle(c.id));
      const ti = r.createEl("input", { type: "text", value: c.title });
      ti.addEventListener("change", () => this.store.update(c.id, { title: ti.value }));
      const del = r.createEl("button", { text: "×" });
      del.addEventListener("click", () => this.store.remove(c.id));
    }
    const addSub = el.createEl("input", { cls: "sx-quickadd", type: "text", placeholder: "＋ 添加子任务" });
    addSub.addEventListener("keydown", async (ev) => {
      if ((ev as KeyboardEvent).key === "Enter" && addSub.value.trim()) {
        await this.store.addTask(list.name, addSub.value.trim(), t.id);
        addSub.value = "";
      }
    });

    const btns = el.createDiv("sx-detail-btns");
    btns.createEl("button", { cls: "sx-btn-primary", text: t.status === " " ? "完成" : "重新打开" }).addEventListener("click", () => this.store.toggle(t.id));
    if (t.status === " ") btns.createEl("button", { cls: "sx-btn", text: "失败" }).addEventListener("click", () => this.store.toggle(t.id, true));
    btns.createEl("button", { cls: "sx-btn sx-btn-danger", text: "删除" }).addEventListener("click", async () => {
      await this.store.remove(t.id);
      this.selectedId = null;
      this.render();
    });
    btns.createEl("button", { cls: "sx-btn", text: "打开文件" }).addEventListener("click", () => this.openFile(list.path));
  }

  // ---------- 辅助 ----------

  /** 清单主颜色选择器（与时光序一致：圆圈颜色代表清单） */
  private showColorPicker(ev: MouseEvent, listName: string) {
    const names: Record<string, string> = { green: "绿", blue: "蓝", purple: "紫", orange: "橙", teal: "青", pink: "粉", amber: "黄", rose: "玫红", indigo: "棕", cyan: "灰" };
    document.querySelectorAll(".sx-colorpop").forEach((e) => e.remove());
    const pop = document.body.createDiv("sx-colorpop");
    pop.createDiv("sx-colorpop-title").setText(`「${listName}」的清单颜色`);
    const cur = this.store.colorOf(listName);
    for (const c of PALETTE) {
      const taken = this.store.lists.filter((l) => l.name !== listName && this.store.colorOf(l.name) === c).map((l) => l.name);
      const b = pop.createEl("button", { cls: "sx-color-dot c-" + c + (c === cur ? " is-on" : ""), title: (names[c] || c) + (taken.length ? `（已被「${taken.join("、")}」使用）` : "") });
      b.addEventListener("click", async () => {
        pop.remove();
        await this.store.setListColor(listName, c);
        this.render();
      });
    }
    // 关闭时机：延迟注册，避免“点菜单项”的同一个点击事件冒泡到 body 时把刚弹出的选色器立刻关掉
    setTimeout(() => {
      const close = (e: MouseEvent) => {
        if (!pop.isConnected) return document.body.removeEventListener("mousedown", close);
        if (!pop.contains(e.target as Node)) {
          pop.remove();
          document.body.removeEventListener("mousedown", close);
        }
      };
      document.body.addEventListener("mousedown", close);
    }, 0);
    const r = { x: ev.clientX, y: ev.clientY };
    pop.style.left = `${Math.min(r.x, window.innerWidth - 240)}px`;
    pop.style.top = `${Math.min(r.y, window.innerHeight - 60)}px`;
  }

  private openFile(path: string) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f) this.app.workspace.getLeaf(false).openFile(f as any);
  }

  private promptNewList() {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "清单名称";
    const modal = document.createElement("div");
    modal.addClass("sx-prompt");
    modal.appendChild(input);
    document.body.appendChild(modal);
    input.focus();
    const done = async () => {
      const name = input.value.trim();
      modal.remove();
      if (name) {
        if (this.store.list(name)) {
          new Notice(`已存在清单「${name}」`);
          return;
        }
        await this.store.addList(name);
      }
    };
    input.addEventListener("keydown", (ev) => {
      if ((ev as KeyboardEvent).key === "Enter") done();
      if ((ev as KeyboardEvent).key === "Escape") modal.remove();
    });
    input.addEventListener("blur", () => setTimeout(() => modal.isConnected && modal.remove(), 200));
  }

  private promptRenameList(oldName: string) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = oldName;
    const modal = document.createElement("div");
    modal.addClass("sx-prompt");
    modal.appendChild(input);
    document.body.appendChild(modal);
    input.focus();
    input.select();
    input.addEventListener("keydown", async (ev) => {
      if ((ev as KeyboardEvent).key === "Enter") {
        const name = input.value.trim();
        modal.remove();
        if (name && name !== oldName) {
          const target = this.store.list(name);
          if (target) {
            new Notice(`已存在清单「${name}」`);
            return;
          }
          await this.store.renameList(oldName, name);
        }
      }
      if ((ev as KeyboardEvent).key === "Escape") modal.remove();
    });
    input.addEventListener("blur", () => setTimeout(() => modal.isConnected && modal.remove(), 200));
  }
}

/** 月历条带配色：已完成绿、失败灰、紧急红、重要橙、普通按清单色 */
function barClass(t: TaskNode): string {
  if (t.status === "x") return " is-done";
  if (t.status === "-") return " is-fail";
  if (t.urgent) return " is-urgent";
  if (t.important) return " is-important";
  return "";
}

/** 月历添加事项弹窗：选清单 + 填标题（任何位置新增都能先定清单归属） */
class AddTaskModal extends Modal {
  constructor(app: any, private store: TaskStore, private dateStr: string, private onDone: () => void) {
    super(app);
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-addmodal");
    this.titleEl.setText(`${this.dateStr} 添加事项`);
    const row = this.contentEl.createDiv("sx-detail-row");
    row.createSpan("sx-detail-label-inline").setText("清单");
    const sel = row.createEl("select");
    for (const l of this.store.lists) sel.createEl("option", { value: l.name, text: l.name });
    const input = this.contentEl.createEl("input", { cls: "sx-addmodal-input", type: "text", placeholder: "事项标题（支持：明天 / 周五 / 每月 / 重要）" });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      await this.store.addTask(sel.value, `${v} ${this.dateStr}`);
      new Notice(`已添加到「${sel.value}」`);
      this.close();
      this.onDone();
    };
    input.addEventListener("keydown", (ev) => {
      if ((ev as KeyboardEvent).key === "Enter") submit();
    });
    const btns = this.contentEl.createDiv("sx-detail-btns");
    btns.createEl("button", { cls: "sx-btn", text: "取消" }).addEventListener("click", () => this.close());
    btns.createEl("button", { cls: "sx-btn-primary", text: "添加" }).addEventListener("click", submit);
    setTimeout(() => input.focus(), 50);
  }
  onClose() {
    this.contentEl.empty();
  }
}
