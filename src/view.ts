// 主视图 v3.0：极简专注架构 · 侧边栏可拖拽清单 + 列表/看板双模式 + 绿色热力月历滚动流 + 单列一周 + 多日层叠一天 + 小时时间轴日程 + 悬浮详情抽屉
import { ItemView, Menu, MenuItem, Notice, TFile, TFolder, WorkspaceLeaf, normalizePath, setIcon } from "obsidian";
import { WEEKDAYS, addDays, diffDays, fmtDate, fmtDuration, fmtMinutesHuman, fmtTargetMinutes, humanDate, humanRepeat, overdueDays, pad, parseDate, parseDateOrToday, today } from "./dates";
import { AddTaskModal, ConfirmModal, ListAppearanceModal, TextPromptModal, autoSizeTextarea, isImeEvent, renderSmartPreview } from "./modals";
import { buildDailyMarkdownReport, buildMonthlyMarkdownReport, renderStatsView, renderTimerStatsView } from "./stats";
import { BoardLayout, ListInfo, SortMode, TaskNode, TaskStore, effectiveDue, effectivePostponed, smartSort, taskCoversDate } from "./store";

export const VIEW_TYPE_SHIXU = "shixu-view";

type QuadDateFilter = "all" | "today" | "week" | "month" | "overdue" | "dated" | "undated" | "custom";
interface SubmenuCapableItem { setSubmenu?: () => Menu; }

export type Section = "list" | "single-list" | "quadrant" | "schedule" | "undated" | "repeat" | "memo" | "day" | "week" | "month" | "stats" | "timer";
type QuickFilter = "all" | "important" | "urgent" | "today" | "overdue" | "repeat";

const SECTIONS: { key: Section; label: string; group: string; icon: string }[] = [
  { key: "list", label: "全部", group: "事项", icon: "inbox" },
  { key: "quadrant", label: "四象限", group: "事项", icon: "layout-grid" },
  { key: "schedule", label: "日程", group: "事项", icon: "clock" },
  { key: "undated", label: "待排期", group: "事项", icon: "archive" },
  { key: "repeat", label: "重复", group: "事项", icon: "repeat" },
  { key: "memo", label: "备忘录", group: "记录", icon: "sticky-note" },
  { key: "day", label: "我的一天", group: "规划", icon: "sun" },
  { key: "week", label: "我的一周", group: "规划", icon: "calendar-days" },
  { key: "month", label: "我的一月", group: "规划", icon: "calendar" },
  { key: "stats", label: "统计复盘", group: "洞察", icon: "bar-chart-3" },
  { key: "timer", label: "计时统计", group: "洞察", icon: "timer" },
];

const QUICK_FILTERS: { key: QuickFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "today", label: "今天" },
  { key: "overdue", label: "已顺延" },
  { key: "important", label: "重要" },
  { key: "urgent", label: "紧急" },
  { key: "repeat", label: "重复" },
];

function renderLinkedText(container: HTMLElement, text: string, onOpenLink: (link: string) => void) {
  container.empty();
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > lastIdx) container.appendText(text.slice(lastIdx, m.index));
    const target = m[1].trim();
    const display = (m[2] || m[1]).trim();
    const a = container.createSpan("sx-wikilink");
    a.setText(display);
    a.title = target;
    a.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onOpenLink(target);
    });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < text.length) container.appendText(text.slice(lastIdx));
}

function renderMarkdownPreview(container: HTMLElement, md: string) {
  container.empty();
  const lines = md.split(/\r?\n/);
  let inCode = false;
  let codeLines: string[] = [];

  const appendInline = (el: HTMLElement, text: string) => {
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m.index > last) el.appendText(text.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith("`")) el.createEl("code", { text: tok.slice(1, -1) });
      else if (tok.startsWith("**")) el.createEl("strong", { text: tok.slice(2, -2) });
      else el.createEl("em", { text: tok.slice(1, -1) });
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
        container.createEl("pre").createEl("code", { text: codeLines.join("\n") });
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
      const h = container.createEl(`h${hm[1].length}` as keyof HTMLElementTagNameMap);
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

export class ShixuView extends ItemView {
  private store: TaskStore;
  private section: Section = "day";
  private activeListName: string | null = null;
  private query = "";
  private quickFilter: QuickFilter = "all";
  private activeTag: string | null = null;
  private selectedId: string | null = null;
  private focusList: string | null = null;
  private focusSubtaskInput = false;
  private expanded = new Set<string>();
  private expandedDoneSubs = new Set<string>();
  private collapsedGroups = new Set<string>();
  private expandedDoneCols = new Set<string>();
  private donePageLimits = new Map<string, number>();
  private statsTrendDays: 14 | 30 = 14;
  private lastRenderedDay: string = today();
  private dayTickTimer: number | null = null;
  private timerTickId: number | null = null;
  private timerRangeDays: 7 | 14 | 30 = 7;
  private pendingDetailFlush: (() => Promise<void>) | null = null;
  private mobileNavOpen = false;
  private mobileSearchOpen = false;
  private expandedQuad: string | null = null;
  private quadListFilter: string = ""; // "" = 全部清单
  private quadDateFilter: QuadDateFilter = "all";
  private quadCustomDate: string = "";
  private monthCursor = new Date();
  private monthSelectedDate: string = today();
  private monthOnlyDone = false;
  private needScrollMonthToSelected = false;
  private needScrollWeekToToday = false;
  private needScrollScheduleToNow = false;
  private planOffset = 0;
  private scheduleOffset = 0;
  private lastAddList: string | null = null;
  private saveSettings: () => Promise<void>;

  // 批量管理状态
  private batchMode = false;
  private batchIds = new Set<string>();

  // 备忘录状态
  private memoFolder: string | null = null;
  private selectedMemo: string | null = null;
  private memoQuery = "";
  private memoPreview = false;
  private memoRenderToken = 0;
  private pendingMemoFlush: (() => Promise<void>) | null = null;

  private keyHandler = (ev: KeyboardEvent) => this.onGlobalKey(ev);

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

  setSection(sec: Section) {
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
    const defSec = this.store.getSettings().defaultSection as Section | undefined;
    if (defSec && SECTIONS.some((x) => x.key === defSec)) {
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
        this.render();
      } else if (this.section === "schedule" && this.scheduleOffset === 0) {
        const nowLine = this.contentEl.querySelector<HTMLElement>(".sx-tl-nowline");
        if (nowLine) {
          nowLine.style.top = `${Math.round((new Date().getMinutes() / 60) * 100)}%`;
        }
      }
    }, 60000);
    // 每秒仅刷新正在运行的计时器文字节点，绝不整页重绘
    this.timerTickId = window.setInterval(() => {
      this.refreshLiveTimerNodes();
    }, 1000);
  }

  private refreshLiveTimerNodes() {
    const act = this.store.getActiveTimer();
    if (!act) return;
    const now = today();
    const taskSec = this.store.getTaskLoggedSeconds(now, act.listName, act.title);
    const totalSec = this.store.getTotalLoggedSeconds(now);
    const tgtStr = act.targetMinutes ? ` / ${fmtTargetMinutes(act.targetMinutes)}` : "";
    const bannerEl = this.contentEl.querySelector<HTMLElement>('[data-timer-live="banner"]');
    if (bannerEl) bannerEl.setText(`${fmtDuration(taskSec)}${tgtStr}`);
    const rowEl = this.contentEl.querySelector<HTMLElement>('[data-timer-live="row"]');
    if (rowEl) rowEl.setText(`⏸ ${fmtDuration(taskSec)}${act.targetMinutes ? "/" + fmtTargetMinutes(act.targetMinutes) : ""}`);
    const detailEl = this.contentEl.querySelector<HTMLElement>('[data-timer-live="detail"]');
    if (detailEl) detailEl.setText(fmtDuration(taskSec));
    const todayTotalEl = this.contentEl.querySelector<HTMLElement>('[data-timer-live="today-total"]');
    if (todayTotalEl) todayTotalEl.setText(fmtMinutesHuman(totalSec));
    const activeTaskEl = this.contentEl.querySelector<HTMLElement>('[data-timer-live="active-task-today"]');
    if (activeTaskEl) activeTaskEl.setText(`今日 ${fmtDuration(taskSec)}${tgtStr}`);
  }

  async onClose() {
    this.contentEl.removeEventListener("keydown", this.keyHandler);
    if (this.dayTickTimer !== null) {
      window.clearInterval(this.dayTickTimer);
      this.dayTickTimer = null;
    }
    if (this.timerTickId !== null) {
      window.clearInterval(this.timerTickId);
      this.timerTickId = null;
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

  private async flushPendingEdits() {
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

  private onGlobalKey(ev: KeyboardEvent) {
    const target = ev.target as HTMLElement | null;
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
      const search = this.contentEl.querySelector<HTMLInputElement>(".sx-search");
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
      const taskEls = [...this.contentEl.querySelectorAll<HTMLElement>(".sx-task[data-id]")];
      if (!taskEls.length) return;
      ev.preventDefault();
      const idx = this.selectedId ? taskEls.findIndex((el) => el.dataset.id === this.selectedId) : -1;
      const nextIdx = ev.key === "ArrowDown" ? (idx + 1) % taskEls.length : (idx <= 0 ? taskEls.length - 1 : idx - 1);
      this.selectedId = taskEls[nextIdx].dataset.id || null;
      this.render();
      const activeEl = this.contentEl.querySelector(`.sx-task[data-id="${this.selectedId}"]`);
      activeEl?.scrollIntoView({ block: "nearest" });
      return;
    }

    if (ev.key === " " && this.selectedId) {
      ev.preventDefault();
      void this.store.toggle(this.selectedId);
    }
  }

  private isCoarsePointer(): boolean {
    return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  }

  /** 为移动端抽屉绑定轻滑关闭手势（严格判断水平位移大于垂直位移，绝不干扰正常上下滚动） */
  private bindDrawerSwipeClose(el: HTMLElement, dir: "left" | "right", onClose: () => void) {
    let sx = 0;
    let sy = 0;
    let tracking = false;
    el.addEventListener("touchstart", (ev) => {
      if (ev.touches.length !== 1) return;
      sx = ev.touches[0].clientX;
      sy = ev.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    el.addEventListener("touchend", (ev) => {
      if (!tracking || !ev.changedTouches.length) return;
      tracking = false;
      const dx = ev.changedTouches[0].clientX - sx;
      const dy = ev.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if ((dir === "left" && dx < -65) || (dir === "right" && dx > 65)) {
          onClose();
        }
      }
    }, { passive: true });
  }

  private async doUndo() {
    const label = await this.store.undo();
    if (label) new Notice(`已撤销：${label}`);
  }

  private openContextAddModal(overrides?: {
    dateStr?: string;
    timeStr?: string;
    repeat?: string;
    important?: boolean;
    urgent?: boolean;
    defaultList?: string | null;
  }) {
    let defaultDate = overrides?.dateStr;
    if (defaultDate === undefined) {
      if (this.section === "day" || this.section === "schedule") defaultDate = today();
      else if (this.section === "month") defaultDate = this.monthSelectedDate;
      else if (this.section === "quadrant") {
        if (this.quadDateFilter === "today") defaultDate = today();
        else if (this.quadDateFilter === "custom" && this.quadCustomDate) defaultDate = this.quadCustomDate;
      }
    }
    const defaultList =
      overrides?.defaultList ??
      (this.section === "single-list" ? this.activeListName : null) ??
      (this.section === "quadrant" && this.quadListFilter ? this.quadListFilter : null) ??
      this.lastAddList;

    new AddTaskModal(this.app, this.store, {
      dateStr: defaultDate,
      timeStr: overrides?.timeStr,
      repeat: overrides?.repeat,
      important: overrides?.important,
      urgent: overrides?.urgent,
      defaultList,
      defaultTag: this.activeTag,
      onDone: (l) => (this.lastAddList = l),
    }).open();
  }

  // ---------- 滚动位置保存与恢复 ----------

  private captureScroll(): { boardLeft: number; boardTop: number; cols: Map<string, number>; detailTop: number; memoListTop: number } {
    const board = this.contentEl.querySelector<HTMLElement>(".sx-board");
    const cols = new Map<string, number>();
    this.contentEl.querySelectorAll<HTMLElement>("[data-scroll-key]").forEach((el) => {
      const k = el.dataset.scrollKey;
      if (k) cols.set(k, el.scrollTop);
    });
    const detail = this.contentEl.querySelector<HTMLElement>(".sx-detail");
    const memoList = this.contentEl.querySelector<HTMLElement>(".sx-memo-list");
    return {
      boardLeft: board?.scrollLeft || 0,
      boardTop: board?.scrollTop || 0,
      cols,
      detailTop: detail?.scrollTop || 0,
      memoListTop: memoList?.scrollTop || 0,
    };
  }

  private restoreScroll(snap: ReturnType<ShixuView["captureScroll"]>) {
    const board = this.contentEl.querySelector<HTMLElement>(".sx-board");
    if (board) {
      board.scrollLeft = snap.boardLeft;
      board.scrollTop = snap.boardTop;
    }
    this.contentEl.querySelectorAll<HTMLElement>("[data-scroll-key]").forEach((el) => {
      const k = el.dataset.scrollKey;
      if (k && snap.cols.has(k)) el.scrollTop = snap.cols.get(k)!;
    });
    const detail = this.contentEl.querySelector<HTMLElement>(".sx-detail");
    if (detail) detail.scrollTop = snap.detailTop;
    const memoList = this.contentEl.querySelector<HTMLElement>(".sx-memo-list");
    if (memoList) memoList.scrollTop = snap.memoListTop;
  }

  // ---------- 主渲染 ----------

  private render() {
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

    const activeTimer = this.store.getActiveTimer();
    if (activeTimer) {
      const banner = main.createDiv("sx-active-timer-banner");
      banner.createSpan("sx-timer-pulse-dot");
      const info = banner.createDiv("sx-active-timer-info");
      const titleSpan = info.createSpan("sx-active-timer-title");
      titleSpan.setText(activeTimer.title);
      titleSpan.title = "点击查看任务详情";
      titleSpan.addEventListener("click", () => {
        const hit = this.store.find(activeTimer.taskId);
        if (hit) {
          this.selectedId = hit.task.id;
          this.render();
        }
      });
      const elapsedSec = this.store.getTaskLoggedSeconds(today(), activeTimer.listName, activeTimer.title);
      const tgtStr = activeTimer.targetMinutes ? ` / ${fmtTargetMinutes(activeTimer.targetMinutes)}` : "";
      const timeSpan = info.createSpan("sx-active-timer-clock");
      timeSpan.dataset.timerLive = "banner";
      timeSpan.setText(`${fmtDuration(elapsedSec)}${tgtStr}`);

      const pauseBtn = banner.createEl("button", { cls: "sx-active-timer-pause", text: "⏸ 暂停" });
      pauseBtn.addEventListener("click", () => {
        void this.store.pauseTimer(true);
      });
    }

    // 同步守护横幅：坚果云冲突副本文件隔离提示 & 同 ID 重复任务一键合并提示（加载时 0 写入）
    if (this.store.conflictFiles.length > 0) {
      const cfBar = main.createDiv("sx-sync-banner is-conflict");
      const cfTxt = cfBar.createDiv("sx-sync-banner-text");
      const names = this.store.conflictFiles.map((c) => `「${c.name}」`).join("、");
      cfTxt.setText(`检测到 ${this.store.conflictFiles.length} 个同步冲突副本（${names}），已自动忽略以避免任务翻倍`);
      const cfActs = cfBar.createDiv("sx-sync-banner-acts");
      const firstCf = this.store.conflictFiles[0];
      cfActs.createEl("button", { cls: "sx-sync-banner-btn", text: "打开查看" }).addEventListener("click", () => {
        this.openFile(firstCf.path);
      });
    }
    if (this.store.duplicateGroups.length > 0) {
      const dupTotal = this.store.duplicateGroups.reduce((sum, g) => sum + (g.count - 1), 0);
      const hasDivergent = this.store.duplicateGroups.some((g) => !g.identical);
      const dupBar = main.createDiv("sx-sync-banner is-dup");
      const dupTxt = dupBar.createDiv("sx-sync-banner-text");
      dupTxt.setText(
        hasDivergent
          ? `检测到 ${this.store.duplicateGroups.length} 组同步分裂重复任务（多出 ${dupTotal} 条副本），合并将保留较新状态与完整备注/子任务`
          : `检测到 ${this.store.duplicateGroups.length} 组完全一致的同步重复任务（已自动折叠展示，磁盘多出 ${dupTotal} 条副本）`
      );
      const dupActs = dupBar.createDiv("sx-sync-banner-acts");
      dupActs.createEl("button", { cls: "sx-sync-banner-btn is-primary", text: "一键合并" }).addEventListener("click", () => {
        void (async () => {
          const n = await this.store.mergeDuplicates();
          if (n > 0) new Notice(`已智能合并并清理 ${n} 条重复任务（支持撤销）`);
        })();
      });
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

    if (this.batchMode && this.section !== "memo" && this.section !== "stats" && this.section !== "timer") {
      this.buildBatchBar(main.createDiv("sx-batchbar"));
    }

    this.restoreScroll(scrollSnap);

    // 月历选中日仅在明细流容器内部滚动定位，绝不把上方热力月历顶出屏幕！
    if (this.section === "month" && this.needScrollMonthToSelected) {
      this.needScrollMonthToSelected = false;
      const stream = board.querySelector<HTMLElement>(".sx-month-stream");
      const targetDay = stream?.querySelector<HTMLElement>(`.sx-month-day-card[data-date="${this.monthSelectedDate}"]`);
      if (stream && targetDay) {
        const top = targetDay.offsetTop - Math.max(0, (stream.clientHeight - targetDay.offsetHeight) / 2);
        stream.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }
    }
    if (this.section === "week" && this.needScrollWeekToToday) {
      this.needScrollWeekToToday = false;
      const todayCard = board.querySelector(".sx-day-card.is-today");
      if (todayCard) todayCard.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    if (this.section === "schedule" && this.needScrollScheduleToNow) {
      this.needScrollScheduleToNow = false;
      const nowRow = board.querySelector(".sx-tl-row.is-now-hour");
      if (nowRow) nowRow.scrollIntoView({ block: "center", behavior: "smooth" });
    }

    if (this.focusList) {
      const targetName = this.focusList;
      this.focusList = null;
      const col = board.querySelector(`[data-list="${CSS.escape(targetName)}"]`);
      const input = col?.querySelector<HTMLInputElement>(".sx-quickadd input, .sx-addbar input");
      if (input) input.focus();
    }

    if (this.focusSubtaskInput) {
      this.focusSubtaskInput = false;
      const subInput = body.querySelector<HTMLInputElement>(".sx-detail .sx-sub-add");
      if (subInput) subInput.focus();
    }
  }

  private renderCurrentBoard(board: HTMLElement) {
    board.empty();
    board.className = "sx-board";
    switch (this.section) {
      case "list":
        if (this.boardLayout() === "kanban") this.renderKanbanBoard(board);
        else this.renderFocusedAllList(board);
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
          onChangeTrendDays: (d) => {
            this.statsTrendDays = d;
            this.render();
          },
        });
        break;
    }
  }

  // ---------- 左侧导航栏（含可拖拽排序的「我的清单」） ----------

  private buildRail(el: HTMLElement) {
    const logo = el.createDiv("sx-logo");
    setIcon(logo.createSpan("sx-logo-icon"), "calendar-check");
    logo.createSpan("sx-logo-text").setText("时序");
    const addQuick = logo.createEl("button", { cls: "sx-logo-add", title: "新建事项" });
    setIcon(addQuick, "plus");
    addQuick.addEventListener("click", () => {
      new AddTaskModal(this.app, this.store, {
        defaultList: this.activeListName || this.lastAddList,
        onDone: (l) => (this.lastAddList = l),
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
      setIcon(left.createSpan("sx-rail-icon"), s.icon);
      left.createSpan("sx-rail-label").setText(s.label);
      const cnt = this.railCount(s.key);
      if (cnt !== null && cnt > 0) item.createSpan("sx-rail-badge").setText(String(cnt));
      item.addEventListener("click", () => {
      void (async () => {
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
      
      })();
    });
    }

    // 我的清单（侧边栏直接展示，支持上下拖拽自由调整顺序！）
    const listGroupHead = el.createDiv("sx-rail-group sx-rail-group-row");
    listGroupHead.createSpan().setText("我的清单");
    const addListIcon = listGroupHead.createEl("button", { cls: "sx-rail-plus", title: "新建清单" });
    setIcon(addListIcon, "plus");
    addListIcon.addEventListener("click", () => this.promptNewList());

    for (const l of this.store.lists) {
      const isAct = this.section === "single-list" && this.activeListName === l.name;
      const item = el.createDiv("sx-rail-item sx-rail-list-item" + (isAct ? " is-active" : ""));
      item.draggable = true;

      // 侧边栏拖拽重排清单顺序
      item.addEventListener("dragstart", (ev) => {
        ev.dataTransfer?.setData("text/shixu-col", l.name);
        if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
        item.classList.add("is-dragging");
      });
      item.addEventListener("dragend", () => {
        item.classList.remove("is-dragging");
        el.querySelectorAll(".is-drop-before, .is-drag-over").forEach((x) => x.classList.remove("is-drop-before", "is-drag-over"));
      });
      item.addEventListener("dragover", (ev) => {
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
      item.addEventListener("drop", (ev) => {
      void (async () => {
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
          new Notice(`已移动到「${l.name}」`);
        }
      
      })();
    });

      const left = item.createDiv("sx-rail-left");
      const ic = left.createSpan("sx-list-ic sx-list-ic-xs c-" + this.store.colorOf(l.name));
      setIcon(ic, this.store.iconOf(l.name));
      ic.title = "图标与主题色";
      ic.addEventListener("click", (ev) => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });
      left.createSpan("sx-rail-label").setText(l.name);
      const openCnt = l.tasks.filter((t) => t.status === " ").length;
      if (openCnt > 0) item.createSpan("sx-rail-badge").setText(String(openCnt));

      item.addEventListener("click", () => {
      void (async () => {
        if (this.pendingMemoFlush) {
          await this.pendingMemoFlush();
          this.pendingMemoFlush = null;
        }
        this.mobileNavOpen = false;
        this.activeListName = l.name;
        this.section = "single-list";
        this.render();
      
      })();
    });
      item.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.openListMenu(ev, l);
      });
    }

    // 标签总览入口（常驻显示，PC 左侧栏 & 手机 ☰ 抽屉均可一键按 #标签 筛选全部事项）
    const allTags = this.store.allTags();
    const tagHead = el.createDiv("sx-rail-group sx-rail-group-row");
    tagHead.createSpan().setText("标签");
    if (this.activeTag) {
      const clr = tagHead.createEl("button", { cls: "sx-rail-tag-clear", text: "清除" });
      clr.addEventListener("click", () => {
        this.activeTag = null;
        this.mobileNavOpen = false;
        this.render();
      });
    }
    const tagWrap = el.createDiv("sx-rail-tags");
    if (!allTags.length) {
      tagWrap.createDiv("sx-rail-empty-tag").setText("暂无标签（在事项中输入 #标签）");
    } else {
      for (const item of allTags) {
        const isOn = this.activeTag === item.tag;
        const row = tagWrap.createDiv("sx-rail-item sx-rail-tag-item" + (isOn ? " is-active" : ""));
        const left = row.createDiv("sx-rail-left");
        left.createSpan("sx-rail-hash").setText("#");
        left.createSpan("sx-rail-label").setText(item.tag);
        if (item.count > 0) row.createSpan("sx-rail-badge").setText(String(item.count));
        row.addEventListener("click", () => {
      void (async () => {
          if (this.pendingMemoFlush) {
            await this.pendingMemoFlush();
            this.pendingMemoFlush = null;
          }
          this.activeTag = this.activeTag === item.tag ? null : item.tag;
          if (this.activeTag && (this.section === "memo" || this.section === "stats" || this.section === "timer")) {
            this.section = "list";
          }
          this.mobileNavOpen = false;
          this.render();
        
      })();
    });
      }
    }
  }

  private openListMenu(ev: MouseEvent, l: ListInfo) {
    const menu = new Menu();
    menu.addItem((m) => m.setTitle("图标与主题色").setIcon("palette").onClick(() => new ListAppearanceModal(this.app, this.store, l.name).open()));
    menu.addItem((m) => m.setTitle("重命名清单").setIcon("pencil").onClick(() => this.promptRenameList(l.name)));
    menu.addItem((m) => m.setTitle("上移 / 左移").setIcon("arrow-up").onClick(() => this.store.moveList(l.name, -1)));
    menu.addItem((m) => m.setTitle("下移 / 右移").setIcon("arrow-down").onClick(() => this.store.moveList(l.name, 1)));
    menu.addItem((m) => m.setTitle("打开文件").setIcon("file-text").onClick(() => this.openFile(l.path)));
    menu.addSeparator();
    menu.addItem((m) =>
      m.setTitle("删除清单").setIcon("trash-2").onClick(() => {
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
            new Notice(`已删除「${l.name}」`);
          },
        }).open();
      })
    );
    menu.showAtMouseEvent(ev);
  }

  private railCount(key: Section): number | null {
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
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && taskCoversDate(t, now, this.isAutoPostpone(), now) && t.time) n++;
      return n;
    }
    if (key === "undated") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && !t.due && !t.startDate) n++;
      return n;
    }
    if (key === "day") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && (taskCoversDate(t, now) || (t.due && t.due < now))) n++;
      return n;
    }
    if (key === "repeat") {
      for (const l of this.store.lists) for (const t of l.tasks) if (t.status === " " && t.repeat) n++;
      return n;
    }
    if (key === "memo") {
      return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(this.store.memoFolder + "/")).length;
    }
    return null;
  }

  // ---------- 视图偏好读取 ----------

  private hideKey(): "tasks" | "plan" | "month" {
    if (this.section === "month") return "month";
    if (this.section === "day" || this.section === "week") return "plan";
    return "tasks";
  }

  private hideDone(): boolean {
    const v = this.store.getSettings().hideDoneByView;
    return !v || v[this.hideKey()] !== false;
  }

  private isAutoPostpone(): boolean {
    return this.store.getSettings().autoPostpone !== false;
  }

  private sortMode(): SortMode {
    const m = this.store.getSettings().sortMode;
    return m === "time" || m === "manual" ? m : "smart";
  }

  private boardLayout(): BoardLayout {
    return this.store.getSettings().boardLayout === "kanban" ? "kanban" : "list";
  }

  private daySpan(): 1 | 3 | 7 {
    const s = this.store.getSettings().daySpan;
    return s === 1 || s === 7 ? s : 3;
  }

  private sortRows<T extends { task: TaskNode }>(rows: T[]): T[] {
    return smartSort(rows, this.sortMode(), this.isAutoPostpone());
  }

  private sortLabel(): string {
    const m = this.sortMode();
    return m === "smart" ? "重要优先" : m === "time" ? "时间优先" : "手动排序";
  }

  // ---------- 顶部栏 ----------

  /** 移动端「···」收纳菜单：把低频次级操作优雅收进原生菜单，让手机端顶部永远只有清爽的 1 行！ */
  private openMobileMoreMenu(ev: MouseEvent) {
    const menu = new Menu();

    if (this.section === "day") {
      menu.addItem((m) => m.setTitle("前一天").setIcon("chevron-left").onClick(() => { this.planOffset -= 1; this.render(); }));
      menu.addItem((m) => m.setTitle("回到今天").setIcon("sun").onClick(() => { this.planOffset = 0; this.render(); }));
      menu.addItem((m) => m.setTitle("后一天").setIcon("chevron-right").onClick(() => { this.planOffset += 1; this.render(); }));
      menu.addSeparator();
      for (const sp of [1, 3, 7] as const) {
        const lbl = sp === 1 ? "仅今天" : `近${sp}天`;
        menu.addItem((m) =>
          m.setTitle((this.daySpan() === sp ? "✓ " : "") + lbl).onClick(async () => {
            this.store.getSettings().daySpan = sp;
            await this.saveSettings();
            this.render();
          })
        );
      }
      menu.addSeparator();
      menu.addItem((m) => m.setTitle("复制今日日报").setIcon("copy").onClick(async () => {
        try { await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store)); new Notice("今日日报已复制"); } catch (e) { console.debug(e); }
      }));
    } else if (this.section === "week") {
      menu.addItem((m) => m.setTitle("上一周").setIcon("chevron-left").onClick(() => { this.planOffset -= 7; this.render(); }));
      menu.addItem((m) => m.setTitle("回到本周").setIcon("calendar-days").onClick(() => { this.planOffset = 0; this.render(); }));
      menu.addItem((m) => m.setTitle("下一周").setIcon("chevron-right").onClick(() => { this.planOffset += 7; this.render(); }));
    } else if (this.section === "month") {
      const y = this.monthCursor.getFullYear();
      const mIdx = this.monthCursor.getMonth();
      menu.addItem((m) => m.setTitle("上一个月").setIcon("chevron-left").onClick(() => {
        this.monthCursor = new Date(y, mIdx - 1, 1); this.monthSelectedDate = fmtDate(this.monthCursor); this.needScrollMonthToSelected = true; this.render();
      }));
      menu.addItem((m) => m.setTitle("回到本月").setIcon("calendar").onClick(() => {
        const d = new Date(); this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1); this.monthSelectedDate = today(); this.needScrollMonthToSelected = true; this.render();
      }));
      menu.addItem((m) => m.setTitle("下一个月").setIcon("chevron-right").onClick(() => {
        this.monthCursor = new Date(y, mIdx + 1, 1); this.monthSelectedDate = fmtDate(this.monthCursor); this.needScrollMonthToSelected = true; this.render();
      }));
      menu.addSeparator();
      menu.addItem((m) => m.setTitle(this.monthOnlyDone ? "✓ 仅看已完成" : "仅看已完成").onClick(() => {
        this.monthOnlyDone = !this.monthOnlyDone; this.render();
      }));
      menu.addItem((m) => m.setTitle("复制本月月报").setIcon("copy").onClick(async () => {
        try { await navigator.clipboard.writeText(buildMonthlyMarkdownReport(this.store, y, mIdx)); new Notice("本月月报已复制"); } catch (e) { console.debug(e); }
      }));
    } else if (this.section === "schedule") {
      menu.addItem((m) => m.setTitle("前一天").setIcon("chevron-left").onClick(() => { this.scheduleOffset -= 1; this.render(); }));
      menu.addItem((m) => m.setTitle("回到今天").setIcon("clock").onClick(() => { this.scheduleOffset = 0; this.render(); }));
      menu.addItem((m) => m.setTitle("后一天").setIcon("chevron-right").onClick(() => { this.scheduleOffset += 1; this.render(); }));
    }

    if (this.section !== "month" && this.section !== "memo" && this.section !== "stats") {
      menu.addSeparator();
      menu.addItem((m) => m.setTitle(this.hideDone() ? "显示已完成" : "隐藏已完成").setIcon("eye").onClick(async () => {
        const st = this.store.getSettings();
        st.hideDoneByView = st.hideDoneByView || { tasks: true, plan: true, month: false };
        st.hideDoneByView[this.hideKey()] = !this.hideDone();
        await this.saveSettings();
        this.render();
      }));
      if (this.section !== "schedule") {
        menu.addItem((m) => m.setTitle(`切换排序（当前：${this.sortLabel()}）`).setIcon("arrow-up-down").onClick(async () => {
          const st = this.store.getSettings();
          const cur = this.sortMode();
          st.sortMode = cur === "smart" ? "time" : cur === "time" ? "manual" : "smart";
          await this.saveSettings();
          this.render();
        }));
        menu.addItem((m) => m.setTitle(this.batchMode ? "退出批量模式" : "批量管理").setIcon("check-square").onClick(() => {
          this.batchMode = !this.batchMode;
          this.batchIds.clear();
          this.render();
        }));
      }
    }

    if (this.store.canUndo) {
      menu.addSeparator();
      menu.addItem((m) => m.setTitle(`撤销：${this.store.lastUndoLabel}`).setIcon("undo-2").onClick(() => void this.doUndo()));
    }
    menu.showAtMouseEvent(ev);
  }

  private buildHeader(el: HTMLElement) {
    const titleWrap = el.createDiv("sx-title-wrap");
    const menuBtn = titleWrap.createEl("button", { cls: "sx-mobile-menu-btn", title: "菜单" });
    setIcon(menuBtn, "menu");
    menuBtn.addEventListener("click", () => {
      this.mobileNavOpen = !this.mobileNavOpen;
      this.render();
    });
    if (this.section === "single-list" && this.activeListName) {
      const l = this.store.list(this.activeListName);
      if (l) {
        const ic = titleWrap.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
        setIcon(ic, this.store.iconOf(l.name));
        ic.title = "更改图标与主题色";
        ic.addEventListener("click", () => new ListAppearanceModal(this.app, this.store, l.name).open());
        titleWrap.createDiv("sx-title").setText(l.name);
      } else {
        titleWrap.createDiv("sx-title").setText("清单");
      }
    } else {
      const s = SECTIONS.find((x) => x.key === this.section);
      titleWrap.createDiv("sx-title").setText(s ? s.label : "时序");
    }

    const nav = el.createDiv("sx-nav");
    const navBtn = (label: string, fn: () => void, titleTip?: string) => {
      const b = nav.createEl("button", { cls: "sx-btn", text: label });
      if (titleTip) b.title = titleTip;
      b.addEventListener("click", () => {
        fn();
        this.render();
      });
    };

    if (this.section === "list") {
      const layout = this.boardLayout();
      const sw = nav.createEl("button", { cls: "sx-btn", title: "切换专注列表与多列看板" });
      setIcon(sw.createSpan("sx-btn-ic"), layout === "list" ? "columns" : "list");
      sw.createSpan().setText(layout === "list" ? "看板" : "列表");
      sw.addEventListener("click", () => {
      void (async () => {
        this.store.getSettings().boardLayout = layout === "list" ? "kanban" : "list";
        await this.saveSettings();
        this.render();
      
      })();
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
      const mRep = nav.createEl("button", { cls: "sx-btn", title: "复制本月月报（Markdown）" });
      setIcon(mRep.createSpan("sx-btn-ic"), "copy");
      mRep.createSpan().setText("月报");
      mRep.addEventListener("click", () => {
      void (async () => {
        try {
          await navigator.clipboard.writeText(buildMonthlyMarkdownReport(this.store, y, m));
          new Notice(`${y}年${m + 1}月月报已复制到剪贴板`);
        } catch {
          new Notice("已生成月报");
        }
      
      })();
    });
    }

    if (this.section === "day") {
      navBtn("‹", () => (this.planOffset -= 1));
      navBtn("今天", () => (this.planOffset = 0));
      navBtn("›", () => (this.planOffset += 1));

      const spanWrap = nav.createDiv("sx-seg-group");
      for (const sp of [1, 3, 7] as const) {
        const b = spanWrap.createEl("button", {
          cls: "sx-seg-btn" + (this.daySpan() === sp ? " is-on" : ""),
          text: sp === 1 ? "仅今天" : `近${sp}天`,
        });
        b.addEventListener("click", () => {
      void (async () => {
          this.store.getSettings().daySpan = sp;
          await this.saveSettings();
          this.render();
        
      })();
    });
      }

      const repBtn = nav.createEl("button", { cls: "sx-btn", title: "复制今日日报" });
      setIcon(repBtn.createSpan("sx-btn-ic"), "copy");
      repBtn.createSpan().setText("日报");
      repBtn.addEventListener("click", () => {
      void (async () => {
        try {
          await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
          new Notice("今日日报已复制到剪贴板");
        } catch {
          new Notice("已生成日报");
        }
      
      })();
    });
    }

    if (this.section === "week") {
      navBtn("‹", () => (this.planOffset -= 7));
      navBtn("本周", () => (this.planOffset = 0));
      navBtn("›", () => (this.planOffset += 7));
    }

    if (this.section === "schedule") {
      navBtn("‹", () => (this.scheduleOffset -= 1));
      navBtn("今天", () => (this.scheduleOffset = 0));
      navBtn("›", () => (this.scheduleOffset += 1));
    }

    const isTaskView = this.section !== "memo" && this.section !== "stats";

    if (isTaskView) {
      if (this.section !== "schedule") {
        const sb = nav.createEl("button", { cls: "sx-btn sx-sort" });
        setIcon(sb.createSpan("sx-btn-ic"), "arrow-up-down");
        sb.createSpan().setText(this.sortLabel());
        sb.addEventListener("click", () => {
      void (async () => {
          const st = this.store.getSettings();
          const cur = this.sortMode();
          st.sortMode = cur === "smart" ? "time" : cur === "time" ? "manual" : "smart";
          await this.saveSettings();
          this.render();
        
      })();
    });
      }

      if (this.section !== "month" && this.section !== "schedule") {
        const batchBtn = nav.createEl("button", { cls: "sx-btn" + (this.batchMode ? " is-active-btn" : "") });
        setIcon(batchBtn.createSpan("sx-btn-ic"), "check-square");
        batchBtn.createSpan().setText(this.batchMode ? "退出批量" : "批量");
        batchBtn.addEventListener("click", () => {
          this.batchMode = !this.batchMode;
          this.batchIds.clear();
          this.render();
        });
      }

      if (this.store.canUndo) {
        const undoBtn = nav.createEl("button", { cls: "sx-btn sx-undo-btn", title: this.store.lastUndoLabel });
        setIcon(undoBtn.createSpan("sx-btn-ic"), "undo-2");
        undoBtn.createSpan().setText("撤销");
        undoBtn.addEventListener("click", () => void this.doUndo());
      }
    }

    const right = el.createDiv("sx-header-right");

    if (isTaskView) {
      const mSearchBtn = right.createEl("button", {
        cls: "sx-mobile-search-btn" + (this.mobileSearchOpen || this.query ? " is-on" : ""),
        title: "搜索",
      });
      setIcon(mSearchBtn, "search");
      mSearchBtn.addEventListener("click", () => {
        this.mobileSearchOpen = !this.mobileSearchOpen;
        this.render();
        if (this.mobileSearchOpen) {
          const inp = this.contentEl.querySelector<HTMLInputElement>(".sx-search");
          inp?.focus();
        }
      });

      this.buildSearchBox(right, this.query, (val) => {
        this.query = val;
        const board = this.contentEl.querySelector<HTMLElement>(".sx-board");
        if (board) this.renderCurrentBoard(board);
      });

      if (this.section === "month") {
        const onlyDone = right.createEl("label", { cls: "sx-toggle" });
        const cb = onlyDone.createEl("input", { type: "checkbox" });
        cb.checked = this.monthOnlyDone;
        cb.addEventListener("change", () => {
          this.monthOnlyDone = cb.checked;
          this.render();
        });
        onlyDone.createSpan().setText("仅已完成");
      } else {
        const hide = right.createEl("label", { cls: "sx-toggle" });
        const cb = hide.createEl("input", { type: "checkbox" });
        cb.checked = this.hideDone();
        cb.addEventListener("change", () => {
      void (async () => {
          const st = this.store.getSettings();
          st.hideDoneByView = st.hideDoneByView || { tasks: true, plan: true, month: false };
          st.hideDoneByView[this.hideKey()] = cb.checked;
          await this.saveSettings();
          this.render();
        
      })();
    });
        hide.createSpan().setText("隐藏已完成");
      }

      const mMoreBtn = right.createEl("button", { cls: "sx-mobile-more-btn", title: "更多选项" });
      setIcon(mMoreBtn, "ellipsis");
      mMoreBtn.addEventListener("click", (ev) => this.openMobileMoreMenu(ev as MouseEvent));

      const hdrAdd = right.createEl("button", { cls: "sx-header-add", title: "新建事项 (N)" });
      setIcon(hdrAdd, "plus");
      hdrAdd.addEventListener("click", () => this.openContextAddModal());
    } else if (this.section === "memo") {
      this.buildSearchBox(right, this.memoQuery, (val) => {
        this.memoQuery = val;
        const board = this.contentEl.querySelector<HTMLElement>(".sx-board");
        if (board) void this.renderMemo(board);
      });
    }
  }

  private buildSearchBox(parent: HTMLElement, initial: string, onChange: (v: string) => void) {
    const wrap = parent.createDiv("sx-search-wrap" + (this.mobileSearchOpen || initial ? " is-mobile-open" : ""));
    setIcon(wrap.createSpan("sx-search-ic"), "search");
    const input = wrap.createEl("input", { cls: "sx-search", type: "text", placeholder: "" });
    input.value = initial;
    const clearBtn = wrap.createEl("button", { cls: "sx-search-clear", text: "×", title: "清空" });
    clearBtn.toggleClass("sx-hidden", !initial);

    input.addEventListener("input", () => {
      const v = input.value.trim();
      clearBtn.toggleClass("sx-hidden", !v);
      onChange(v);
    });
    clearBtn.addEventListener("click", () => {
      input.value = "";
      clearBtn.addClass("sx-hidden");
      onChange("");
      input.focus();
    });
    wrap.addEventListener("mousedown", (ev) => {
      if (ev.target === wrap) {
        ev.preventDefault();
        input.focus();
      }
    });
  }

  private buildFilterBar(el: HTMLElement) {
    for (const f of QUICK_FILTERS) {
      const pill = el.createEl("button", {
        cls: "sx-filter-pill" + (this.quickFilter === f.key && !this.activeTag ? " is-active" : ""),
        text: f.label,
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
          text: `#${item.tag}`,
        });
        pill.addEventListener("click", () => {
          this.activeTag = this.activeTag === item.tag ? null : item.tag;
          this.render();
        });
      }
    }
  }

  /** 四象限专属多维筛选条：按清单、日期范围、是否指定日期、具体某一天 */
  private buildQuadFilterBar(el: HTMLElement) {
    // 1. 清单下拉筛选
    const sel = el.createEl("select", { cls: "sx-quad-filter-sel" });
    const allOpt = sel.createEl("option", { text: "全部清单" });
    allOpt.value = "";
    for (const l of this.store.lists) {
      const opt = sel.createEl("option", { text: l.name });
      opt.value = l.name;
    }
    sel.value = this.quadListFilter && this.store.list(this.quadListFilter) ? this.quadListFilter : "";
    sel.addEventListener("change", () => {
      this.quadListFilter = sel.value;
      this.render();
    });

    const quadTags = this.store.allTags();
    if (quadTags.length) {
      const tagSel = el.createEl("select", { cls: "sx-quad-filter-sel" });
      const allTagOpt = tagSel.createEl("option", { text: "全部标签" });
      allTagOpt.value = "";
      for (const tg of quadTags) {
        const opt = tagSel.createEl("option", { text: `#${tg.tag} (${tg.count})` });
        opt.value = tg.tag;
      }
      tagSel.value = this.activeTag || "";
      tagSel.addEventListener("change", () => {
        this.activeTag = tagSel.value || null;
        this.render();
      });
    }

    el.createSpan("sx-filter-sep");

    // 2. 日期与排期状态胶囊
    const dateOpts: { key: QuadDateFilter; label: string }[] = [
      { key: "all", label: "全部" },
      { key: "today", label: "今天" },
      { key: "week", label: "本周" },
      { key: "month", label: "本月" },
      { key: "overdue", label: "已顺延" },
      { key: "dated", label: "有日期" },
      { key: "undated", label: "无日期" },
    ];
    for (const o of dateOpts) {
      const p = el.createEl("button", {
        cls: "sx-filter-pill" + (this.quadDateFilter === o.key ? " is-active" : ""),
        text: o.label,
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
      title: "按指定日期筛选",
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
      const reset = el.createEl("button", { cls: "sx-filter-pill sx-filter-reset", text: "重置" });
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

  private matchesQuadDateFilter(t: TaskNode): boolean {
    if (this.quadDateFilter === "all") return true;
    const now = today();
    const nowObj = parseDateOrToday(now);
    switch (this.quadDateFilter) {
      case "today":
        return taskCoversDate(t, now) || !!(t.due && t.due < now && t.status === " ");
      case "week": {
        const mon = fmtDate(addDays(nowObj, -((nowObj.getDay() + 6) % 7)));
        const sun = fmtDate(addDays(parseDateOrToday(mon), 6));
        const s = t.startDate || t.due;
        const e = t.due || t.startDate;
        return !!(s && e && ((s <= sun && e >= mon) || (e < mon && t.status === " ")));
      }
      case "month": {
        const prefix = now.slice(0, 7);
        const mStart = `${prefix}-01`;
        const mEnd = `${prefix}-31`;
        const effDue = effectiveDue(t, this.isAutoPostpone(), now);
        const s = t.startDate || effDue;
        const e = effDue || t.startDate;
        return !!(s && e && s <= mEnd && e >= mStart);
      }
      case "overdue":
        return t.status === " " && (t.postponed > 0 || overdueDays(t.due, now) > 0);
      case "dated":
        return !!(t.due || t.startDate);
      case "undated":
        return !t.due && !t.startDate;
      case "custom":
        return !!this.quadCustomDate && taskCoversDate(t, this.quadCustomDate, this.isAutoPostpone(), now);
      default:
        return true;
    }
  }

  private buildActiveFilterBanner(el: HTMLElement) {
    if (this.activeTag) {
      const p = el.createEl("button", { cls: "sx-filter-pill sx-filter-tag is-active", text: `#${this.activeTag} ×` });
      p.addEventListener("click", () => {
        this.activeTag = null;
        this.render();
      });
    }
    if (this.query) {
      const p = el.createEl("button", { cls: "sx-filter-pill is-active", text: `「${this.query}」 ×` });
      p.addEventListener("click", () => {
        this.query = "";
        this.render();
      });
    }
  }

  private syncBatchDom() {
    this.contentEl.querySelectorAll<HTMLElement>(".sx-task[data-id]").forEach((el) => {
      const id = el.dataset.id || "";
      const on = this.batchIds.has(id);
      el.classList.toggle("is-selected", on);
      const cb = el.querySelector<HTMLInputElement>(".sx-batch-chk");
      if (cb) cb.checked = on;
    });
    const bar = this.contentEl.querySelector<HTMLElement>(".sx-batchbar");
    if (bar) {
      bar.empty();
      this.buildBatchBar(bar);
    }
  }

  private buildBatchBar(el: HTMLElement) {
    const ids = [...this.batchIds];
    el.createSpan("sx-batch-count").setText(`已选择 ${ids.length} 项`);

    const acts = el.createDiv("sx-batch-acts");
    const run = async (fn: () => Promise<number>, msg: (n: number) => string) => {
      if (!ids.length) return;
      const n = await fn();
      this.batchIds.clear();
      this.batchMode = false;
      if (n > 0) new Notice(msg(n));
    };

    acts.createEl("button", { cls: "sx-btn-primary sx-btn-xs", text: "完成" }).addEventListener("click", () =>
      void run(() => this.store.batchComplete(ids), (n) => `已完成 ${n} 条事项`)
    );
    acts.createEl("button", { cls: "sx-btn sx-btn-xs", text: "今天" }).addEventListener("click", () =>
      void run(() => this.store.batchPostpone(ids, today()), (n) => `已将 ${n} 条改期到今天`)
    );
    acts.createEl("button", { cls: "sx-btn sx-btn-xs", text: "明天" }).addEventListener("click", () =>
      void run(() => this.store.batchPostpone(ids, fmtDate(addDays(parseDateOrToday(today()), 1))), (n) => `已将 ${n} 条改期到明天`)
    );

    const moveSel = acts.createEl("select", { cls: "sx-btn sx-btn-xs" });
    moveSel.createEl("option", { value: "", text: "移动到…" });
    for (const l of this.store.lists) moveSel.createEl("option", { value: l.name, text: l.name });
    moveSel.addEventListener("change", () => {
      if (!moveSel.value) return;
      const target = moveSel.value;
      void run(() => this.store.batchMove(ids, target), (n) => `已移动 ${n} 条到「${target}」`);
    });

    acts.createEl("button", { cls: "sx-btn sx-btn-xs sx-btn-danger", text: "删除" }).addEventListener("click", () =>
      void run(() => this.store.batchDelete(ids), (n) => `已删除 ${n} 条事项`)
    );
  }

  // ---------- 过滤逻辑 ----------

  private hasTagDeep(t: TaskNode, tag: string): boolean {
    if ((t.tags || []).includes(tag)) return true;
    return t.children.some((c) => this.hasTagDeep(c, tag));
  }

  private matchesQuery(t: TaskNode, listName?: string): boolean {
    if (this.activeTag && !this.hasTagDeep(t, this.activeTag)) return false;
    if (!this.query) return true;
    const q = this.query.toLowerCase();
    if (listName && listName.toLowerCase().includes(q)) return true;
    if (t.title.toLowerCase().includes(q)) return true;
    if ((t.tags || []).some((tag) => ("#" + tag).toLowerCase().includes(q))) return true;
    if (t.note.some((n) => n.toLowerCase().includes(q))) return true;
    return t.children.some((c) => this.matchesQuery(c, listName));
  }

  private matchesQuickFilter(t: TaskNode): boolean {
    if ((this.section !== "list" && this.section !== "single-list") || this.quickFilter === "all") return true;
    const now = today();
    switch (this.quickFilter) {
      case "important":
        return t.important;
      case "urgent":
        return t.urgent;
      case "today":
        return taskCoversDate(t, now, this.isAutoPostpone(), now);
      case "overdue":
        return (t.postponed > 0 || overdueDays(t.due, now) > 0) && t.status === " ";
      case "repeat":
        return !!t.repeat;
      default:
        return true;
    }
  }

  private visibleInBoard(t: TaskNode, listName?: string): boolean {
    if (!this.query && this.hideDone() && t.status !== " ") return false;
    if (!this.matchesQuickFilter(t)) return false;
    return this.matchesQuery(t, listName);
  }

  // ---------- 1.「全部」：专注列表模式（默认） & 多列看板模式 ----------

  private renderFocusedAllList(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "all:list";

    for (const l of this.store.lists) {
      const ordered = this.sortRows(l.tasks.map((task) => ({ list: l, task }))).filter((r) => this.visibleInBoard(r.task, l.name));
      const openCount = ordered.filter((r) => r.task.status === " ").length;
      if ((this.query || this.activeTag || this.quickFilter !== "all") && !ordered.length) continue;

      const sec = wrap.createDiv("sx-list-section");
      sec.dataset.list = l.name;
      this.bindListDropTarget(sec, l.name);

      const collapsed = this.collapsedGroups.has(`all:${l.name}`);
      const head = sec.createDiv("sx-list-sec-head");
      const chev = head.createSpan("sx-agenda-chev");
      setIcon(chev, collapsed ? "chevron-right" : "chevron-down");

      const ic = head.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
      setIcon(ic, this.store.iconOf(l.name));
      ic.addEventListener("click", (ev) => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });

      head.createSpan("sx-col-name").setText(l.name);
      head.createSpan("sx-col-count").setText(String(openCount));

      const addSecBtn = head.createEl("button", { cls: "sx-sec-add-btn", title: `在「${l.name}」新建事项` });
      setIcon(addSecBtn, "plus");
      addSecBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openContextAddModal({ defaultList: l.name });
      });

      const more = head.createSpan("sx-col-more");
      setIcon(more, "ellipsis");
      more.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openListMenu(ev, l);
      });

      head.addEventListener("click", () => {
        if (this.collapsedGroups.has(`all:${l.name}`)) this.collapsedGroups.delete(`all:${l.name}`);
        else this.collapsedGroups.add(`all:${l.name}`);
        this.render();
      });

      if (!collapsed) {
        const body = sec.createDiv("sx-list-sec-body");
        this.renderTaskGroup(body, ordered, `all:${l.name}`, l.name);
      }
    }
  }

  private renderSingleList(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const l = (this.activeListName && this.store.list(this.activeListName)) || this.store.lists[0];
    if (!l) return;
    this.activeListName = l.name;

    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = `single:${l.name}`;

    const card = wrap.createDiv("sx-list-section");
    card.dataset.list = l.name;

    const ordered = this.sortRows(l.tasks.map((task) => ({ list: l, task }))).filter((r) => this.visibleInBoard(r.task, l.name));
    const body = card.createDiv("sx-list-sec-body");
    this.renderTaskGroup(body, ordered, `single:${l.name}`, l.name);
  }

  private renderKanbanBoard(board: HTMLElement) {
    // 汇总列
    const allItems: { list: ListInfo; task: TaskNode }[] = [];
    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (this.visibleInBoard(t)) allItems.push({ list: l, task: t });
      }
    }
    const sortedAll = this.sortRows(allItems);
    const allCol = board.createDiv("sx-col sx-col-all");
    const allHead = allCol.createDiv("sx-col-head");
    setIcon(allHead.createSpan("sx-col-head-ic"), "layers");
    allHead.createSpan("sx-col-name").setText("全部");
    allHead.createSpan("sx-col-count").setText(String(sortedAll.filter((it) => it.task.status === " ").length));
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
      setIcon(iconBadge, this.store.iconOf(l.name));
      iconBadge.addEventListener("click", (ev) => {
        ev.stopPropagation();
        new ListAppearanceModal(this.app, this.store, l.name).open();
      });

      head.createSpan("sx-col-name").setText(l.name);
      const ordered = this.sortRows(l.tasks.map((task) => ({ list: l, task }))).filter((r) => this.visibleInBoard(r.task));
      head.createSpan("sx-col-count").setText(String(ordered.filter((r) => r.task.status === " ").length));

      const addColBtn = head.createEl("button", { cls: "sx-sec-add-btn", title: `在「${l.name}」新建事项` });
      setIcon(addColBtn, "plus");
      addColBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openContextAddModal({ defaultList: l.name });
      });

      const more = head.createSpan("sx-col-more");
      setIcon(more, "ellipsis");
      more.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openListMenu(ev, l);
      });

      const listEl = col.createDiv("sx-col-body");
      listEl.dataset.scrollKey = `col:${l.name}`;
      this.renderTaskGroup(listEl, ordered, `col:${l.name}`, l.name);
    }

    const addCol = board.createDiv("sx-col sx-col-add");
    setIcon(addCol.createSpan("sx-add-ic"), "plus");
    addCol.createSpan().setText("新建清单");
    addCol.addEventListener("click", () => this.promptNewList());
  }

  // ---------- 2.「待排期（收集箱）」：专门沉淀无日期事项 ----------

  private renderUndatedInbox(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const hideDone = !this.query && this.hideDone();
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "undated:main";

    let totalShown = 0;
    for (const l of this.store.lists) {
      const rows = this.sortRows(
        l.tasks
          .filter((t) => !t.due && (!hideDone || t.status === " ") && this.matchesQuery(t, l.name))
          .map((task) => ({ list: l, task }))
      );
      if (!rows.length) continue;
      totalShown += rows.length;

      const sec = wrap.createDiv("sx-list-section");
      const head = sec.createDiv("sx-list-sec-head");
      const ic = head.createSpan("sx-list-ic c-" + this.store.colorOf(l.name));
      setIcon(ic, this.store.iconOf(l.name));
      head.createSpan("sx-col-name").setText(l.name);
      head.createSpan("sx-col-count").setText(String(rows.filter((r) => r.task.status === " ").length));

      const body = sec.createDiv("sx-list-sec-body");
      this.renderTaskGroup(body, rows, `undated:${l.name}`, l.name);
    }
    if (!totalShown) this.renderEmpty(wrap, "暂无待排期事项");
  }

  // ---------- 3.「我的一天」：时光序式临近多日层叠聚焦流 ----------

  private renderMultiDayStack(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "day:stack";

    const todayStr = today();
    const base = addDays(parseDateOrToday(todayStr), this.planOffset);
    const span = this.daySpan();
    const hideDone = this.hideDone();

    for (let i = 0; i < span; i++) {
      const dateObj = addDays(base, i);
      const d = fmtDate(dateObj);
      const isToday = d === todayStr;

      const allForDay: { list: ListInfo; task: TaskNode }[] = [];
      for (const l of this.store.lists) {
        for (const t of l.tasks) {
          if (!this.matchesQuery(t)) continue;
          if (taskCoversDate(t, d, this.isAutoPostpone())) allForDay.push({ list: l, task: t });
          else if (isToday && t.due && t.due < d && t.status === " ") allForDay.push({ list: l, task: t });
        }
      }

      const openCount = allForDay.filter((r) => r.task.status === " ").length;
      const doneCount = allForDay.filter((r) => r.task.status === "x").length;
      const totalCount = allForDay.length;
      const visibleRows = this.sortRows(allForDay.filter((r) => !hideDone || r.task.status === " "));

      const card = wrap.createDiv("sx-day-card" + (isToday ? " is-today" : "") + (i === 0 ? " is-primary-day" : ""));
      this.bindDateDropTarget(card, d);

      const collapsed = i > 0 && this.collapsedGroups.has(`day:${d}`);
      const head = card.createDiv("sx-day-card-head");
      if (i > 0) {
        const chev = head.createSpan("sx-agenda-chev");
        setIcon(chev, collapsed ? "chevron-right" : "chevron-down");
        head.addClass("is-clickable");
        head.addEventListener("click", () => {
          if (this.collapsedGroups.has(`day:${d}`)) this.collapsedGroups.delete(`day:${d}`);
          else this.collapsedGroups.add(`day:${d}`);
          this.render();
        });
      }

      const md = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
      const rel = d === todayStr ? "今天" : diffDays(todayStr, d) === 1 ? "明天" : diffDays(todayStr, d) === 2 ? "后天" : "";
      head.createSpan("sx-day-card-title").setText(rel ? `${rel} · ${md} ${WEEKDAYS[dateObj.getDay()]}` : `${md} ${WEEKDAYS[dateObj.getDay()]}`);
      head.createSpan("sx-col-count").setText(String(openCount));
      const dayAdd = head.createEl("button", { cls: "sx-sec-add-btn", title: `在 ${d} 新建事项` });
      setIcon(dayAdd, "plus");
      dayAdd.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openContextAddModal({ dateStr: d });
      });

      if (i === 0 && totalCount > 0) {
        const pct = Math.round((doneCount / totalCount) * 100);
        const prog = card.createDiv("sx-day-progress");
        const bar = prog.createDiv("sx-day-progress-bar");
        bar.createDiv("sx-day-progress-fill").style.width = `${pct}%`;
        prog.createSpan("sx-day-progress-text").setText(`${doneCount}/${totalCount} (${pct}%)`);
      }

      if (!collapsed) {
        const body = card.createDiv("sx-day-card-body");
        if (!visibleRows.length) body.createDiv("sx-empty sx-empty-compact").setText("暂无事项");
        else for (const r of visibleRows) this.buildTask(body, r.list, r.task, 0, undefined, d);
      }
    }
  }

  // ---------- 4.「我的一周」：单列纵向清爽排布（告别 7 竖列大片空白） ----------

  private renderWeekSingleColumn(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-stream-wrap");
    wrap.dataset.scrollKey = "week:stream";

    const todayStr = today();
    const base = addDays(parseDateOrToday(todayStr), this.planOffset);
    const monday = addDays(base, -((base.getDay() + 6) % 7));
    const hideDone = this.hideDone();

    for (let i = 0; i < 7; i++) {
      const dateObj = addDays(monday, i);
      const d = fmtDate(dateObj);
      const isToday = d === todayStr;

      const rows: { list: ListInfo; task: TaskNode }[] = [];
      for (const l of this.store.lists) {
        for (const t of l.tasks) {
          if (!this.matchesQuery(t)) continue;
          if (hideDone && t.status !== " ") continue;
          if (taskCoversDate(t, d, this.isAutoPostpone())) rows.push({ list: l, task: t });
          else if (isToday && t.due && t.due < d && t.status === " ") rows.push({ list: l, task: t });
        }
      }
      const sorted = this.sortRows(rows);
      const openCount = sorted.filter((r) => r.task.status === " ").length;

      const card = wrap.createDiv("sx-day-card" + (isToday ? " is-today" : ""));
      this.bindDateDropTarget(card, d);

      const head = card.createDiv("sx-day-card-head");
      const md = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
      head.createSpan("sx-day-card-title").setText(`${WEEKDAYS[dateObj.getDay()]} · ${md}${isToday ? "（今天）" : ""}`);
      head.createSpan("sx-col-count").setText(String(openCount));
      const wkAdd = head.createEl("button", { cls: "sx-sec-add-btn", title: `在 ${d} 新建事项` });
      setIcon(wkAdd, "plus");
      wkAdd.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openContextAddModal({ dateStr: d });
      });

      const body = card.createDiv("sx-day-card-body");
      if (!sorted.length) body.createDiv("sx-empty sx-empty-compact").setText("暂无事项");
      else for (const r of sorted) this.buildTask(body, r.list, r.task, 0, undefined, d);
    }
  }

  // ---------- 5.「我的一月」：左侧紧凑绿色完成度热力月历（无农历节气）+ 右侧连续滚动明细流 ----------

  private renderMonthHeatmap(board: HTMLElement) {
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
    const byDay = new Map<string, { list: ListInfo; task: TaskNode }[]>();
    const doneCountByDay = new Map<string, number>();
    const openCountByDay = new Map<string, number>();
    let monthDoneTotal = 0;
    let activeDays = 0;

    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (!this.matchesQuery(t)) continue;
        if (t.status === "x") {
          const bucketDate = t.completedAt || t.due;
          if (!bucketDate || !bucketDate.startsWith(monthPrefix)) continue;
          if (!byDay.has(bucketDate)) byDay.set(bucketDate, []);
          byDay.get(bucketDate)?.push({ list: l, task: t });
          doneCountByDay.set(bucketDate, (doneCountByDay.get(bucketDate) || 0) + 1);
          monthDoneTotal++;
        } else if (t.status === " " && t.startDate && t.due && t.startDate < t.due) {
          const effEnd = effectiveDue(t, this.isAutoPostpone(), todayStr) || t.due;
          for (let dd = 1; dd <= daysInMonth; dd++) {
            const ds = `${y}-${pad(m + 1)}-${pad(dd)}`;
            if (ds >= t.startDate && ds <= effEnd) {
              if (!byDay.has(ds)) byDay.set(ds, []);
              byDay.get(ds)?.push({ list: l, task: t });
              openCountByDay.set(ds, (openCountByDay.get(ds) || 0) + 1);
            }
          }
        } else {
          const effDue = effectiveDue(t, this.isAutoPostpone(), todayStr);
          const bucketDate = effDue || t.startDate;
          if (!bucketDate || !bucketDate.startsWith(monthPrefix)) continue;
          if (!byDay.has(bucketDate)) byDay.set(bucketDate, []);
          byDay.get(bucketDate)?.push({ list: l, task: t });
          if (t.status === " ") {
            openCountByDay.set(bucketDate, (openCountByDay.get(bucketDate) || 0) + 1);
          }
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
    mNav.createEl("button", { cls: "sx-hm-mnav-btn", text: "‹" }).addEventListener("click", () => {
      this.monthCursor = new Date(y, m - 1, 1); this.monthSelectedDate = fmtDate(this.monthCursor); this.needScrollMonthToSelected = true; this.render();
    });
    mNav.createEl("button", { cls: "sx-hm-mnav-btn", text: "本月" }).addEventListener("click", () => {
      const d = new Date(); this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1); this.monthSelectedDate = today(); this.needScrollMonthToSelected = true; this.render();
    });
    mNav.createEl("button", { cls: "sx-hm-mnav-btn", text: "›" }).addEventListener("click", () => {
      this.monthCursor = new Date(y, m + 1, 1); this.monthSelectedDate = fmtDate(this.monthCursor); this.needScrollMonthToSelected = true; this.render();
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

      const cell = calGrid.createDiv(
        `sx-hm-cell hm-${level}` +
          (ds === todayStr ? " is-today" : "") +
          (ds === this.monthSelectedDate ? " is-selected" : "")
      );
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

    const selDateObj = parseDateOrToday(this.monthSelectedDate);
    const prevDs = fmtDate(addDays(selDateObj, -1));
    const nextDs = fmtDate(addDays(selDateObj, 1));

    // 整月按日渲染：包含本月所有有任务的日期 + 选中日及其前后紧邻的两天，保证上下上下文连续完整
    const renderDates: string[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
      if (byDay.has(ds) || ds === this.monthSelectedDate || ds === prevDs || ds === nextDs) {
        renderDates.push(ds);
      }
    }

    for (const ds of renderDates) {
      const dObj = parseDateOrToday(ds);
      const rawRows = byDay.get(ds) || [];
      const rows = this.sortRows(this.monthOnlyDone ? rawRows.filter((r) => r.task.status === "x") : rawRows);
      const doneN = rows.filter((r) => r.task.status === "x").length;
      const openN = rows.filter((r) => r.task.status === " ").length;
      const isSelected = ds === this.monthSelectedDate;

      const card = right.createDiv("sx-month-day-card" + (isSelected ? " is-active-day" : "") + (ds === todayStr ? " is-today" : ""));
      card.dataset.date = ds;
      this.bindDateDropTarget(card, ds);

      const head = card.createDiv("sx-day-card-head");
      head.createSpan("sx-day-card-title").setText(`${dObj.getMonth() + 1}月${dObj.getDate()}日 ${WEEKDAYS[dObj.getDay()]}${ds === todayStr ? " · 今天" : ""}`);
      const badgeText = doneN > 0 ? `完成 ${doneN}` + (openN > 0 ? ` · 待办 ${openN}` : "") : openN > 0 ? `待办 ${openN}` : "空闲";
      head.createSpan("sx-col-count").setText(badgeText);
      const mAdd = head.createEl("button", { cls: "sx-sec-add-btn", title: `在 ${ds} 新建事项` });
      setIcon(mAdd, "plus");
      mAdd.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openContextAddModal({ dateStr: ds });
      });

      const body = card.createDiv("sx-day-card-body");
      if (!rows.length) {
        body.createDiv("sx-empty sx-empty-compact").setText("当日无事项");
      } else {
        for (const r of rows) this.buildTask(body, r.list, r.task, 0, undefined, ds);
      }
    }
  }

  // ---------- 6.「日程」方案 B：小时级时间轴视图（07:00–23:00） ----------

  private renderHourlySchedule(board: HTMLElement) {
    board.classList.add("sx-single-col-board");
    const wrap = board.createDiv("sx-timeline-wrap");
    wrap.dataset.scrollKey = "schedule:timeline";

    const todayStr = today();
    const dateObj = addDays(parseDateOrToday(todayStr), this.scheduleOffset);
    const dStr = fmtDate(dateObj);
    const isToday = dStr === todayStr;
    const hideDone = this.hideDone();

    const dayHead = wrap.createDiv("sx-timeline-datebar");
    dayHead.createSpan("sx-timeline-date").setText(`${dStr} ${WEEKDAYS[dateObj.getDay()]}${isToday ? " · 今天" : ""}`);

    const allDayRows: { list: ListInfo; task: TaskNode }[] = [];
    const byHour = new Map<number, { list: ListInfo; task: TaskNode }[]>();

    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (hideDone && t.status !== " ") continue;
        if (!this.matchesQuery(t)) continue;
        const matchDay = taskCoversDate(t, dStr) || (isToday && t.due && t.due < dStr && t.status === " ");
        if (!matchDay) continue;
        if (t.time) {
          const h = Math.max(7, Math.min(23, Number(t.time.split(":")[0]) || 9));
          if (!byHour.has(h)) byHour.set(h, []);
          byHour.get(h)?.push({ list: l, task: t });
        } else {
          allDayRows.push({ list: l, task: t });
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
      for (const r of this.sortRows(allDayRows)) this.buildTask(adBody, r.list, r.task, 0, undefined, dStr);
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
        line.style.top = `${Math.round((nowMin / 60) * 100)}%`;
      }

      // 拖拽任务到该小时槽位 → 自动设为该日期 + HH:00
      slot.addEventListener("dragover", (ev) => {
        if (ev.dataTransfer?.types.includes("text/shixu-task")) {
          ev.preventDefault();
          slot.classList.add("is-drag-over");
        }
      });
      slot.addEventListener("dragleave", () => slot.classList.remove("is-drag-over"));
      slot.addEventListener("drop", (ev) => {
      void (async () => {
        slot.classList.remove("is-drag-over");
        const taskId = ev.dataTransfer?.getData("text/shixu-task");
        if (taskId) {
          ev.preventDefault();
          await this.store.update(taskId, { due: dStr, time: hourStr });
          new Notice(`已排期至 ${hourStr}`);
        }
      
      })();
    });

      // 单击空白槽位直接在该时间点新建日程
      slot.addEventListener("click", (ev) => {
        if (ev.target !== slot) return;
        new AddTaskModal(this.app, this.store, {
          dateStr: dStr,
          timeStr: hourStr,
          defaultList: this.lastAddList,
          onDone: (ln) => (this.lastAddList = ln),
        }).open();
      });

      const items = (byHour.get(h) || []).sort((a, b) => (a.task.time || "").localeCompare(b.task.time || ""));
      for (const r of items) {
        const block = slot.createDiv(
          "sx-tl-event c-" + this.store.colorOf(r.list.name) + (r.task.status !== " " ? " is-done" : "")
        );
        this.bindTaskDrag(block, r.task.id);
        const chk = block.createEl("button", { cls: "sx-circle c-" + this.store.colorOf(r.list.name) });
        chk.setText(r.task.status === "x" ? "✓" : r.task.status === "-" ? "✕" : "");
        chk.addEventListener("click", (ev) => {
          ev.stopPropagation();
          void this.store.toggle(r.task.id);
        });
        block.createSpan("sx-tl-time").setText(r.task.time || hourStr);
        block.createSpan("sx-tl-title").setText(r.task.title);
        block.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.selectedId = r.task.id;
          this.render();
        });
      }
    }
  }

  // ---------- 7.「四象限」（支持单象限全屏放大聚焦） ----------

  private renderQuadrant(board: HTMLElement) {
    const hideDone = !this.query && this.hideDone();
    const quads: { title: string; idx: string; cls: string; test: (t: TaskNode) => boolean; imp: boolean; urg: boolean }[] = [
      { title: "重要且紧急", idx: "Ⅰ", cls: "q1", imp: true, urg: true, test: (t) => t.important && t.urgent },
      { title: "重要不紧急", idx: "Ⅱ", cls: "q2", imp: true, urg: false, test: (t) => t.important && !t.urgent },
      { title: "紧急不重要", idx: "Ⅲ", cls: "q3", imp: false, urg: true, test: (t) => !t.important && t.urgent },
      { title: "不重要不紧急", idx: "Ⅳ", cls: "q4", imp: false, urg: false, test: (t) => !t.important && !t.urgent },
    ];
    const grid = board.createDiv("sx-quad-grid" + (this.expandedQuad ? " is-zoomed" : ""));
    for (const q of quads) {
      if (this.expandedQuad && this.expandedQuad !== q.cls) continue;
      const card = grid.createDiv("sx-quad-card " + q.cls);
      card.addEventListener("dragover", (ev) => {
        if (ev.dataTransfer?.types.includes("text/shixu-task")) {
          ev.preventDefault();
          card.classList.add("is-drag-over");
        }
      });
      card.addEventListener("dragleave", (ev) => {
        if (!card.contains(ev.relatedTarget as Node)) card.classList.remove("is-drag-over");
      });
      card.addEventListener("drop", (ev) => {
      void (async () => {
        card.classList.remove("is-drag-over");
        const taskId = ev.dataTransfer?.getData("text/shixu-task");
        if (taskId) {
          ev.preventDefault();
          await this.store.update(taskId, { important: q.imp, urgent: q.urg });
          new Notice(`已移入「${q.title}」`);
        }
      
      })();
    });

      const head = card.createDiv("sx-quad-head");
      head.createSpan("sx-quad-idx").setText(q.idx);
      head.createSpan("sx-quad-title").setText(q.title);

      const rows: { list: ListInfo; task: TaskNode }[] = [];
      for (const l of this.store.lists) {
        if (this.quadListFilter && l.name !== this.quadListFilter) continue;
        for (const t of l.tasks) {
          if ((!hideDone || t.status === " ") && q.test(t) && this.matchesQuadDateFilter(t) && this.matchesQuery(t)) {
            rows.push({ list: l, task: t });
          }
        }
      }
      const sorted = this.sortRows(rows);
      head.createSpan("sx-col-count").setText(String(sorted.filter((r) => r.task.status === " ").length));

      const addDefaultDate = this.quadDateFilter === "today" ? today() : this.quadDateFilter === "custom" ? this.quadCustomDate : undefined;
      const qAddBtn = head.createEl("button", { cls: "sx-sec-add-btn", title: `在「${q.title}」新建事项` });
      setIcon(qAddBtn, "plus");
      qAddBtn.addEventListener("click", () => {
        this.openContextAddModal({
          dateStr: addDefaultDate,
          important: q.imp,
          urgent: q.urg,
          defaultList: this.quadListFilter || null,
        });
      });

      const zoomBtn = head.createEl("button", { cls: "sx-icon-btn sx-quad-zoom", title: this.expandedQuad ? "还原 2×2" : "聚焦此象限" });
      setIcon(zoomBtn, this.expandedQuad ? "minimize-2" : "maximize-2");
      zoomBtn.addEventListener("click", () => {
        this.expandedQuad = this.expandedQuad === q.cls ? null : q.cls;
        this.render();
      });

      const body = card.createDiv("sx-quad-body");
      body.dataset.scrollKey = `quad:${q.cls}`;
      if (!sorted.length) this.renderEmpty(body, "暂无事项");
      else for (const r of sorted) this.buildTask(body, r.list, r.task, 0);
    }
  }

  // ---------- 8.「重复」视图 ----------

  private renderRepeatBoard(board: HTMLElement) {
    const hideDone = this.hideDone();
    const buckets: { key: string; icon: string; items: { list: ListInfo; task: TaskNode }[] }[] = [
      { key: "每天", icon: "sun", items: [] },
      { key: "每个工作日", icon: "briefcase", items: [] },
      { key: "每周", icon: "calendar-days", items: [] },
      { key: "每月", icon: "calendar", items: [] },
      { key: "每年", icon: "sparkles", items: [] },
      { key: "自定义", icon: "sliders", items: [] },
    ];

    for (const l of this.store.lists) {
      for (const t of l.tasks) {
        if (!t.repeat) continue;
        if (hideDone && t.status !== " ") continue;
        if (!this.matchesQuery(t)) continue;
        const r = humanRepeat(t.repeat);
        const bucket = buckets.find((b) => b.key === r) || buckets[buckets.length - 1];
        bucket.items.push({ list: l, task: t });
      }
    }

    for (const b of buckets) {
      if (b.key === "每年" && !b.items.length) continue;
      const col = board.createDiv("sx-col");
      const head = col.createDiv("sx-col-head");
      setIcon(head.createSpan("sx-col-head-ic"), b.icon);
      head.createSpan("sx-col-name").setText(b.key);
      head.createSpan("sx-col-count").setText(String(b.items.filter((x) => x.task.status === " ").length));

      const repeatMap: Record<string, string> = {
        每天: "every day",
        每个工作日: "every weekday",
        每周: "every week",
        每月: "every month",
        每年: "every year",
      };
      if (repeatMap[b.key]) {
        const repAdd = head.createEl("button", { cls: "sx-sec-add-btn", title: `新建「${b.key}」重复事项` });
        setIcon(repAdd, "plus");
        repAdd.addEventListener("click", () => {
          this.openContextAddModal({ dateStr: today(), repeat: repeatMap[b.key] });
        });
      }

      const body = col.createDiv("sx-col-body");
      body.dataset.scrollKey = `repeat:${b.key}`;
      this.renderTaskGroup(body, this.sortRows(b.items), `repeat:${b.key}`);
    }
  }

  // ---------- 9.「备忘录」（支持拖拽归类 + Ctrl/Cmd+E 切换预览） ----------

  private memoCategory(f: TFile): string {
    const folder = this.store.memoFolder;
    return f.parent?.path === folder ? "未分类" : f.parent?.name || "未分类";
  }

  private getMemoSubfolders(): string[] {
    const folder = this.store.memoFolder;
    const rootFolder = this.app.vault.getAbstractFileByPath(folder);
    const names = new Set<string>();
    if (rootFolder instanceof TFolder) {
      for (const ch of rootFolder.children) {
        if (ch instanceof TFolder) names.add(ch.name);
      }
    }
    return [...names];
  }

  private async renderMemo(board: HTMLElement) {
    const token = ++this.memoRenderToken;
    board.empty();
    const folder = this.store.memoFolder;
    const files = this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(folder + "/"));
    const catSet = new Set<string>([...files.map((f) => this.memoCategory(f)), ...this.getMemoSubfolders()]);
    const categories = [...catSet].sort((a, b) => (a === "未分类" ? 1 : b === "未分类" ? -1 : a.localeCompare(b, "zh")));

    const wrap = board.createDiv("sx-memo");
    const side = wrap.createDiv("sx-memo-side");

    const mk = (label: string, value: string | null, count: number) => {
      const it = side.createDiv("sx-rail-item" + (this.memoFolder === value ? " is-active" : ""));
      it.createSpan().setText(label);
      it.createSpan("sx-col-count").setText(String(count));

      // 支持拖拽备忘录到左侧分类完成归类
      if (value !== null) {
        it.addEventListener("dragover", (ev) => {
          if (ev.dataTransfer?.types.includes("text/shixu-memo")) {
            ev.preventDefault();
            it.classList.add("is-drag-over");
          }
        });
        it.addEventListener("dragleave", () => it.classList.remove("is-drag-over"));
        it.addEventListener("drop", (ev) => {
      void (async () => {
          it.classList.remove("is-drag-over");
          const memoPath = ev.dataTransfer?.getData("text/shixu-memo");
          if (!memoPath) return;
          ev.preventDefault();
          const f = this.app.vault.getAbstractFileByPath(memoPath);
          if (!(f instanceof TFile)) return;
          if (this.pendingMemoFlush) await this.pendingMemoFlush();
          const dir = value === "未分类" ? folder : `${folder}/${value}`;
          await this.app.vault.createFolder(normalizePath(dir)).catch(() => {});
          const target = normalizePath(`${dir}/${f.name}`);
          if (target === f.path) return;
          await this.app.fileManager.renameFile(f, target);
          if (this.selectedMemo === f.path) this.selectedMemo = target;
          new Notice(`已归类至「${value}」`);
          this.render();
        
      })();
    });
      }

      it.addEventListener("click", () => {
      void (async () => {
        if (this.pendingMemoFlush) {
          await this.pendingMemoFlush();
          this.pendingMemoFlush = null;
        }
        this.memoFolder = value;
        this.selectedMemo = null;
        this.render();
      
      })();
    });
    };

    mk("全部", null, files.length);
    for (const c of categories) mk(c, c, files.filter((x) => this.memoCategory(x) === c).length);

    const addCat = side.createDiv("sx-rail-item sx-rail-add");
    addCat.setText("＋ 新建分类");
    addCat.addEventListener("click", () => {
      new TextPromptModal(this.app, {
        title: "新建备忘录分类",
        onSubmit: async (name) => {
          const safe = name.replace(/[\\/:*?"<>|]/g, "_");
          await this.app.vault.createFolder(normalizePath(`${folder}/${safe}`)).catch(() => {});
          this.memoFolder = safe;
          this.selectedMemo = null;
          this.render();
        },
      }).open();
    });

    const listEl = wrap.createDiv("sx-memo-list");
    listEl.dataset.scrollKey = "memo:list";
    const q = this.memoQuery.toLowerCase();
    const shown = files
      .filter((f) => (this.memoFolder === null || this.memoCategory(f) === this.memoFolder) && (!q || f.basename.toLowerCase().includes(q)))
      .sort((a, b) => b.stat.mtime - a.stat.mtime);

    const addBtn = listEl.createDiv("sx-memo-add");
    setIcon(addBtn.createSpan("sx-btn-ic"), "plus");
    addBtn.createSpan().setText("新建备忘录");
    addBtn.addEventListener("click", () => this.createMemo());

    if (!shown.length) {
      this.renderEmpty(listEl, "暂无备忘录");
    } else {
      for (const f of shown) {
        const it = listEl.createDiv("sx-memo-item" + (this.selectedMemo === f.path ? " is-selected" : ""));
        it.draggable = true;
        it.addEventListener("dragstart", (ev) => {
          ev.dataTransfer?.setData("text/shixu-memo", f.path);
          if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
        });
        it.createDiv("sx-memo-title").setText(f.basename);
        it.createDiv("sx-memo-meta").setText(this.memoCategory(f) + " · " + humanDate(fmtDate(new Date(f.stat.mtime))));
        it.addEventListener("click", () => {
      void (async () => {
          if (this.pendingMemoFlush) {
            await this.pendingMemoFlush();
            this.pendingMemoFlush = null;
          }
          this.selectedMemo = f.path;
          this.render();
        
      })();
    });
      }
    }

    const detail = wrap.createDiv("sx-memo-detail");
    const file = shown.find((f) => f.path === this.selectedMemo) || shown[0];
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
    const title = headRow.createEl("input", { cls: "sx-detail-title", type: "text", value: file.basename });
    title.addEventListener("change", () => {
      void (async () => {
      const v = title.value.trim().replace(/[\\/:*?"<>|]/g, "_");
      if (!v || v === file.basename) {
        title.value = file.basename;
        return;
      }
      const parentPath = file.parent ? file.parent.path : "";
      const target = normalizePath(parentPath ? `${parentPath}/${v}.md` : `${v}.md`);
      if (this.app.vault.getAbstractFileByPath(target)) {
        new Notice("同名备忘录已存在");
        title.value = file.basename;
        return;
      }
      await this.app.fileManager.renameFile(file, target);
      this.selectedMemo = target;
      this.render();
      })();
    });

    const modeBtn = headRow.createEl("button", { cls: "sx-btn sx-btn-xs", text: this.memoPreview ? "返回编辑" : "预览", title: "Ctrl/Cmd + E" });
    modeBtn.addEventListener("click", () => {
      void (async () => {
      if (this.pendingMemoFlush) await this.pendingMemoFlush();
      this.memoPreview = !this.memoPreview;
      this.render();
    
      })();
    });

    let saveTimer: number | null = null;
    let dirty = false;
    let currentVal = content;

    const foot = detail.createDiv("sx-memo-foot");
    const statusEl = foot.createSpan("sx-memo-status");
    const updateCount = (txt: string, suffix = "已同步") => {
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
      const ta = detail.createEl("textarea", { cls: "sx-memo-content" });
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
    const others = categories.filter((c) => c !== this.memoCategory(file));
    if (others.length) {
      const sel = btns.createEl("select", { cls: "sx-btn" });
      sel.createEl("option", { text: "移动到分类…", value: "" });
      for (const o of others) sel.createEl("option", { value: o, text: o });
      sel.addEventListener("change", () => {
      void (async () => {
        if (!sel.value) return;
        await flushSave();
        const dir = sel.value === "未分类" ? folder : `${folder}/${sel.value}`;
        await this.app.vault.createFolder(normalizePath(dir)).catch(() => {});
        const target = normalizePath(`${dir}/${file.name}`);
        await this.app.fileManager.renameFile(file, target);
        this.selectedMemo = target;
        this.render();
      
      })();
    });
    }
    btns.createEl("button", { cls: "sx-btn", text: "打开笔记" }).addEventListener("click", () => {
      void (async () => {
      await flushSave();
      this.openFile(file.path);
    
      })();
    });
    btns.createEl("button", { cls: "sx-btn sx-btn-danger", text: "删除" }).addEventListener("click", () => {
      new ConfirmModal(this.app, {
        title: "删除备忘录",
        message: `确定删除备忘录「${file.basename}」吗？`,
        confirmText: "删除",
        danger: true,
        onConfirm: async () => {
          dirty = false;
          if (saveTimer !== null) window.clearTimeout(saveTimer);
          await this.app.fileManager.trashFile(file);
          this.selectedMemo = null;
          this.render();
          new Notice("已删除");
        },
      }).open();
    });
  }

  private createMemo() {
    const folder = this.store.memoFolder;
    const dir = this.memoFolder === null || this.memoFolder === "未分类" ? folder : `${folder}/${this.memoFolder}`;
    new TextPromptModal(this.app, {
      title: "新建备忘录",
      onSubmit: async (name) => {
        const safe = name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
        if (!safe) return;
        await this.app.vault.createFolder(normalizePath(dir)).catch(() => {});
        const target = normalizePath(`${dir}/${safe}.md`);
        if (this.app.vault.getAbstractFileByPath(target)) {
          new Notice("同名备忘录已存在");
          return;
        }
        const f = await this.app.vault.create(target, "");
        this.selectedMemo = f.path;
        this.memoPreview = false;
        this.render();
      },
    }).open();
  }

  // ---------- 通用任务分组、拖拽、添加与行渲染 ----------

  private renderTaskGroup(container: HTMLElement, rows: { list: ListInfo; task: TaskNode }[], colKey: string, allowInlineDropList?: string) {
    const openRows = rows.filter((r) => r.task.status === " ");
    const doneRows = rows.filter((r) => r.task.status !== " ");

    if (!openRows.length && !doneRows.length) {
      this.renderEmpty(container, "暂无事项");
      return;
    }

    for (const r of openRows) this.buildTask(container, r.list, r.task, 0, allowInlineDropList);

    if (doneRows.length) {
      const expanded = !!this.query || this.expandedDoneCols.has(colKey);
      const sec = container.createDiv("sx-done-group");
      const head = sec.createDiv("sx-done-head");
      setIcon(head.createSpan("sx-done-chev"), expanded ? "chevron-down" : "chevron-right");
      head.createSpan().setText(`已完成 (${doneRows.length})`);
      head.addEventListener("click", () => {
        if (this.expandedDoneCols.has(colKey)) this.expandedDoneCols.delete(colKey);
        else this.expandedDoneCols.add(colKey);
        this.render();
      });
      if (expanded) {
        const sortedDone = [...doneRows].sort((a, b) => (b.task.completedAt || b.task.due || "").localeCompare(a.task.completedAt || a.task.due || ""));
        const limit = this.donePageLimits.get(colKey) || 20;
        const slice = sortedDone.slice(0, limit);
        for (const r of slice) this.buildTask(sec, r.list, r.task, 0);
        if (sortedDone.length > limit) {
          const remain = sortedDone.length - limit;
          const moreBtn = sec.createEl("button", { cls: "sx-load-more-btn", text: `加载更多（剩余 ${remain} 条）` });
          moreBtn.addEventListener("click", () => {
            this.donePageLimits.set(colKey, limit + 30);
            this.render();
          });
        }
      }
    }
  }

  private bindTaskDrag(row: HTMLElement, taskId: string, inlineListName?: string) {
    if (this.isCoarsePointer()) return;
    row.draggable = true;
    row.addEventListener("dragstart", (ev) => {
      ev.stopPropagation();
      ev.dataTransfer?.setData("text/shixu-task", taskId);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
      row.classList.add("is-dragging");
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("is-dragging");
      this.contentEl.querySelectorAll(".is-drag-over, .is-drop-before").forEach((el) => el.classList.remove("is-drag-over", "is-drop-before"));
    });

    if (inlineListName) {
      row.addEventListener("dragover", (ev) => {
        if (!ev.dataTransfer?.types.includes("text/shixu-task")) return;
        ev.preventDefault();
        ev.stopPropagation();
        row.classList.add("is-drop-before");
      });
      row.addEventListener("dragleave", () => row.classList.remove("is-drop-before"));
      row.addEventListener("drop", (ev) => {
      void (async () => {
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
      
      })();
    });
    }
  }

  private bindListDropTarget(col: HTMLElement, listName: string) {
    col.addEventListener("dragover", (ev) => {
      if (ev.dataTransfer?.types.includes("text/shixu-task") || ev.dataTransfer?.types.includes("text/shixu-col")) {
        ev.preventDefault();
        col.classList.add("is-drag-over");
      }
    });
    col.addEventListener("dragleave", (ev) => {
      if (!col.contains(ev.relatedTarget as Node)) col.classList.remove("is-drag-over");
    });
    col.addEventListener("drop", (ev) => {
      void (async () => {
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
    
      })();
    });
  }

  private bindColumnDrag(head: HTMLElement, col: HTMLElement, listName: string) {
    head.addEventListener("dragstart", (ev) => {
      ev.dataTransfer?.setData("text/shixu-col", listName);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
      col.classList.add("is-dragging");
    });
    head.addEventListener("dragend", () => {
      col.classList.remove("is-dragging");
      this.contentEl.querySelectorAll(".is-drag-over").forEach((el) => el.classList.remove("is-drag-over"));
    });
  }

  private bindDateDropTarget(el: HTMLElement, dateStr: string) {
    el.addEventListener("dragover", (ev) => {
      if (ev.dataTransfer?.types.includes("text/shixu-task")) {
        ev.preventDefault();
        el.classList.add("is-drag-over");
      }
    });
    el.addEventListener("dragleave", (ev) => {
      if (!el.contains(ev.relatedTarget as Node)) el.classList.remove("is-drag-over");
    });
    el.addEventListener("drop", (ev) => {
      void (async () => {
      el.classList.remove("is-drag-over");
      const taskId = ev.dataTransfer?.getData("text/shixu-task");
      if (taskId) {
        ev.preventDefault();
        await this.store.postpone(taskId, dateStr);
        new Notice(`已改期至 ${humanDate(dateStr)}`);
      }
    
      })();
    });
  }

  private buildQuickAdd(col: HTMLElement, listName: string) {
    const wrap = col.createDiv("sx-quickadd");
    const box = wrap.createDiv("sx-quickadd-box");
    setIcon(box.createSpan("sx-quickadd-ic"), "plus");
    const input = box.createEl("input", { type: "text", placeholder: "" });
    const preview = wrap.createDiv("sx-smart-preview");
    preview.addClass("sx-hidden");

    box.addEventListener("mousedown", (ev) => {
      if (ev.target === box) {
        ev.preventDefault();
        input.focus();
      }
    });
    input.addEventListener("input", () => renderSmartPreview(preview, input.value));
    input.addEventListener("keydown", (ev) => {
      void (async () => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        const v = input.value.trim();
        if (!v) return;
        this.focusList = listName;
        await this.store.addTask(listName, v, undefined, this.activeTag ? { tags: [this.activeTag] } : undefined);
        input.value = "";
        preview.addClass("sx-hidden");
      } else if (ev.key === "Escape") {
        input.blur();
      }
    
      })();
    });
  }

  private async smartAdd(
    raw: string,
    opts: { date?: string; listName?: string; repeat?: string; flags?: { important?: boolean; urgent?: boolean } }
  ) {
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
      tags: this.activeTag ? [this.activeTag] : undefined,
    });
  }

  private buildAddBar(
    parent: HTMLElement,
    opts: { date?: string; repeat?: string; flags?: { important?: boolean; urgent?: boolean }; onAdded?: () => void } = {}
  ) {
    const outer = parent.createDiv("sx-addbar-wrap");
    const bar = outer.createDiv("sx-addbar");
    const sel = bar.createEl("select", { cls: "sx-addbar-list" });
    for (const l of this.store.lists) sel.createEl("option", { value: l.name, text: l.name });
    const preferred = this.lastAddList && this.store.list(this.lastAddList) ? this.lastAddList : this.store.lists[0]?.name;
    if (preferred) sel.value = preferred;

    setIcon(bar.createSpan("sx-quickadd-ic"), "plus");
    const input = bar.createEl("input", { type: "text", placeholder: "" });
    const preview = outer.createDiv("sx-smart-preview");
    preview.addClass("sx-hidden");

    input.addEventListener("input", () => renderSmartPreview(preview, input.value));

    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      this.lastAddList = sel.value;
      await this.smartAdd(v, { date: opts.date, listName: sel.value, repeat: opts.repeat, flags: opts.flags });
      input.value = "";
      preview.addClass("sx-hidden");
      opts.onAdded?.();
    };

    input.addEventListener("keydown", (ev) => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      } else if (ev.key === "Escape") {
        input.blur();
      }
    });

    bar.addEventListener("mousedown", (ev) => {
      if (ev.target === bar) {
        ev.preventDefault();
        input.focus();
      }
    });

    return { input, sel };
  }

  private renderEmpty(parent: HTMLElement, text: string) {
    const empty = parent.createDiv("sx-empty");
    setIcon(empty.createDiv("sx-empty-ic"), "check-circle-2");
    empty.createDiv("sx-empty-text").setText(text);
  }

  private openWikiLink(link: string) {
    void this.app.workspace.openLinkText(link, "");
  }

  private buildTask(parent: HTMLElement, list: ListInfo, t: TaskNode, depth = 0, inlineDropList?: string, contextDate?: string) {
    const pr = (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
    const isBatchChecked = this.batchMode && this.batchIds.has(t.id);
    const depthCls = depth > 0 ? ` sx-is-subtask sx-depth-${Math.min(depth, 4)}` : "";
    const row = parent.createDiv(
      "sx-task" +
        depthCls +
        (t.status !== " " ? " is-done" : "") +
        (t.status === "-" ? " is-fail" : "") +
        (pr && t.status === " " ? ` sx-p${pr}` : "") +
        (t.id === this.selectedId || isBatchChecked ? " is-selected" : "")
    );
    row.dataset.id = t.id;
    if (!this.batchMode) this.bindTaskDrag(row, t.id, depth === 0 ? inlineDropList : undefined);

    const line = row.createDiv("sx-task-line");

    if (this.batchMode && depth === 0) {
      const chk = line.createEl("input", { cls: "sx-batch-chk", type: "checkbox" });
      chk.checked = isBatchChecked;
      chk.addEventListener("click", (ev) => ev.stopPropagation());
      chk.addEventListener("change", () => {
        if (chk.checked) this.batchIds.add(t.id);
        else this.batchIds.delete(t.id);
        this.syncBatchDom();
      });
    } else {
      const circle = line.createEl("button", { cls: "sx-circle c-" + this.store.colorOf(list.name) });
      circle.setText(t.status === "x" ? "✓" : t.status === "-" ? "✕" : "");
      circle.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void this.store.toggle(t.id);
      });
      circle.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.taskMenu(ev, t, list);
      });
    }

    const text = line.createDiv("sx-task-text");
    const title = text.createDiv("sx-task-title");
    const titleSpan = title.createSpan("sx-title-text");
    renderLinkedText(titleSpan, t.title, (link) => this.openWikiLink(link));

    titleSpan.addEventListener("dblclick", (ev) => {
      if (this.batchMode) return;
      ev.stopPropagation();
      const inp = title.createEl("input", { cls: "sx-inline-edit", type: "text", value: t.title });
      titleSpan.replaceWith(inp);
      inp.focus();
      inp.select();
      inp.addEventListener("click", (cev) => cev.stopPropagation());
      let done = false;
      const commit = async (save: boolean) => {
        if (done) return;
        done = true;
        const v = inp.value.trim();
        if (save && v && v !== t.title) await this.store.update(t.id, { title: v });
        else this.render();
      };
      inp.addEventListener("keydown", (kev) => {
        if (isImeEvent(kev)) return;
        if (kev.key === "Enter") void commit(true);
        else if (kev.key === "Escape") void commit(false);
      });
      inp.addEventListener("blur", () => void commit(true));
    });

    if (t.children.length) {
      const done = t.children.filter((c) => c.status !== " ").length;
      title.createSpan("sx-task-prog").setText(`${done}/${t.children.length}`);
    }

    // 左右对称单行排布：所有辅助信息（备注图标、标签、重复、日期、顺延）统一右对齐，确保所有任务行高完全一致
    const meta = line.createDiv("sx-task-meta");
    const isTiming = this.store.isTaskTiming(t.id, list.name, t.title);
    const loggedTodaySec = this.store.getTaskLoggedSeconds(today(), list.name, t.title);
    if (depth === 0 && (isTiming || t.timerEnabled || (t.targetMinutes && t.targetMinutes > 0) || loggedTodaySec > 0)) {
      const targetSec = (t.targetMinutes || 0) * 60;
      const hitGoal = targetSec > 0 && loggedTodaySec >= targetSec;
      const tBtn = meta.createEl("button", {
        cls: "sx-task-timer-btn" + (isTiming ? " is-running" : hitGoal ? " is-hit" : ""),
        title: isTiming ? "点击暂停计时" : "点击开始/继续计时",
      });
      const tgtSuffix = t.targetMinutes ? `/${fmtTargetMinutes(t.targetMinutes)}` : "";
      if (isTiming) {
        tBtn.dataset.timerLive = "row";
        tBtn.setText(`⏸ ${fmtDuration(loggedTodaySec)}${tgtSuffix}`);
      } else {
        const iconPrefix = hitGoal ? "✓" : "▶";
        tBtn.setText(`${iconPrefix} ${fmtMinutesHuman(loggedTodaySec)}${tgtSuffix}`);
      }
      tBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void this.store.toggleTimer(t.id);
      });
    }
    if (t.note.length) {
      const noteIc = meta.createSpan("sx-meta-note-ic");
      setIcon(noteIc, "sticky-note");
      noteIc.title = t.note.join("\n");
    }
    if (t.status === " ") {
      for (const tg of t.tags || []) {
        const chip = meta.createSpan("sx-task-tag");
        chip.setText("#" + tg);
        chip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.activeTag = this.activeTag === tg ? null : tg;
          this.render();
        });
      }
      if (t.repeat) meta.createSpan("sx-meta-rep").setText("↻ " + humanRepeat(t.repeat));
      const autoP = this.isAutoPostpone();
      const nowStr = today();
      const od = effectivePostponed(t, nowStr);
      const shownDue = effectiveDue(t, autoP, nowStr);
      const isOverdue = !autoP && overdueDays(t.due, nowStr) > 0;
      if (t.startDate && shownDue && t.startDate < shownDue) {
        const totalDays = diffDays(t.startDate, shownDue) + 1;
        const sObj = parseDate(t.startDate);
        const eObj = parseDate(shownDue);
        const rangeTxt = sObj && eObj
          ? `${sObj.getMonth() + 1}/${sObj.getDate()}~${eObj.getMonth() + 1}/${eObj.getDate()}`
          : `${t.startDate}~${shownDue}`;
        const dayIdx = contextDate && contextDate >= t.startDate && contextDate <= shownDue
          ? diffDays(t.startDate, contextDate) + 1
          : 0;
        const spanTxt = dayIdx > 0 ? `${rangeTxt} · 第${dayIdx}/${totalDays}天` : `${rangeTxt} · 共${totalDays}天`;
        meta.createSpan("sx-meta-span" + (isOverdue ? " is-overdue" : "")).setText(spanTxt + (t.time ? ` ${t.time}` : ""));
      } else if (shownDue) {
        meta
          .createSpan("sx-meta-due" + (isOverdue ? " is-overdue" : ""))
          .setText(humanDate(shownDue) + (t.time ? ` ${t.time}` : ""));
      } else if (t.startDate) {
        meta.createSpan("sx-meta-span").setText(`${humanDate(t.startDate)}起` + (t.time ? ` ${t.time}` : ""));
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
      const chev = line.createEl("button", { cls: "sx-chevron" + (open ? " is-open" : "") });
      setIcon(chev, open ? "chevron-down" : "chevron-right");
      chev.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (this.expanded.has(t.id)) this.expanded.delete(t.id);
        else this.expanded.add(t.id);
        this.render();
      });
    }

    line.addEventListener("click", () => {
      if (this.batchMode && depth === 0) {
        if (this.batchIds.has(t.id)) this.batchIds.delete(t.id);
        else this.batchIds.add(t.id);
        this.syncBatchDom();
        return;
      }
      this.selectedId = t.id;
      this.render();
    });
    line.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.taskMenu(ev, t, list);
    });

    // 移动端长按（500ms）弹出快捷菜单（替代鼠标右键，手指移动超过 10px 自动取消绝不干扰上下滑动）
    let lpTimer: number | null = null;
    let lpX = 0;
    let lpY = 0;
    let lpFired = false;
    line.addEventListener("touchstart", (ev) => {
      if (ev.touches.length !== 1) return;
      lpFired = false;
      lpX = ev.touches[0].clientX;
      lpY = ev.touches[0].clientY;
      lpTimer = window.setTimeout(() => {
        lpTimer = null;
        lpFired = true;
        try {
          if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
            navigator.vibrate(15);
          }
        } catch (e) {
          console.debug(e);
        }
        this.taskMenu({ x: lpX, y: lpY }, t, list);
      }, 500);
    }, { passive: true });
    line.addEventListener("touchmove", (ev) => {
      if (lpTimer === null || !ev.touches.length) return;
      if (Math.hypot(ev.touches[0].clientX - lpX, ev.touches[0].clientY - lpY) > 10) {
        window.clearTimeout(lpTimer);
        lpTimer = null;
      }
    }, { passive: true });
    const cancelLp = () => {
      if (lpTimer !== null) {
        window.clearTimeout(lpTimer);
        lpTimer = null;
      }
    };
    line.addEventListener("touchend", (ev) => {
      cancelLp();
      if (lpFired) ev.preventDefault();
    });
    line.addEventListener("touchcancel", cancelLp, { passive: true });

    if (this.expanded.has(t.id)) {
      const openSubs = t.children.filter((c) => c.status === " ");
      const doneSubs = t.children.filter((c) => c.status !== " ");
      for (const c of openSubs) this.buildTask(row, list, c, depth + 1, undefined, contextDate);
      if (doneSubs.length) {
        const showDoneSubs = !!this.query || this.expandedDoneSubs.has(t.id);
        const subToggle = row.createDiv(`sx-sub-done-toggle sx-depth-${Math.min(depth + 1, 4)}`);
        setIcon(subToggle.createSpan("sx-done-chev"), showDoneSubs ? "chevron-down" : "chevron-right");
        subToggle.createSpan().setText(`已完成子任务 (${doneSubs.length})`);
        subToggle.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (this.expandedDoneSubs.has(t.id)) this.expandedDoneSubs.delete(t.id);
          else this.expandedDoneSubs.add(t.id);
          this.render();
        });
        if (showDoneSubs) {
          for (const c of doneSubs) this.buildTask(row, list, c, depth + 1, undefined, contextDate);
        }
      }
    }
  }

  private taskMenu(ev: MouseEvent | { x: number; y: number }, t: TaskNode, list: ListInfo) {
    const menu = new Menu();
    menu.addItem((m) => m.setTitle(t.status === " " ? "标记完成" : "重新打开").setIcon("check").onClick(() => this.store.toggle(t.id)));
    if (t.status === " ") {
      menu.addItem((m) => m.setTitle("标记失败").setIcon("x").onClick(() => this.store.toggle(t.id, true)));
    }
    menu.addSeparator();
    menu.addItem((m) => m.setTitle("改期到今天").setIcon("sun").onClick(() => this.store.postpone(t.id, today())));
    menu.addItem((m) => m.setTitle("改期到明天").setIcon("sunrise").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDateOrToday(today()), 1)))));
    menu.addItem((m) => m.setTitle("顺延一周").setIcon("calendar-plus").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDateOrToday(today()), 7)))));

    const others = this.store.lists.filter((l) => l.name !== list.name);
    if (others.length) {
      menu.addSeparator();
      menu.addItem((m) => {
        m.setTitle("移动到清单").setIcon("folder-input");
        const sub = (m as SubmenuCapableItem).setSubmenu?.();
        if (sub) {
          for (const l of others) {
            sub.addItem((s: MenuItem) => s.setTitle(l.name).onClick(() => void this.store.moveTask(t.id, l.name)));
          }
        }
      });
    }

    menu.addSeparator();
    menu.addItem((m) =>
      m.setTitle("编辑详情").setIcon("edit-3").onClick(() => {
        this.selectedId = t.id;
        this.render();
      })
    );
    menu.addItem((m) =>
      m.setTitle("删除").setIcon("trash-2").onClick(async () => {
        await this.store.remove(t.id);
        if (this.selectedId === t.id) this.selectedId = null;
        new Notice("已删除");
      })
    );
    if ("pageX" in ev) {
      menu.showAtMouseEvent(ev);
    } else {
      menu.showAtPosition(ev);
    }
  }

  // ---------- 悬浮详情抽屉 ----------

  private buildDetail(el: HTMLElement, list: ListInfo, t: TaskNode) {
    const head = el.createDiv("sx-detail-head");
    const backBtn = head.createEl("button", { cls: "sx-mobile-back-btn", text: "‹ 返回" });
    backBtn.addEventListener("click", () => {
      void this.flushPendingEdits().then(() => {
        this.selectedId = null;
        this.render();
      });
    });

    // 左上角清单胶囊支持直接点击切换所属清单（带主题色底 + 图标 + 下拉箭头）
    const listColor = this.store.colorOf(list.name);
    const listPill = head.createDiv(`sx-detail-listpill sx-detail-list-picker c-${listColor}`);
    listPill.title = "点击切换所属清单";
    const ic = listPill.createSpan(`sx-list-ic sx-list-ic-sm c-${listColor}`);
    setIcon(ic, this.store.iconOf(list.name));
    const ls = listPill.createEl("select", { cls: "sx-detail-list-select", title: "切换所属清单" });
    for (const l of this.store.lists) {
      const opt = ls.createEl("option", { text: l.name });
      opt.value = l.name;
    }
    ls.value = list.name;
    ls.addEventListener("change", () => {
      const targetName = ls.value;
      if (!targetName || targetName === list.name) return;
      void (async () => {
        await this.flushPendingEdits();
        const movedId = await this.store.moveTask(t.id, targetName);
        if (movedId) {
          this.selectedId = movedId;
          new Notice(`已移动到「${targetName}」`);
        }
      })();
    });
    const listChev = listPill.createSpan("sx-detail-list-chev");
    setIcon(listChev, "chevron-down");

    const isDetailTiming = this.store.isTaskTiming(t.id, list.name, t.title);
    const detailTodaySec = this.store.getTaskLoggedSeconds(today(), list.name, t.title);
    const hasAnyTimerLog = this.store.hasTaskAnyTimerHistory(list.name, t.title);
    const hasTimerActive = isDetailTiming || t.timerEnabled || (t.targetMinutes !== null && t.targetMinutes > 0) || detailTodaySec > 0 || hasAnyTimerLog;
    const isLongTermTask = !!t.repeat || (!!t.startDate && !!t.due && t.startDate < t.due);

    const timerTriggerBtn = head.createEl("button", {
      cls: "sx-detail-timer-trigger" + (hasTimerActive ? " is-on" : "") + (isDetailTiming ? " is-running" : ""),
      text: "Time Tracking",
      title: hasTimerActive ? "计时面板已展开（点击关闭）" : "开启任务计时",
    });
    timerTriggerBtn.addEventListener("click", () => {
      void (async () => {
        if (hasTimerActive) {
          if (isDetailTiming) await this.store.pauseTimer(false);
          await this.store.update(t.id, { timerEnabled: false, targetMinutes: null });
        } else {
          await this.store.update(t.id, {
            timerEnabled: true,
            targetMinutes: isLongTermTask ? 60 : null,
          });
        }
      })();
    });

    const close = head.createEl("button", { cls: "sx-icon-btn", title: "关闭" });
    setIcon(close, "x");
    close.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });

    const body = el.createDiv("sx-detail-body");
    const title = body.createEl("textarea", { cls: "sx-detail-title sx-auto-ta", placeholder: "输入任务名称" });
    title.rows = 1;
    title.value = t.title;
    const resizeTitle = () => autoSizeTextarea(title, 36, 220);
    window.requestAnimationFrame(resizeTitle);
    window.setTimeout(() => {
      if (title.isConnected) resizeTitle();
    }, 60);
    title.addEventListener("input", () => {
      if (/[\r\n]/.test(title.value)) {
        const pos = title.selectionStart ?? title.value.length;
        title.value = title.value.replace(/[\r\n]+/g, " ");
        title.setSelectionRange(pos, pos);
      }
      resizeTitle();
    });
    title.addEventListener("change", () => {
      const v = title.value.replace(/[\r\n]+/g, " ").trim();
      if (!v) {
        title.value = t.title;
        resizeTitle();
      } else if (v !== t.title) {
        void this.store.update(t.id, { title: v });
      }
    });
    title.addEventListener("keydown", (ev) => {
      if (!isImeEvent(ev) && ev.key === "Enter") {
        ev.preventDefault();
        title.blur();
      }
    });

    // 备注区（自动随文字内容调节高度）
    body.createDiv("sx-detail-label").setText("备注");
    const note = body.createEl("textarea", { cls: "sx-detail-note sx-auto-ta", placeholder: "输入备注" });
    note.rows = 1;
    note.value = t.note.join("\n");
    window.requestAnimationFrame(() => autoSizeTextarea(note, 38, 320));
    let noteTimer: number | null = null;
    let noteDirty = false;
    const flushNote = async (emit = false) => {
      if (noteTimer !== null) {
        window.clearTimeout(noteTimer);
        noteTimer = null;
      }
      if (!noteDirty) return;
      noteDirty = false;
      const nextNote = note.value.split(/\r?\n/).filter((x) => x.trim());
      if (nextNote.join("\n") !== t.note.join("\n")) {
        await this.store.update(t.id, { note: nextNote }, emit);
      }
    };
    this.pendingDetailFlush = () => flushNote(false);
    note.addEventListener("input", () => {
      autoSizeTextarea(note, 38, 320);
      noteDirty = true;
      if (noteTimer !== null) window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => void flushNote(false), 600);
    });
    note.addEventListener("blur", () => {
      void flushNote(true);
    });

    const subHead = body.createDiv("sx-detail-subhead");
    subHead.createDiv("sx-detail-label").setText("子任务");
    if (t.children.length) {
      const done = t.children.filter((c) => c.status !== " ").length;
      subHead.createSpan("sx-col-count").setText(`${done}/${t.children.length}`);
    }

    const renderDetailSub = (c: TaskNode) => {
      const r = body.createDiv("sx-subtask" + (c.status !== " " ? " is-done" : ""));
      const cb = r.createEl("input", { type: "checkbox" });
      cb.checked = c.status !== " ";
      cb.addEventListener("change", () => void this.store.toggle(c.id));
      const ti = r.createEl("input", { type: "text", value: c.title });
      ti.addEventListener("change", () => {
        if (ti.value.trim()) void this.store.update(c.id, { title: ti.value.trim() });
        else ti.value = c.title;
      });
      const del = r.createEl("button", { text: "×" });
      del.addEventListener("click", () => void this.store.remove(c.id));
    };
    const openDetailSubs = t.children.filter((c) => c.status === " ");
    const doneDetailSubs = t.children.filter((c) => c.status !== " ");
    for (const c of openDetailSubs) renderDetailSub(c);
    if (doneDetailSubs.length) {
      const dKey = "detail:" + t.id;
      const showDone = this.expandedDoneSubs.has(dKey);
      const tog = body.createDiv("sx-sub-done-toggle sx-sub-done-detail");
      setIcon(tog.createSpan("sx-done-chev"), showDone ? "chevron-down" : "chevron-right");
      tog.createSpan().setText(`已完成子任务 (${doneDetailSubs.length})`);
      tog.addEventListener("click", () => {
        if (this.expandedDoneSubs.has(dKey)) this.expandedDoneSubs.delete(dKey);
        else this.expandedDoneSubs.add(dKey);
        this.render();
      });
      if (showDone) {
        for (const c of doneDetailSubs) renderDetailSub(c);
      }
    }

    const addSubBox = body.createDiv("sx-quickadd-box sx-sub-add-box");
    setIcon(addSubBox.createSpan("sx-quickadd-ic"), "plus");
    const addSub = addSubBox.createEl("input", { cls: "sx-sub-add", type: "text", placeholder: "" });
    addSub.addEventListener("keydown", (ev) => {
      void (async () => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter" && addSub.value.trim()) {
        ev.preventDefault();
        this.focusSubtaskInput = true;
        await this.store.addTask(list.name, addSub.value.trim(), t.id);
        addSub.value = "";
      }
    
      })();
    });


    // 任务计时模块：由顶栏「Time Tracking」按钮触发，或存在历史计时记录/固定目标时自动展开
    if (hasTimerActive) {
      const timerCard = body.createDiv("sx-detail-timer-card" + (isDetailTiming ? " is-running" : ""));

      // Row 1: 极简头部「任务计时」+ 近7天统计入口 + 轻收起关闭按钮
      const timerHead = timerCard.createDiv("sx-detail-timer-head");
      const headLeft = timerHead.createDiv("sx-timer-toggle-left");
      headLeft.createSpan("sx-detail-timer-title").setText("Time Tracking");
      if (isLongTermTask) {
        headLeft.createSpan("sx-timer-longterm-tag").setText("长期");
      }

      const headRight = timerHead.createDiv("sx-detail-timer-head-r");
      const nowD7 = parseDateOrToday(today());
      let task7dSec = 0;
      for (let i = 0; i < 7; i++) {
        task7dSec += this.store.getTaskLoggedSeconds(fmtDate(addDays(nowD7, -i)), list.name, t.title);
      }
      const statLink = headRight.createEl("button", {
        cls: "sx-detail-timer-7d",
        text: `近7天 ${fmtMinutesHuman(task7dSec)} ›`,
        title: "查看计时统计",
      });
      statLink.addEventListener("click", () => {
        this.section = "timer";
        this.selectedId = null;
        this.render();
      });

      const closeBtn = headRight.createEl("button", {
        cls: "sx-detail-timer-close",
        title: "关闭此任务的计时",
      });
      setIcon(closeBtn, "x");
      closeBtn.addEventListener("click", () => {
        void (async () => {
          if (isDetailTiming) await this.store.pauseTimer(false);
          await this.store.update(t.id, { timerEnabled: false, targetMinutes: null });
        })();
      });

      // Row 2: 极简柔和表盘（左侧等宽读数 + 右侧柔和胶囊启停）
      const hero = timerCard.createDiv("sx-detail-timer-hero");
      const clockWrap = hero.createDiv("sx-detail-timer-clock-wrap");
      const clockMain = clockWrap.createDiv("sx-detail-timer-clock" + (isDetailTiming ? " is-running" : ""));
      if (isDetailTiming) clockMain.dataset.timerLive = "detail";
      clockMain.setText(fmtDuration(detailTodaySec));
      const clockSub = clockWrap.createDiv("sx-detail-timer-sub");
      if (t.targetMinutes && t.targetMinutes > 0) {
        const pct = Math.min(100, Math.round((detailTodaySec / (t.targetMinutes * 60)) * 100));
        clockSub.setText(`今日已专注 · 目标 ${fmtTargetMinutes(t.targetMinutes)} (${pct}%)`);
      } else {
        clockSub.setText("今日已专注");
      }

      const playPauseBtn = hero.createEl("button", {
        cls: "sx-detail-timer-btn" + (isDetailTiming ? " is-running" : ""),
        text: isDetailTiming ? "⏸ 暂停" : (detailTodaySec > 0 ? "▶ 继续" : "▶ 开始"),
      });
      playPauseBtn.addEventListener("click", () => {
        void this.store.toggleTimer(t.id);
      });

      // 极细 3px 柔和进度条
      if (t.targetMinutes && t.targetMinutes > 0) {
        const pct = Math.min(100, Math.round((detailTodaySec / (t.targetMinutes * 60)) * 100));
        const prog = timerCard.createDiv("sx-timer-prog-track");
        const fill = prog.createDiv("sx-timer-prog-fill" + (pct >= 100 ? " is-hit" : ""));
        fill.style.width = `${pct}%`;
      }

      // Row 3: 单行清爽的每日固定目标选择
      const tgtRow = timerCard.createDiv("sx-detail-timer-target-row");
      tgtRow.createSpan("sx-timer-cfg-lbl").setText(isLongTermTask ? "每日固定目标" : "每日目标");
      const tgtCtrl = tgtRow.createDiv("sx-timer-cfg-ctrl");
      const dPresets: { value: string; label: string; mins: number | null }[] = [
        { value: "0", label: "不设目标", mins: null },
        { value: "15", label: "15 分钟", mins: 15 },
        { value: "30", label: "30 分钟", mins: 30 },
        { value: "45", label: "45 分钟", mins: 45 },
        { value: "60", label: "1 小时", mins: 60 },
        { value: "90", label: "1.5 小时", mins: 90 },
        { value: "120", label: "2 小时", mins: 120 },
        { value: "180", label: "3 小时", mins: 180 },
        { value: "custom", label: "自定义…", mins: null },
      ];
      const tgtSel = tgtCtrl.createEl("select", { cls: "sx-timer-target-sel" });
      for (const opt of dPresets) {
        const elOpt = tgtSel.createEl("option", { text: opt.label });
        elOpt.value = opt.value;
      }
      const isPreset = !t.targetMinutes || dPresets.some((o) => o.mins === t.targetMinutes);
      tgtSel.value = !t.targetMinutes ? "0" : isPreset ? String(t.targetMinutes) : "custom";

      const customWrap = tgtCtrl.createDiv("sx-timer-custom-wrap" + (isPreset ? " sx-hidden" : ""));
      const customInp = customWrap.createEl("input", {
        cls: "sx-timer-custom-inp",
        type: "number",
        placeholder: "60",
        value: !isPreset && t.targetMinutes ? String(t.targetMinutes) : "",
      });
      customInp.min = "1";
      customInp.max = "1440";
      customWrap.createSpan("sx-timer-custom-unit").setText("分");

      tgtSel.addEventListener("change", () => {
        if (tgtSel.value === "custom") {
          customWrap.removeClass("sx-hidden");
          customInp.focus();
        } else {
          customWrap.addClass("sx-hidden");
          const n = Number(tgtSel.value);
          void this.store.update(t.id, { timerEnabled: true, targetMinutes: n > 0 ? n : null });
        }
      });
      customInp.addEventListener("change", () => {
        const n = Number(customInp.value);
        const nextMins = Number.isFinite(n) && n > 0 ? Math.min(1440, Math.round(n)) : null;
        void this.store.update(t.id, { timerEnabled: true, targetMinutes: nextMins });
      });
    }

    // 日期、时间与重复属性分组卡片（紧凑两行排版 + 顶栏内联快捷日期）
    const schedCard = body.createDiv("sx-detail-sec sx-prop-group sx-prop-date sx-detail-sched-compact");
    const dateHead = schedCard.createDiv("sx-detail-date-head sx-sched-head");
    const dateHeadL = dateHead.createDiv("sx-sched-head-l");
    dateHeadL.createSpan("sx-detail-label").setText("日期与重复");
    const detEffDue = effectiveDue(t, this.isAutoPostpone());
    if (t.startDate && detEffDue && t.startDate < detEffDue) {
      dateHeadL.createSpan("sx-add-span-badge").setText(`${diffDays(t.startDate, detEffDue) + 1}天`);
    }
    if (t.status === " ") {
      const base = parseDateOrToday(today());
      const quickInline = dateHead.createDiv("sx-sched-quick-inline");
      const q = (label: string, dateStr: string | null, isClear = false) =>
        quickInline.createEl("button", {
          cls: "sx-sched-qbtn" + (isClear ? " is-clear" : ""),
          text: label,
        }).addEventListener("click", () => {
          if (dateStr === null) void this.store.update(t.id, { due: null, startDate: null });
          else void this.store.postpone(t.id, dateStr);
        });
      q("今天", today());
      q("明天", fmtDate(addDays(base, 1)));
      q("周末", fmtDate(addDays(base, (6 - base.getDay() + 7) % 7 || 6)));
      q("下周", fmtDate(addDays(base, 7)));
      if (t.due || t.startDate) q("清除", null, true);
    }

    const spanRow = schedCard.createDiv("sx-detail-row sx-detail-pair");
    const startWrap = spanRow.createDiv("sx-add-field-col");
    startWrap.createSpan("sx-add-field-cap").setText("开始");
    const startInp = startWrap.createEl("input", { cls: "sx-field-date", type: "date", value: t.startDate || "", title: "开始日期（多天任务可选）" });
    startInp.addEventListener("change", () => {
      const nextStart = startInp.value || null;
      const patch: Partial<TaskNode> = { startDate: nextStart };
      if (nextStart && !t.due) patch.due = nextStart;
      void this.store.update(t.id, patch);
    });
    const dueWrap = spanRow.createDiv("sx-add-field-col");
    const isDynamicallyPostponed = this.isAutoPostpone() && t.status === " " && !!t.due && t.due < today();
    dueWrap.createSpan("sx-add-field-cap").setText(isDynamicallyPostponed ? "截止（原定）" : "截止");
    const due = dueWrap.createEl("input", { cls: "sx-field-date", type: "date", value: t.due || "", title: "截止日期" });
    due.addEventListener("change", () => void this.store.update(t.id, { due: due.value || null }));

    const metaRow = schedCard.createDiv("sx-detail-row sx-detail-pair");
    const timeWrap = metaRow.createDiv("sx-add-field-col");
    timeWrap.createSpan("sx-add-field-cap").setText("时间");
    const time = timeWrap.createEl("input", { cls: "sx-field-date", type: "time", value: t.time || "", title: "具体时间（可选）" });
    time.addEventListener("change", () => void this.store.update(t.id, { time: time.value || null }));

    const repWrap = metaRow.createDiv("sx-add-field-col");
    repWrap.createSpan("sx-add-field-cap").setText("重复");
    const rep = repWrap.createEl("select", { cls: "sx-field-repeat" });
    const options = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of options) {
      const opt = rep.createEl("option", { text: o ? humanRepeat(o) : "不重复" });
      opt.value = o;
    }
    if (t.repeat && !options.includes(t.repeat)) {
      const opt = rep.createEl("option", { text: humanRepeat(t.repeat) });
      opt.value = t.repeat;
    }
    rep.value = t.repeat || "";
    rep.addEventListener("change", () => void this.store.update(t.id, { repeat: rep.value || null }));

    // 优先级：与「新建事项」弹窗统一的四象限彩色胶囊
    const priHead = body.createDiv("sx-detail-date-head");
    priHead.createSpan("sx-detail-label").setText("优先级");
    const detailOd = effectivePostponed(t);
    if (detailOd > 0) priHead.createSpan("sx-detail-od-badge").setText(`顺延 ${detailOd} 天`);
    const priPills = body.createDiv("sx-detail-pri-pills");
    const priOpts = [
      { label: "重要且紧急", imp: true, urg: true, cls: "is-q1" },
      { label: "重要", imp: true, urg: false, cls: "is-q2" },
      { label: "紧急", imp: false, urg: true, cls: "is-q3" },
      { label: "普通", imp: false, urg: false, cls: "is-q4" },
    ];
    for (const o of priOpts) {
      const active = t.important === o.imp && t.urgent === o.urg;
      const b = priPills.createEl("button", { cls: `sx-add-pill sx-pri-pill ${o.cls}` + (active ? " is-on" : "") });
      b.createSpan("sx-pri-dot");
      b.createSpan().setText(o.label);
      b.addEventListener("click", () => {
        if (!active) void this.store.update(t.id, { important: o.imp, urgent: o.urg });
      });
    }

    // 标签区（柔和浅青底）
    body.createDiv("sx-detail-label").setText("标签");
    const tagRow = body.createDiv("sx-detail-tags sx-field-tag-box");
    for (const tg of t.tags || []) {
      const pill = tagRow.createSpan("sx-detail-tag-pill");
      pill.createSpan().setText("#" + tg);
      const rm = pill.createSpan("sx-tag-rm");
      rm.setText("×");
      rm.addEventListener("click", () => {
        void this.store.update(t.id, { tags: (t.tags || []).filter((x) => x !== tg) });
      });
    }
    const tagInput = tagRow.createEl("input", { cls: "sx-tag-input", type: "text", placeholder: "+ 标签" });
    tagInput.addEventListener("keydown", (ev) => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        const clean = tagInput.value.trim().replace(/^#+/, "").replace(/\s+/g, "");
        if (clean && !(t.tags || []).includes(clean)) {
          void this.store.update(t.id, { tags: [...(t.tags || []), clean] });
        }
        tagInput.value = "";
      }
    });

    const btns = el.createDiv("sx-detail-btns");
    const doneBtn = btns.createEl("button", {
      cls: t.status === " " ? "sx-detail-done-btn is-complete" : "sx-detail-done-btn is-reopen",
    });
    const doneIc = doneBtn.createSpan("sx-detail-done-ic");
    setIcon(doneIc, t.status === " " ? "check" : "rotate-ccw");
    doneBtn.createSpan().setText(t.status === " " ? "完成" : "重新打开");
    doneBtn.addEventListener("click", () => void this.store.toggle(t.id));

    const subActs = btns.createDiv("sx-detail-sub-acts");
    if (t.status === " ") {
      const failBtn = subActs.createEl("button", {
        cls: "sx-detail-ghost-btn",
        text: "失败",
        title: "标记为失败",
      });
      failBtn.addEventListener("click", () => void this.store.toggle(t.id, true));
    }
    const openBtn = subActs.createEl("button", {
      cls: "sx-detail-icon-act",
      title: "打开源文件",
    });
    openBtn.setAttribute("aria-label", "打开文件");
    setIcon(openBtn, "file-text");
    openBtn.addEventListener("click", () => this.openFile(list.path));

    const delBtn = subActs.createEl("button", {
      cls: "sx-detail-icon-act is-danger",
      title: "删除任务",
    });
    delBtn.setAttribute("aria-label", "删除");
    setIcon(delBtn, "trash-2");
    delBtn.addEventListener("click", () => {
      void (async () => {
        await this.store.remove(t.id);
        this.selectedId = null;
        this.render();
        new Notice("已删除");
      })();
    });
  }

  private openFile(path: string) {
    if (!path) return;
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) void this.app.workspace.getLeaf(false).openFile(f);
  }

  private promptNewList() {
    new TextPromptModal(this.app, {
      title: "新建清单",
      onSubmit: async (name) => {
        if (this.store.list(name)) {
          new Notice(`已存在清单「${name}」`);
          return;
        }
        await this.store.addList(name);
        new Notice(`已创建「${name}」`);
      },
    }).open();
  }

  private promptRenameList(oldName: string) {
    new TextPromptModal(this.app, {
      title: `重命名「${oldName}」`,
      initial: oldName,
      onSubmit: async (name) => {
        if (name === oldName) return;
        if (this.store.list(name)) {
          new Notice(`已存在清单「${name}」`);
          return;
        }
        await this.store.renameList(oldName, name);
        if (this.activeListName === oldName) this.activeListName = name;
        if (this.quadListFilter === oldName) this.quadListFilter = name;
        if (this.lastAddList === oldName) this.lastAddList = name;
        new Notice(`已重命名为「${name}」`);
      },
    }).open();
  }
}
