// 数据层：Markdown ↔ 任务树，稳定运行时 UID、YAML Frontmatter 无损保留、#标签、清单图标与主题色、手动拖拽排序、批量操作与撤销栈
import { App, Events, TFile, normalizePath } from "obsidian";
import { diffDays, nextOccurrence, overdueDays, parseSmartInput, today } from "./dates";

export type TaskStatus = " " | "x" | "-";
export type SortMode = "smart" | "time" | "manual";
export type BoardLayout = "list" | "kanban";

export interface TaskNode {
  title: string;
  status: TaskStatus;
  startDate: string | null;
  due: string | null;
  time: string | null;
  repeat: string | null;
  important: boolean;
  urgent: boolean;
  completedAt: string | null;
  postponed: number;
  tags: string[];
  note: string[];
  timerEnabled: boolean;
  targetMinutes: number | null;
  children: TaskNode[];
  id: string;
  syncId?: string;
}

export interface ConflictFileInfo {
  name: string;
  path: string;
}

export interface DuplicateGroupInfo {
  listName: string;
  syncId: string;
  title: string;
  count: number;
  identical: boolean;
}

export interface ListInfo {
  name: string;
  path: string;
  frontmatter: string;
  preamble: string;
  tasks: TaskNode[];
}

export interface AddTaskDefaults {
  startDate?: string | null;
  due?: string | null;
  time?: string | null;
  repeat?: string | null;
  important?: boolean;
  urgent?: boolean;
  tags?: string[];
  note?: string[];
  status?: TaskStatus;
  completedAt?: string | null;
  timerEnabled?: boolean;
  targetMinutes?: number | null;
}

interface UndoEntry {
  label: string;
  snapshots: { path: string; name: string; content: string }[];
}

const FIELD_RE = /\[(重要|紧急)::\s*(是|true|yes|1)\]/g;
const POSTPONE_RE = /\[顺延::\s*(\d+)\]/;
const SYNC_ID_RE = /<!--\s*id:([a-z0-9]{4,12})\s*-->/i;
const CONFLICT_FILE_RE = /(?:-NSConflict\d*(?:-|$)|[-_\s](?:冲突|conflict)(?:\s*\d*)?$|冲突副本|conflicted\s+copy)/i;

const SYNC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function genSyncId(): string {
  let s = "";
  for (let i = 0; i < 6; i++) {
    s += SYNC_ALPHABET[Math.floor(Math.random() * SYNC_ALPHABET.length)];
  }
  return s;
}

export function isConflictFileName(basename: string): boolean {
  return CONFLICT_FILE_RE.test(basename);
}

let _uidSeq = 1;
export function nextUid(): string {
  return `sx_${_uidSeq++}`;
}

export function blankNode(): TaskNode {
  return {
    title: "",
    status: " ",
    startDate: null,
    due: null,
    time: null,
    repeat: null,
    important: false,
    urgent: false,
    completedAt: null,
    postponed: 0,
    tags: [],
    note: [],
    timerEnabled: false,
    targetMinutes: null,
    children: [],
    id: nextUid(),
  };
}

/** 从文本顶部拆分 YAML Frontmatter 与正文 */
export function splitFrontmatter(text: string): { frontmatter: string; body: string } {
  const m = /^(---\r?\n[\s\S]*?\r?\n---\r?\n?)/.exec(text);
  if (!m) return { frontmatter: "", body: text };
  return { frontmatter: m[1], body: text.slice(m[1].length) };
}

/** 解析 `- [ ] 标题 #标签 📅 2026-12-05 ⏰ 09:30 🔁 every month [重要::是] ✅ 2026-12-05` */
export function parseTaskLine(line: string): TaskNode | null {
  const m = /^(\s*)-\s?(?:\[([ xX-])\]\s?)?(.*)$/.exec(line);
  if (!m) return null;
  const node = blankNode();
  const st = m[2] || " ";
  node.status = st === "x" || st === "X" ? "x" : st === "-" ? "-" : " ";
  let rest = m[3];

  const idm = SYNC_ID_RE.exec(rest);
  if (idm) {
    node.syncId = idm[1].toLowerCase();
    rest = rest.replace(idm[0], "");
  }

  FIELD_RE.lastIndex = 0;
  let fm: RegExpExecArray | null;
  const fields: Record<string, boolean> = {};
  while ((fm = FIELD_RE.exec(rest))) {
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

  const sm = /🛫\s*(\d{4}-\d{1,2}-\d{1,2})/.exec(rest);
  if (sm) {
    const p = sm[1].split("-");
    node.startDate = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
    rest = rest.replace(sm[0], "");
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

  const durM = /⏱️?\s*(\d+(?:\.\d+)?)\s*(h|hr|hrs|小时|m|min|mins|分钟)?\b/i.exec(rest);
  if (durM) {
    const val = Number(durM[1]);
    const unit = (durM[2] || "m").toLowerCase();
    const mins = unit === "h" || unit === "hr" || unit === "hrs" || unit === "小时"
      ? Math.round(val * 60)
      : Math.round(val);
    node.timerEnabled = true;
    if (Number.isFinite(mins) && mins > 0 && mins <= 1440) {
      node.targetMinutes = mins;
    }
    rest = rest.replace(durM[0], "");
  } else if (/⏱️?/.test(rest)) {
    node.timerEnabled = true;
    rest = rest.replace(/⏱️?/, "");
  }

  const rmStd = /🔁\s*(every\s+(?:\d+\s+)?(?:day|weekday|week|month|year)s?)\b/i.exec(rest);
  if (rmStd) {
    node.repeat = rmStd[1].trim().toLowerCase();
    rest = rest.replace(rmStd[0], "");
  } else {
    const rmFallback = /🔁\s*([^📅⏰✅❌[]+)/u.exec(rest);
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
  const tags: string[] = [];
  rest = rest.replace(/(?:^|\s)#([\u4e00-\u9fa5a-zA-Z0-9_/-]{1,24})(?=\s|$)/g, (_, tag: string) => {
    if (!tags.includes(tag)) tags.push(tag);
    return " ";
  });
  node.tags = tags;

  node.title = rest.replace(/\s+/g, " ").trim();
  return node;
}

export function serializeTask(t: TaskNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  let s = `${pad}- [${t.status}] ${t.title}`;
  if (t.tags && t.tags.length) {
    for (const tag of t.tags) s += ` #${tag}`;
  }
  if (t.startDate) s += ` 🛫 ${t.startDate}`;
  if (t.due) s += ` 📅 ${t.due}`;
  if (t.time) s += ` ⏰ ${t.time}`;
  if (t.targetMinutes && t.targetMinutes > 0) s += ` ⏱️ ${t.targetMinutes}m`;
  else if (t.timerEnabled) s += " ⏱️";
  if (t.repeat) s += ` 🔁 ${t.repeat}`;
  if (t.important) s += " [重要::是]";
  if (t.urgent) s += " [紧急::是]";
  if (t.postponed > 0) s += ` [顺延::${t.postponed}]`;
  if (t.completedAt) s += ` ${t.status === "-" ? "❌" : "✅"} ${t.completedAt}`;
  if (t.syncId) s += ` <!--id:${t.syncId}-->`;
  const lines = [s];
  for (const n of t.note) lines.push(`${pad}  > ${n}`);
  for (const c of t.children) lines.push(serializeTask(c, indent + 1));
  return lines.join("\n");
}

export function parseMarkdown(text: string, idPrefix?: string): TaskNode[] {
  const roots: TaskNode[] = [];
  const stack: { node: TaskNode; indent: number }[] = [];
  let last: { node: TaskNode; indent: number } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      last = null;
      continue;
    }
    const leadingMatch = /^[\t ]*/.exec(rawLine);
    const indent = (leadingMatch ? leadingMatch[0] : "").replace(/\t/g, "  ").length;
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
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else roots.push(node);
    stack.push({ node, indent });
    last = { node, indent };
  }

  if (idPrefix !== undefined) {
    let i = 0;
    const walk = (n: TaskNode) => {
      n.id = idPrefix + i++;
      n.children.forEach(walk);
    };
    roots.forEach(walk);
  }
  return roots;
}

export function serializeTasks(tasks: TaskNode[]): string {
  if (!tasks.length) return "";
  return tasks.map((t) => serializeTask(t)).join("\n") + "\n";
}

export function walkTasks(tasks: TaskNode[], fn: (t: TaskNode, parent: TaskNode | null) => void, parent: TaskNode | null = null) {
  for (const t of tasks) {
    fn(t, parent);
    walkTasks(t.children, fn, t);
  }
}

export function findTask(tasks: TaskNode[], id: string): TaskNode | null {
  let found: TaskNode | null = null;
  walkTasks(tasks, (t) => {
    if (t.id === id) found = t;
  });
  return found;
}

export function removeTask(tasks: TaskNode[], id: string): boolean {
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id) {
      tasks.splice(i, 1);
      return true;
    }
    if (removeTask(tasks[i].children, id)) return true;
  }
  return false;
}

export function detachTask(tasks: TaskNode[], id: string): TaskNode | null {
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id) {
      return tasks.splice(i, 1)[0];
    }
    const sub = detachTask(tasks[i].children, id);
    if (sub) return sub;
  }
  return null;
}

export function findSiblingsOf(tasks: TaskNode[], target: TaskNode): TaskNode[] | null {
  for (const t of tasks) {
    if (t === target) return tasks;
    const r = findSiblingsOf(t.children, target);
    if (r) return r;
  }
  return null;
}

export interface TimerDailyEntry {
  taskKey: string;
  title: string;
  listName: string;
  seconds: number;
  targetMinutes?: number | null;
}

export interface ActiveTimerState {
  taskId: string;
  taskKey: string;
  title: string;
  listName: string;
  targetMinutes: number | null;
  startedAt: number;
  date: string;
}

export interface ShixuSettings {
  folder: string;
  memoFolder: string;
  defaultSection: string;
  hideDone: boolean;
  hideDoneByView: { tasks: boolean; plan: boolean; month: boolean };
  sortMode: SortMode;
  autoPostpone: boolean;
  listOrder: string[];
  listColors: Record<string, string>;
  listIcons: Record<string, string>;
  boardLayout: BoardLayout;
  daySpan: 1 | 3 | 7;
  timerLogs: Record<string, TimerDailyEntry[]>;
  activeTimer: ActiveTimerState | null;
}

export const DEFAULT_LIST_ORDER = ["项目", "事业", "passion项目", "精进", "desert", "free", "投资计划", "家庭生活"];
export const DEFAULT_SETTINGS: ShixuSettings = {
  folder: "时序/事项",
  memoFolder: "时序/备忘录",
  defaultSection: "day",
  hideDone: false,
  hideDoneByView: { tasks: true, plan: true, month: false },
  sortMode: "smart",
  autoPostpone: true,
  listOrder: DEFAULT_LIST_ORDER,
  listColors: {},
  listIcons: {},
  boardLayout: "list",
  daySpan: 3,
  timerLogs: {},
  activeTimer: null,
};

/** 纯计算：获取展示层顺延天数（未完成且过期时自动累加逾期天数，不写磁盘） */
export function effectivePostponed(t: TaskNode, now = today()): number {
  const base = t.postponed || 0;
  if (t.status === " " && t.due && t.due < now) {
    return base + overdueDays(t.due, now);
  }
  return base;
}

/** 纯计算：获取展示层有效截止日期（开启 autoPostpone 且未完成过期时映射为今天，不写磁盘） */
export function effectiveDue(t: TaskNode, autoPostpone = true, now = today()): string | null {
  if (autoPostpone && t.status === " " && t.due && t.due < now) {
    return now;
  }
  return t.due;
}

/** 判断任务是否覆盖指定日期（支持单日任务、持续多天任务及展示层动态顺延） */
export function taskCoversDate(t: TaskNode, dateStr: string, autoPostpone = false, now = today()): boolean {
  const effDue = effectiveDue(t, autoPostpone, now);
  if (t.startDate && effDue && t.startDate <= effDue) {
    return dateStr >= t.startDate && dateStr <= effDue;
  }
  if (effDue) return effDue === dateStr;
  if (t.startDate) return t.startDate === dateStr;
  return false;
}

export function priorityOf(t: TaskNode): number {
  return (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
}

export function smartSort<T extends { task: TaskNode }>(
  rows: T[],
  mode: SortMode = "smart",
  autoPostpone = true,
  now = today()
): T[] {
  if (mode === "manual") {
    return [...rows].sort((a, b) => {
      const sa = a.task.status === " " ? 0 : 1;
      const sb = b.task.status === " " ? 0 : 1;
      return sa - sb;
    });
  }
  return [...rows].sort((a, b) => {
    const ta = a.task, tb = b.task;
    const sa = ta.status === " " ? 0 : 1, sb = tb.status === " " ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const da = effectiveDue(ta, autoPostpone, now) || "9999-12-31";
    const db = effectiveDue(tb, autoPostpone, now) || "9999-12-31";
    const pa = priorityOf(ta), pb = priorityOf(tb);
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
export const PALETTE = ["blue", "green", "purple", "orange", "teal", "rose", "indigo", "amber", "pink", "sky", "emerald", "slate"];

/** 16 个精选清单图标（仿时光序分类图标） */
export const LIST_ICONS: { id: string; label: string }[] = [
  { id: "folder", label: "文件夹" },
  { id: "briefcase", label: "工作" },
  { id: "rocket", label: "项目" },
  { id: "target", label: "目标" },
  { id: "book-open", label: "学习" },
  { id: "home", label: "家庭" },
  { id: "trending-up", label: "投资" },
  { id: "flame", label: "热爱" },
  { id: "heart", label: "健康" },
  { id: "star", label: "收藏" },
  { id: "compass", label: "探索" },
  { id: "zap", label: "灵感" },
  { id: "coffee", label: "生活" },
  { id: "globe", label: "出行" },
  { id: "award", label: "成就" },
  { id: "layers", label: "通用" },
];

const FAKE_REPEAT_NAMES = new Set(["每天", "工作日", "每个工作日", "每周", "每月", "每年", "自定义"]);

export class TaskStore extends Events {
  lists: ListInfo[] = [];
  conflictFiles: ConflictFileInfo[] = [];
  duplicateGroups: DuplicateGroupInfo[] = [];
  saveSettings: () => Promise<void> = async () => {};
  private undoStack: UndoEntry[] = [];
  private selfWriteTimestamps = new Map<string, number>();

  constructor(public app: App, public getSettings: () => ShixuSettings) {
    super();
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get lastUndoLabel(): string {
    return this.undoStack.length ? this.undoStack[this.undoStack.length - 1].label : "";
  }

  allTags(): { tag: string; count: number }[] {
    const openMap = new Map<string, number>();
    const allSet = new Set<string>();
    for (const l of this.lists) {
      walkTasks(l.tasks, (t) => {
        for (const tag of t.tags || []) {
          allSet.add(tag);
          if (t.status === " ") openMap.set(tag, (openMap.get(tag) || 0) + 1);
        }
      });
    }
    return [...allSet]
      .map((tag) => ({ tag, count: openMap.get(tag) || 0 }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh"));
  }

  isSelfWrite(path: string): boolean {
    const ts = this.selfWriteTimestamps.get(normalizePath(path));
    if (!ts) return false;
    if (Date.now() - ts < 1200) return true;
    this.selfWriteTimestamps.delete(normalizePath(path));
    return false;
  }

  private markSelfWrite(path: string) {
    this.selfWriteTimestamps.set(normalizePath(path), Date.now());
  }

  private formatListFile(list: ListInfo): string {
    const pre = list.preamble ? list.preamble.trimEnd() + "\n\n" : "";
    return `${list.frontmatter}# ${list.name}\n\n${pre}` + serializeTasks(list.tasks);
  }

  private pushUndo(label: string, lists: ListInfo[]) {
    const unique = [...new Set(lists)];
    const snapshots = unique.map((l) => ({
      path: l.path,
      name: l.name,
      content: this.formatListFile(l),
    }));
    this.undoStack.push({ label, snapshots });
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  async undo(): Promise<string | null> {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    for (const snap of entry.snapshots) {
      this.markSelfWrite(snap.path);
      const file = this.app.vault.getAbstractFileByPath(snap.path);
      if (file instanceof TFile) await this.app.vault.modify(file, snap.content);
      else await this.app.vault.create(snap.path, snap.content);
    }
    await this.load(false);
    this.trigger("update");
    return entry.label;
  }

  colorOf(name: string): string {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    if (!s.listColors[name]) {
      const used = new Set(Object.values(s.listColors));
      s.listColors[name] = PALETTE.find((c) => !used.has(c)) || PALETTE[Object.keys(s.listColors).length % PALETTE.length];
      void this.saveSettings();
    }
    return s.listColors[name];
  }

  iconOf(name: string): string {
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

  async setListAppearance(name: string, color: string, icon: string) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    if (!s.listIcons) s.listIcons = {};
    s.listColors[name] = color;
    s.listIcons[name] = icon;
    await this.saveSettings();
    this.trigger("update");
  }

  async setListColor(name: string, color: string) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    s.listColors[name] = color;
    await this.saveSettings();
    this.trigger("update");
  }

  private sortLists(files: TFile[]): TFile[] {
    const order = this.getSettings().listOrder || [];
    const idx = (n: string) => {
      const i = order.indexOf(n);
      return i < 0 ? 1000 : i;
    };
    return [...files].sort((a, b) => idx(a.basename) - idx(b.basename) || a.basename.localeCompare(b.basename, "zh"));
  }

  async moveList(name: string, delta: number) {
    const s = this.getSettings();
    const names = this.sortLists(
      this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === this.folder && !isConflictFileName(f.basename))
    ).map((f) => f.basename);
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

  async reorderList(fromName: string, toName: string) {
    if (fromName === toName) return;
    const s = this.getSettings();
    const names = this.sortLists(
      this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === this.folder && !isConflictFileName(f.basename))
    ).map((f) => f.basename);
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

  get folder(): string {
    return normalizePath(this.getSettings().folder || DEFAULT_SETTINGS.folder);
  }

  get memoFolder(): string {
    return normalizePath(this.getSettings().memoFolder || DEFAULT_SETTINGS.memoFolder);
  }


  private async ensureFolder() {
    const path = this.folder;
    if (!(await this.app.vault.adapter.exists(path))) {
      await this.app.vault.createFolder(path).catch(() => {});
    }
    const files = this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === path);
    if (files.length === 0) {
      const initPath = normalizePath(`${path}/收件箱.md`);
      this.markSelfWrite(initPath);
      await this.app.vault.create(initPath, "# 收件箱\n\n");
    }
  }

  async load(_runAutoPostpone = false) {
    await this.ensureFolder();
    const allFolderFiles = this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === this.folder);
    const conflictFiles: ConflictFileInfo[] = [];
    const normalFiles: TFile[] = [];
    for (const f of allFolderFiles) {
      if (isConflictFileName(f.basename)) {
        conflictFiles.push({ name: f.basename, path: f.path });
      } else {
        normalFiles.push(f);
      }
    }
    this.conflictFiles = conflictFiles;

    const files = this.sortLists(normalFiles);
    const oldIdBySync = new Map<string, string>();
    const oldIdBySig = new Map<string, string>();
    for (const l of this.lists) {
      walkTasks(l.tasks, (t) => {
        if (t.syncId) {
          const sk = `${l.name}|${t.syncId}`;
          if (!oldIdBySync.has(sk)) oldIdBySync.set(sk, t.id);
        }
        const sig = `${l.name}|${t.title}|${t.due || ""}|${t.status}`;
        if (!oldIdBySig.has(sig)) oldIdBySig.set(sig, t.id);
      });
    }

    const lists: ListInfo[] = [];
    const duplicateGroups: DuplicateGroupInfo[] = [];
    for (const f of files) {
      let text = "";
      try {
        text = await this.app.vault.read(f);
      } catch {
        continue;
      }
      const { frontmatter, body: afterFm } = splitFrontmatter(text);
      const body = afterFm.replace(/^\s*#.*\r?\n?/, "");
      // 保留首个任务行之前的普通说明/二级标题，避免插件写入时误删用户笔记
      const bodyLines = body.split(/\r?\n/);
      const firstTaskIdx = bodyLines.findIndex((ln) => /^\s*-\s?(?:\[[ xX-]\]\s?)?/.test(ln));
      const preamble = firstTaskIdx > 0 ? bodyLines.slice(0, firstTaskIdx).join("\n").trim() : firstTaskIdx < 0 ? body.trim() : "";
      const tasks = parseMarkdown(firstTaskIdx >= 0 ? bodyLines.slice(firstTaskIdx).join("\n") : "");

      // 自顶向下按层扫描同清单重复 syncId（父节点已重复时不重复统计其子树；完全一致副本内存中静默折叠，0 写入磁盘）
      const listDups = this.scanDuplicatesInTree(f.basename, tasks, true);
      duplicateGroups.push(...listDups);

      walkTasks(tasks, (t) => {
        if (t.syncId) {
          const sk = `${f.basename}|${t.syncId}`;
          const prevSync = oldIdBySync.get(sk);
          if (prevSync) {
            t.id = prevSync;
            oldIdBySync.delete(sk);
            return;
          }
        }
        const sig = `${f.basename}|${t.title}|${t.due || ""}|${t.status}`;
        const prev = oldIdBySig.get(sig);
        if (prev) {
          t.id = prev;
          oldIdBySig.delete(sig);
        }
      });
      lists.push({ name: f.basename, path: f.path, frontmatter, preamble, tasks });
    }
    this.lists = lists;
    this.duplicateGroups = duplicateGroups;

    const realNames = new Set(lists.map((l) => l.name));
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
    // v5.6: 严守启动 0 写入原则，不再在 load() 自动改写过期任务到磁盘
  }

  /** 自顶向下按层扫描重复 syncId（父节点重复时不重复统计其子树；collapseIdentical=true 时在内存中静默折叠完全一致副本） */
  private scanDuplicatesInTree(listName: string, tasks: TaskNode[], collapseIdentical: boolean): DuplicateGroupInfo[] {
    const groups: DuplicateGroupInfo[] = [];
    const scanLevel = (arr: TaskNode[]) => {
      const bySid = new Map<string, TaskNode[]>();
      for (const t of arr) {
        if (t.syncId) {
          const list = bySid.get(t.syncId) || [];
          list.push(t);
          bySid.set(t.syncId, list);
        }
      }
      const duplicatedSids = new Set<string>();
      for (const [sid, grp] of bySid) {
        if (grp.length < 2) continue;
        duplicatedSids.add(sid);
        const firstSer = serializeTask(grp[0]);
        const identical = grp.every((item) => serializeTask(item) === firstSer);
        groups.push({
          listName,
          syncId: sid,
          title: grp[0].title,
          count: grp.length,
          identical,
        });
        if (identical && collapseIdentical) {
          for (let i = 1; i < grp.length; i++) {
            const idx = arr.indexOf(grp[i]);
            if (idx >= 0) arr.splice(idx, 1);
          }
        }
      }
      for (const t of arr) {
        // 已作为重复父节点登记的，不再重复展开统计其子树，避免 1 个父任务带 N 个子任务被计成 N+1 组
        if (t.syncId && duplicatedSids.has(t.syncId)) continue;
        if (t.children.length) scanLevel(t.children);
      }
    };
    scanLevel(tasks);
    return groups;
  }

  /** 将同 syncId 的两条分裂任务智能合并为一条（显式保留 a.id，防止运行时 ID 被覆盖导致误删） */
  private mergeTwoTasks(a: TaskNode, b: TaskNode): TaskNode {
    const rank = (st: TaskStatus) => (st === "x" ? 2 : st === "-" ? 1 : 0);
    const primary = rank(b.status) > rank(a.status) ? b : a;
    const secondary = primary === a ? b : a;

    const pickLater = (x: string | null, y: string | null): string | null => {
      if (x && y) return x >= y ? x : y;
      return x || y;
    };
    const pickEarlier = (x: string | null, y: string | null): string | null => {
      if (x && y) return x <= y ? x : y;
      return x || y;
    };

    const mergedNote: string[] = [];
    for (const line of [...primary.note, ...secondary.note]) {
      if (!mergedNote.includes(line)) mergedNote.push(line);
    }
    const mergedTags = [...new Set([...(primary.tags || []), ...(secondary.tags || [])])];

    const mergedChildren: TaskNode[] = [];
    const childByKey = new Map<string, TaskNode>();
    for (const c of [...primary.children, ...secondary.children]) {
      const key = c.syncId ? `id:${c.syncId}` : `t:${c.title}`;
      const existing = childByKey.get(key);
      if (!existing) {
        childByKey.set(key, c);
        mergedChildren.push(c);
      } else {
        const mergedC = this.mergeTwoTasks(existing, c);
        const idx = mergedChildren.indexOf(existing);
        if (idx >= 0) mergedChildren[idx] = mergedC;
        childByKey.set(key, mergedC);
      }
    }

    const tgtA = primary.targetMinutes || 0;
    const tgtB = secondary.targetMinutes || 0;
    const mergedTarget = Math.max(tgtA, tgtB) > 0 ? Math.max(tgtA, tgtB) : null;

    return {
      ...primary,
      id: a.id,
      title: primary.title || secondary.title,
      startDate: pickEarlier(primary.startDate, secondary.startDate),
      due: pickLater(primary.due, secondary.due),
      time: primary.time || secondary.time,
      repeat: primary.repeat || secondary.repeat,
      important: primary.important || secondary.important,
      urgent: primary.urgent || secondary.urgent,
      completedAt: primary.status !== " " ? pickLater(primary.completedAt, secondary.completedAt) : null,
      postponed: Math.max(primary.postponed || 0, secondary.postponed || 0),
      tags: mergedTags,
      note: mergedNote,
      timerEnabled: primary.timerEnabled || secondary.timerEnabled || !!mergedTarget,
      targetMinutes: mergedTarget,
      children: mergedChildren,
      syncId: primary.syncId || secondary.syncId,
    };
  }

  /** 自顶向下按层递归合并重复 syncId，绝不操作陈旧引用、绝不误删已合并子任务 */
  private mergeDuplicatesInTree(tasks: TaskNode[]): number {
    let removed = 0;
    const mergeLevel = (arr: TaskNode[]) => {
      const seen = new Map<string, TaskNode>();
      for (let i = 0; i < arr.length; i++) {
        const cur = arr[i];
        if (!cur.syncId) continue;
        const first = seen.get(cur.syncId);
        if (!first) {
          seen.set(cur.syncId, cur);
        } else {
          const combined = this.mergeTwoTasks(first, cur);
          Object.assign(first, combined);
          arr.splice(i, 1);
          i--;
          removed++;
        }
      }
      for (const t of arr) {
        if (t.children.length) mergeLevel(t.children);
      }
    };
    mergeLevel(tasks);
    return removed;
  }

  /** 一键智能合并所有检测到的同步重复任务（基于原始磁盘文本保存撤销快照，支持完整一步撤销） */
  async mergeDuplicates(): Promise<number> {
    if (!this.duplicateGroups.length) return 0;
    const affectedNames = new Set(this.duplicateGroups.map((g) => g.listName));
    const affectedLists = this.lists.filter((l) => affectedNames.has(l.name));
    if (!affectedLists.length) return 0;

    // 先从磁盘读取真实原始内容构建撤销快照，确保即使内存中已静默折叠的副本也能精确还原
    const rawSnapshots: { path: string; name: string; content: string }[] = [];
    const rawTexts = new Map<string, string>();
    for (const l of affectedLists) {
      const file = this.app.vault.getAbstractFileByPath(l.path);
      const rawText = file instanceof TFile ? await this.app.vault.read(file) : this.formatListFile(l);
      rawTexts.set(l.path, rawText);
      rawSnapshots.push({ path: l.path, name: l.name, content: rawText });
    }
    this.undoStack.push({ label: "合并同步重复任务", snapshots: rawSnapshots });
    if (this.undoStack.length > 30) this.undoStack.shift();

    let mergedRemoved = 0;
    for (const l of affectedLists) {
      const rawText = rawTexts.get(l.path) || "";
      const { body: afterFm } = splitFrontmatter(rawText);
      const body = afterFm.replace(/^\s*#.*\r?\n?/, "");
      const bodyLines = body.split(/\r?\n/);
      const firstTaskIdx = bodyLines.findIndex((ln) => /^\s*-\s?(?:\[[ xX-]\]\s?)?/.test(ln));
      l.tasks = parseMarkdown(firstTaskIdx >= 0 ? bodyLines.slice(firstTaskIdx).join("\n") : "");

      mergedRemoved += this.mergeDuplicatesInTree(l.tasks);
      await this.persist(l, false);
    }

    await this.load(false);
    this.trigger("update");
    return mergedRemoved;
  }

  async applyAutoPostpone(): Promise<number> {
    const now = today();
    let totalCount = 0;
    for (const l of this.lists) {
      let changed = false;
      walkTasks(l.tasks, (t) => {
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

  async postponeAllOverdue(): Promise<number> {
    const now = today();
    const affected: ListInfo[] = [];
    for (const l of this.lists) {
      let has = false;
      walkTasks(l.tasks, (t) => {
        if (t.status === " " && t.due && t.due < now) has = true;
      });
      if (has) affected.push(l);
    }
    if (!affected.length) return 0;
    this.pushUndo("全部过期事项顺延到今天", affected);
    let count = 0;
    for (const l of affected) {
      walkTasks(l.tasks, (t) => {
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

  list(name: string): ListInfo | undefined {
    return this.lists.find((l) => l.name === name);
  }

  find(id: string): { list: ListInfo; task: TaskNode } | null {
    for (const l of this.lists) {
      const t = findTask(l.tasks, id);
      if (t) return { list: l, task: t };
    }
    return null;
  }

  private async persist(list: ListInfo, emit = true) {
    const text = this.formatListFile(list);
    this.markSelfWrite(list.path);
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file instanceof TFile) await this.app.vault.modify(file, text);
    else await this.app.vault.create(list.path, text);
    // 写入后同步刷新该清单的 duplicateGroups，避免内存中已折叠的完全一致副本落盘清理后横幅残留
    const remaining = this.scanDuplicatesInTree(list.name, list.tasks, false);
    this.duplicateGroups = [
      ...this.duplicateGroups.filter((g) => g.listName !== list.name),
      ...remaining,
    ];
    if (emit) this.trigger("update");
  }

  async addList(name: string): Promise<boolean> {
    const safe = name.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safe) return false;
    const path = normalizePath(`${this.folder}/${safe}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return false;
    this.markSelfWrite(path);
    await this.app.vault.create(path, `# ${safe}\n\n`);
    this.colorOf(safe);
    const s = this.getSettings();
    s.listOrder = [...(s.listOrder || []).filter((n) => n !== safe), safe];
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
    return true;
  }

  async deleteList(name: string): Promise<boolean> {
    const list = this.list(name);
    if (!list) return false;
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file) {
      this.markSelfWrite(list.path);
      await this.app.fileManager.trashFile(file);
    }
    const s = this.getSettings();
    s.listOrder = (s.listOrder || []).filter((n) => n !== name);
    if (s.listColors?.[name]) delete s.listColors[name];
    if (s.listIcons?.[name]) delete s.listIcons[name];
    await this.saveSettings();
    await this.load(false);
    this.trigger("update");
    return true;
  }

  async renameList(oldName: string, newName: string): Promise<boolean> {
    const safe = newName.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!safe || safe === oldName) return false;
    const list = this.list(oldName);
    if (!list) return false;
    const targetPath = normalizePath(`${this.folder}/${safe}.md`);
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
    s.listOrder = (s.listOrder || []).map((n) => (n === oldName ? safe : n));
    await this.saveSettings();
    this.markSelfWrite(list.path);
    this.markSelfWrite(targetPath);
    await this.app.fileManager.renameFile(file, targetPath);
    const f = this.app.vault.getAbstractFileByPath(targetPath);
    if (f instanceof TFile) {
      const content = await this.app.vault.read(f);
      await this.app.vault.modify(f, content.replace(/^#.*$/m, `# ${safe}`));
    }
    await this.load(false);
    this.trigger("update");
    return true;
  }

  async addTask(listName: string, input: string, parentId?: string, defaults?: AddTaskDefaults): Promise<string | null> {
    const list = this.list(listName);
    if (!list || !input.trim()) return null;
    const p = parseSmartInput(input);
    const mergedTags = [...new Set([...(defaults?.tags || []), ...p.tags])];
    const dueVal = p.due ?? defaults?.due ?? null;
    const startVal = defaults?.startDate || null;
    const finalStart = startVal && dueVal && startVal > dueVal ? dueVal : startVal;
    const finalDue = startVal && dueVal && startVal > dueVal ? startVal : dueVal;
    const stVal: TaskStatus = defaults?.status || " ";
    const resolvedDue = stVal === "x" && !finalDue ? today() : finalDue;
    const targetMins = p.targetMinutes ?? defaults?.targetMinutes ?? null;
    const node: TaskNode = {
      ...blankNode(),
      title: p.title,
      status: stVal,
      startDate: finalStart,
      due: resolvedDue,
      time: p.time ?? defaults?.time ?? null,
      timerEnabled: !!(defaults?.timerEnabled || (targetMins && targetMins > 0)),
      targetMinutes: targetMins && targetMins > 0 ? targetMins : null,
      repeat: p.repeat ?? defaults?.repeat ?? null,
      important: p.important || !!defaults?.important,
      urgent: p.urgent || !!defaults?.urgent,
      completedAt: stVal !== " " ? (defaults?.completedAt || resolvedDue || today()) : null,
      tags: mergedTags,
      note: defaults?.note ? [...defaults.note] : [],
      syncId: genSyncId(),
    };
    this.pushUndo(`添加「${node.title}」`, [list]);
    if (parentId) {
      const parent = findTask(list.tasks, parentId);
      if (parent) parent.children.push(node);
      else list.tasks.push(node);
    } else {
      list.tasks.push(node);
    }
    await this.persist(list);
    return node.id;
  }

  async update(id: string, patch: Partial<TaskNode>, emit = true) {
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
    if (!t.syncId) t.syncId = genSyncId();
    await this.persist(hit.list, emit);
  }

  async toggle(id: string, fail = false) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    const actionName = t.status !== " " ? `重新打开「${t.title}」` : fail ? `标记失败「${t.title}」` : `完成「${t.title}」`;
    this.pushUndo(actionName, [hit.list]);
    if (t.status !== " ") {
      t.status = " ";
      t.completedAt = null;
    } else {
      const now = today();
      if (this.isTaskTiming(t.id, hit.list.name, t.title)) {
        await this.pauseTimer(false);
      }
      if (this.getSettings().autoPostpone !== false && t.due && t.due < now) {
        t.postponed = effectivePostponed(t, now);
        t.due = now;
      }
      t.status = fail ? "-" : "x";
      t.completedAt = now;
      if (!fail && !t.due) {
        t.due = now;
      }
      if (!t.syncId) t.syncId = genSyncId();
      if (!fail && t.repeat) {
        this.spawnNextRepeatIfNeeded(hit.list, t);
      }
    }
    await this.persist(hit.list);
  }

  async remove(id: string) {
    const hit = this.find(id);
    if (!hit) return;
    this.pushUndo(`删除「${hit.task.title}」`, [hit.list]);
    removeTask(hit.list.tasks, id);
    await this.persist(hit.list);
  }

  async postpone(id: string, dateStr: string) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    this.pushUndo(`改期「${t.title}」`, [hit.list]);
    const now = today();
    if (t.due && dateStr > t.due) {
      t.postponed = (t.postponed || 0) + Math.max(0, diffDays(t.due, dateStr));
    } else if (!t.due || dateStr <= now || (t.due && dateStr <= t.due)) {
      t.postponed = 0;
    }
    t.due = dateStr;
    if (!t.syncId) t.syncId = genSyncId();
    await this.persist(hit.list);
  }

  async moveTask(id: string, targetName: string, beforeTaskId?: string | null): Promise<string | null> {
    if (beforeTaskId === id) return id;
    const hit = this.find(id);
    if (hit && beforeTaskId && findTask(hit.task.children, beforeTaskId)) return id;
    const target = this.list(targetName);
    if (!hit || !target) return null;
    if (target === hit.list && !beforeTaskId) return id;

    this.pushUndo(target === hit.list ? `调整「${hit.task.title}」顺序` : `移动「${hit.task.title}」到「${targetName}」`, [hit.list, target]);
    const detached = detachTask(hit.list.tasks, id);
    if (!detached) return null;
    if (!detached.syncId) detached.syncId = genSyncId();

    if (beforeTaskId) {
      const idx = target.tasks.findIndex((x) => x.id === beforeTaskId);
      if (idx >= 0) target.tasks.splice(idx, 0, detached);
      else target.tasks.push(detached);
    } else {
      target.tasks.push(detached);
    }

    if (hit.list !== target) await this.persist(hit.list, false);
    await this.persist(target, true);
    return detached.id;
  }

  /** 为已完成的重复事项生成下一期实例（内置防重检查，避免重开再完成时重复生成） */
  private spawnNextRepeatIfNeeded(list: ListInfo, t: TaskNode) {
    if (!t.repeat) return;
    const baseDate = t.due || today();
    const next = nextOccurrence(t.repeat, baseDate);
    if (!next) return;
    const siblings = findSiblingsOf(list.tasks, t) || list.tasks;
    const alreadyExists = siblings.some(
      (x) => x !== t && x.status === " " && x.title === t.title && x.due === next && x.repeat === t.repeat
    );
    if (alreadyExists) return;
    const cloneSub = (c: TaskNode): TaskNode => ({
      ...blankNode(),
      title: c.title,
      tags: [...(c.tags || [])],
      note: [...c.note],
      children: c.children.map(cloneSub),
    });
    const copy: TaskNode = {
      ...blankNode(),
      title: t.title,
      due: next,
      time: t.time,
      timerEnabled: t.timerEnabled || !!(t.targetMinutes && t.targetMinutes > 0),
      targetMinutes: t.targetMinutes,
      repeat: t.repeat,
      important: t.important,
      urgent: t.urgent,
      tags: [...(t.tags || [])],
      note: [...t.note],
      children: t.children.map(cloneSub),
      syncId: genSyncId(),
    };
    const idx = siblings.indexOf(t);
    if (idx >= 0) siblings.splice(idx + 1, 0, copy);
    else siblings.push(copy);
  }

  // ---------- 批量操作（全部支持一步撤销） ----------

  async batchComplete(ids: string[]) {
    const hits = ids.map((id) => this.find(id)).filter((x): x is { list: ListInfo; task: TaskNode } => !!x && x.task.status === " ");
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map((h) => h.list))];
    this.pushUndo(`批量完成 ${hits.length} 条事项`, affected);
    const now = today();
    for (const h of hits) {
      if (this.isTaskTiming(h.task.id, h.list.name, h.task.title)) {
        await this.pauseTimer(false);
      }
      if (this.getSettings().autoPostpone !== false && h.task.due && h.task.due < now) {
        h.task.postponed = effectivePostponed(h.task, now);
        h.task.due = now;
      }
      h.task.status = "x";
      h.task.completedAt = now;
      if (!h.task.due) h.task.due = now;
      if (!h.task.syncId) h.task.syncId = genSyncId();
      if (h.task.repeat) this.spawnNextRepeatIfNeeded(h.list, h.task);
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }

  async batchPostpone(ids: string[], dateStr: string) {
    const hits = ids.map((id) => this.find(id)).filter((x): x is { list: ListInfo; task: TaskNode } => !!x);
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map((h) => h.list))];
    this.pushUndo(`批量改期 ${hits.length} 条事项`, affected);
    const now = today();
    for (const h of hits) {
      const t = h.task;
      if (t.due && dateStr > t.due) t.postponed = (t.postponed || 0) + Math.max(0, diffDays(t.due, dateStr));
      else if (!t.due || dateStr <= now || (t.due && dateStr <= t.due)) t.postponed = 0;
      t.due = dateStr;
      if (!t.syncId) t.syncId = genSyncId();
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }

  async batchMove(ids: string[], targetName: string) {
    const target = this.list(targetName);
    if (!target) return 0;
    const hits = ids.map((id) => this.find(id)).filter((x): x is { list: ListInfo; task: TaskNode } => !!x && x.list !== target);
    if (!hits.length) return 0;
    const affected = [...new Set([...hits.map((h) => h.list), target])];
    this.pushUndo(`批量移动 ${hits.length} 条到「${targetName}」`, affected);
    for (const h of hits) {
      const d = detachTask(h.list.tasks, h.task.id);
      if (d) {
        if (!d.syncId) d.syncId = genSyncId();
        target.tasks.push(d);
      }
    }
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }

  async batchDelete(ids: string[]) {
    const hits = ids.map((id) => this.find(id)).filter((x): x is { list: ListInfo; task: TaskNode } => !!x);
    if (!hits.length) return 0;
    const affected = [...new Set(hits.map((h) => h.list))];
    this.pushUndo(`批量删除 ${hits.length} 条事项`, affected);
    for (const h of hits) removeTask(h.list.tasks, h.task.id);
    for (const l of affected) await this.persist(l, false);
    this.trigger("update");
    return hits.length;
  }

  // ---------- 任务计时器（开始 / 暂停 / 切换自动停止 / 按天持久化统计） ----------

  taskTimerKey(listName: string, title: string): string {
    return `${listName}::${title.trim()}`;
  }

  getActiveTimer(): ActiveTimerState | null {
    return this.getSettings().activeTimer || null;
  }

  getTimerLogs(): Record<string, TimerDailyEntry[]> {
    const st = this.getSettings();
    if (!st.timerLogs) st.timerLogs = {};
    return st.timerLogs;
  }

  isTaskTiming(taskId: string, listName?: string, title?: string): boolean {
    const act = this.getActiveTimer();
    if (!act) return false;
    if (act.taskId === taskId) return true;
    if (listName && title && act.taskKey === this.taskTimerKey(listName, title)) return true;
    return false;
  }

  getActiveElapsedSeconds(nowMs = Date.now()): number {
    const act = this.getActiveTimer();
    if (!act) return 0;
    return Math.max(0, Math.floor((nowMs - act.startedAt) / 1000));
  }

  getTaskLoggedSeconds(dateStr: string, listName: string, title: string, nowMs = Date.now()): number {
    const key = this.taskTimerKey(listName, title);
    const logs = this.getTimerLogs()[dateStr] || [];
    let total = 0;
    for (const entry of logs) {
      if (entry.taskKey === key) total += entry.seconds;
    }
    const act = this.getActiveTimer();
    if (act && act.taskKey === key && (act.date === dateStr || today() === dateStr)) {
      total += this.getActiveElapsedSeconds(nowMs);
    }
    return total;
  }

  hasTaskAnyTimerHistory(listName: string, title: string): boolean {
    const key = this.taskTimerKey(listName, title);
    const logs = this.getTimerLogs();
    for (const dateKey of Object.keys(logs)) {
      const entries = logs[dateKey];
      if (entries && entries.some((e) => e.taskKey === key && e.seconds > 0)) {
        return true;
      }
    }
    return false;
  }

  getTotalLoggedSeconds(dateStr: string, nowMs = Date.now()): number {
    const logs = this.getTimerLogs()[dateStr] || [];
    let total = 0;
    for (const entry of logs) total += entry.seconds;
    const act = this.getActiveTimer();
    if (act && (act.date === dateStr || today() === dateStr)) {
      total += this.getActiveElapsedSeconds(nowMs);
    }
    return total;
  }

  private commitSecondsToLog(dateStr: string, listName: string, title: string, seconds: number, targetMinutes: number | null) {
    if (seconds <= 0) return;
    const logs = this.getTimerLogs();
    if (!logs[dateStr]) logs[dateStr] = [];
    const key = this.taskTimerKey(listName, title);
    const existing = logs[dateStr].find((e) => e.taskKey === key);
    if (existing) {
      existing.seconds += seconds;
      existing.title = title;
      existing.listName = listName;
      if (targetMinutes && targetMinutes > 0) existing.targetMinutes = targetMinutes;
    } else {
      logs[dateStr].push({
        taskKey: key,
        title,
        listName,
        seconds,
        targetMinutes: targetMinutes && targetMinutes > 0 ? targetMinutes : null,
      });
    }
  }

  async pauseTimer(emit = true, nowMs = Date.now()): Promise<number> {
    const st = this.getSettings();
    const act = st.activeTimer;
    if (!act) return 0;
    const elapsed = Math.max(0, Math.floor((nowMs - act.startedAt) / 1000));
    const logDate = today();
    this.commitSecondsToLog(logDate, act.listName, act.title, elapsed, act.targetMinutes);
    st.activeTimer = null;
    if (this.saveSettings) await this.saveSettings();
    if (emit) this.trigger("update");
    return elapsed;
  }

  async startTimer(taskId: string, nowMs = Date.now()): Promise<boolean> {
    const hit = this.find(taskId);
    if (!hit) return false;
    const st = this.getSettings();
    const key = this.taskTimerKey(hit.list.name, hit.task.title);
    if (st.activeTimer && st.activeTimer.taskKey === key) {
      return true;
    }
    if (st.activeTimer) {
      await this.pauseTimer(false, nowMs);
    }
    st.activeTimer = {
      taskId: hit.task.id,
      taskKey: key,
      title: hit.task.title,
      listName: hit.list.name,
      targetMinutes: hit.task.targetMinutes ?? null,
      startedAt: nowMs,
      date: today(),
    };
    if (this.saveSettings) await this.saveSettings();
    this.trigger("update");
    return true;
  }

  async toggleTimer(taskId: string, nowMs = Date.now()): Promise<"started" | "paused" | "none"> {
    const hit = this.find(taskId);
    if (!hit) return "none";
    if (this.isTaskTiming(hit.task.id, hit.list.name, hit.task.title)) {
      await this.pauseTimer(true, nowMs);
      return "paused";
    }
    await this.startTimer(taskId, nowMs);
    return "started";
  }

  async addManualTimerSeconds(listName: string, title: string, seconds: number, dateStr = today(), targetMinutes: number | null = null) {
    this.commitSecondsToLog(dateStr, listName, title, Math.max(0, Math.floor(seconds)), targetMinutes);
    if (this.saveSettings) await this.saveSettings();
    this.trigger("update");
  }
}
