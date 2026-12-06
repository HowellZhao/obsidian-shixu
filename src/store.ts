// 数据层：Markdown ↔ 任务树，所有写入都是整文件替换
import { App, Events, TFile, normalizePath } from "obsidian";
import { nextOccurrence, parseSmartInput, today, overdueDays } from "./dates";

export type TaskStatus = " " | "x" | "-";

export interface TaskNode {
  title: string;
  status: TaskStatus;
  due: string | null;
  time: string | null;
  repeat: string | null;
  important: boolean;
  urgent: boolean;
  completedAt: string | null;
  /** 累计顺延天数（自动顺延后保留“已顺延 N 天”的历史） */
  postponed: number;
  note: string[];
  children: TaskNode[];
  id: string; // 运行时：文件内前序遍历序号
}

export interface ListInfo {
  name: string;
  path: string;
  tasks: TaskNode[];
}

const FIELD_RE = /\[(重要|紧急)::\s*(是|true|yes|1)\]/g;
const POSTPONE_RE = /\[顺延::\s*(\d+)\]/;
const EMOJI_FIELDS = ["📅", "⏰", "🔁", "✅", "❌"];

function blankNode(): TaskNode {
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
    note: [],
    children: [],
    id: "",
  };
}

/** 解析 `- [ ] 标题 📅 2026-12-05 ⏰ 09:30 🔁 every month [重要::是] ✅ 2026-12-05` */
export function parseTaskLine(line: string): TaskNode | null {
  const m = /^(\s*)-\s?(?:\[([ xX-])\]\s?)?(.*)$/.exec(line);
  if (!m) return null;
  const node = blankNode();
  const st = m[2] || " ";
  node.status = st === "x" || st === "X" ? "x" : st === "-" ? "-" : " ";
  let rest = m[3];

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
  const rm = /🔁\s*([^📅⏰✅❌]+)/.exec(rest);
  if (rm) {
    node.repeat = rm[1].trim();
    rest = rest.replace(rm[0], "");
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
  node.title = rest.replace(/\s+/g, " ").trim();
  return node;
}

export function serializeTask(t: TaskNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  let s = `${pad}- [${t.status}] ${t.title}`;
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

/** 把 Markdown 文本解析为任务树；非任务行忽略，缩进 > 行归为上一个任务的备注。id = 前缀 + 文件内序号，保证跨清单唯一 */
export function parseMarkdown(text: string, idPrefix = ""): TaskNode[] {
  const roots: TaskNode[] = [];
  const stack: { node: TaskNode; indent: number }[] = [];
  let last: { node: TaskNode; indent: number } | null = null;
  let counter = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      last = null;
      continue;
    }
    const indent = rawLine.match(/^\s*/)![0].length;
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
    void counter++;
  }
  // 分配运行时 id
  let i = 0;
  const walk = (n: TaskNode) => {
    n.id = idPrefix + i++;
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return roots;
}

export function serializeTasks(tasks: TaskNode[]): string {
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

export interface ShixuSettings {
  folder: string;
  memoFolder: string;
  hideDone: boolean;
  /** 按视图记住“隐藏已完成”：tasks 清单类 / plan 日周 / month 月历 */
  hideDoneByView: { tasks: boolean; plan: boolean; month: boolean };
  /** 事项排序：smart = 重要紧急程度优先、再到期时间；time = 到期时间优先、再重要紧急程度 */
  sortMode: "smart" | "time";
  /** 到期未完成的事项自动顺延到今天（保留下来的顺延天数记录在 [顺延::N]） */
  autoPostpone: boolean;
  listOrder: string[];
  listColors: Record<string, string>;
}

export const DEFAULT_LIST_ORDER = ["项目", "事业", "passion项目", "精进", "desert", "free", "投资计划", "家庭生活"];
export const DEFAULT_SETTINGS: ShixuSettings = {
  folder: "时序/事项",
  memoFolder: "时序/备忘录",
  hideDone: false,
  hideDoneByView: { tasks: true, plan: true, month: false },
  sortMode: "smart",
  autoPostpone: true,
  listOrder: DEFAULT_LIST_ORDER,
  listColors: {},
};

/** 重要紧急程度：3 重要且紧急 > 2 重要不紧急 > 1 紧急不重要 > 0 其它 */
export function priorityOf(t: TaskNode): number {
  return (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
}

/** 智能排序：未完成在前 → 重要紧急程度高在前 → 到期早在前（无日期最后）→ 时间在前 */
export function smartSort<T extends { task: TaskNode }>(rows: T[], mode: "smart" | "time" = "smart"): T[] {
  return [...rows].sort((a, b) => {
    const ta = a.task, tb = b.task;
    const sa = ta.status === " " ? 0 : 1, sb = tb.status === " " ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const da = ta.due || "9999-12-31", db = tb.due || "9999-12-31";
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

/** 清单配色（与时光序一致：圆圈颜色代表所属清单） */
export const PALETTE = ["green", "blue", "purple", "orange", "teal", "pink", "amber", "rose", "indigo", "cyan"];

export class TaskStore extends Events {
  lists: ListInfo[] = [];
  saveSettings: () => Promise<void> = async () => {};
  constructor(public app: App, public getSettings: () => ShixuSettings) {
    super();
  }

  /** 取清单颜色，未分配的按调色板自动分配并保存 */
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
    s.listOrder = (s.listOrder || []).filter((n) => n !== name);
    const names = this.sortLists(this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === this.folder)).map((f) => f.basename);
    const orig = names.indexOf(name);
    if (orig < 0) return;
    names.splice(orig, 1);
    let i = orig + delta;
    if (i < 0) i = 0;
    if (i >= names.length) i = names.length - 1;
    names.splice(i, 0, name);
    s.listOrder = names;
    await this.saveSettings();
    await this.load();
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
      await this.app.vault.create(normalizePath(`${path}/全部.md`), "# 全部\n\n");
    }
  }

  async load() {
    await this.ensureFolder();
    const files = this.sortLists(this.app.vault.getMarkdownFiles().filter((f) => f.parent?.path === this.folder));
    const lists: ListInfo[] = [];
    for (const f of files) {
      let text = "";
      try {
        text = await this.app.vault.read(f);
      } catch {
        continue; // 文件刚被删除/同步替换，跳过本次
      }
      const body = text.replace(/^#.*\n?/, "");
      lists.push({ name: f.basename, path: f.path, tasks: parseMarkdown(body, `${lists.length}:`) });
    }
    this.lists = lists;
    if (this.getSettings().autoPostpone !== false) await this.applyAutoPostpone();
  }

  /** 到期未完成的事项自动顺延到今天；顺延天数累计保存在 [顺延::N]，用于显示“已顺延 N 天” */
  async applyAutoPostpone() {
    const now = today();
    for (const l of this.lists) {
      let changed = false;
      walkTasks(l.tasks, (t) => {
        if (t.status === " " && t.due && t.due < now) {
          const days = overdueDays(t.due, now);
          t.postponed = (t.postponed || 0) + days;
          t.due = now;
          changed = true;
        }
      });
      if (changed) await this.persist(l);
    }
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

  private async persist(list: ListInfo) {
    const text = `# ${list.name}\n\n` + serializeTasks(list.tasks);
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file instanceof TFile) await this.app.vault.modify(file, text);
    else await this.app.vault.create(list.path, text);
    list.tasks = parseMarkdown(text.replace(/^#.*\n?/, ""), `${this.lists.indexOf(list)}:`);
    this.trigger("update");
  }

  async addList(name: string) {
    const path = normalizePath(`${this.folder}/${name}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.app.vault.create(path, `# ${name}\n\n`);
    this.colorOf(name);
    await this.load();
    this.trigger("update");
  }

  /** 重命名清单文件（清单名变化时同步颜色配置） */
  async renameList(oldName: string, newName: string) {
    const list = this.list(oldName);
    if (!list) return false;
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (!file) return false;
    const s = this.getSettings();
    if (s.listColors?.[oldName]) {
      s.listColors[newName] = s.listColors[oldName];
      delete s.listColors[oldName];
    }
    s.listOrder = (s.listOrder || []).map((n) => (n === oldName ? newName : n));
    await this.saveSettings();
    await this.app.fileManager.renameFile(file as any, normalizePath(`${this.folder}/${newName}.md`));
    const f = this.app.vault.getAbstractFileByPath(normalizePath(`${this.folder}/${newName}.md`));
    if (f instanceof TFile) await this.app.vault.modify(f, (await this.app.vault.read(f)).replace(/^#.*$/m, `# ${newName}`));
    await this.load();
    this.trigger("update");
    return true;
  }

  async addTask(listName: string, input: string, parentId?: string) {
    const list = this.list(listName);
    if (!list || !input.trim()) return;
    const p = parseSmartInput(input);
    const node: TaskNode = { ...blankNode(), title: p.title, due: p.due, time: p.time, repeat: p.repeat, important: p.important, urgent: p.urgent };
    if (parentId) {
      const parent = findTask(list.tasks, parentId);
      if (parent) parent.children.push(node);
      else list.tasks.push(node);
    } else list.tasks.push(node);
    await this.persist(list);
  }

  async update(id: string, patch: Partial<TaskNode>) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (patch.due !== undefined && patch.due !== t.due) {
      // 手动改日期：往后改记为顺延，改回今天或更早则清零
      if (patch.due && t.due && patch.due > t.due) t.postponed = (t.postponed || 0) + overdueDays(patch.due, t.due);
      else t.postponed = 0;
    }
    Object.assign(t, patch);
    await this.persist(hit.list);
  }

  /** 切换状态：待办 → 完成；完成 → 待办；可选直接标记失败 */
  async toggle(id: string, fail = false) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (t.status !== " ") {
      t.status = " ";
      t.completedAt = null;
    } else {
      t.status = fail ? "-" : "x";
      t.completedAt = today();
      // 重复事项：生成下一期
      if (!fail && t.repeat && t.due) {
        const next = nextOccurrence(t.repeat, t.due);
        if (next) {
          const copy: TaskNode = { ...blankNode(), title: t.title, due: next, time: t.time, repeat: t.repeat, important: t.important, urgent: t.urgent };
          const siblings = this.siblingsOf(hit.list.tasks, t);
          const idx = siblings.indexOf(t);
          siblings.splice(idx + 1, 0, copy);
        }
      }
    }
    await this.persist(hit.list);
  }

  private siblingsOf(tasks: TaskNode[], target: TaskNode): TaskNode[] {
    for (const t of tasks) {
      if (t === target) return tasks;
      const r = this.siblingsOf(t.children, target);
      if (r) return r;
    }
    return tasks;
  }

  async remove(id: string) {
    const hit = this.find(id);
    if (!hit) return;
    removeTask(hit.list.tasks, id);
    await this.persist(hit.list);
  }

  async postpone(id: string, dateStr: string) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (t.due && dateStr > t.due) t.postponed = (t.postponed || 0) + overdueDays(dateStr, t.due);
    else if (t.due && dateStr <= t.due) t.postponed = 0;
    t.due = dateStr;
    await this.persist(hit.list);
  }

  /** 把事项（含子任务）移动到另一个清单 */
  async moveTask(id: string, targetName: string) {
    const hit = this.find(id);
    const target = this.list(targetName);
    if (!hit || !target || target === hit.list) return;
    const detached: TaskNode[] = [];
    for (const t of hit.list.tasks) if (t.id === id) detached.push(t);
    for (const t of hit.list.tasks) {
      const i = t.children.findIndex((c) => c.id === id);
      if (i >= 0) detached.push(...t.children.splice(i, 1));
    }
    removeTask(hit.list.tasks, id);
    target.tasks.push(...detached);
    await this.persist(hit.list);
    await this.persist(target);
  }
}
