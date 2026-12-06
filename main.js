var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ShixuPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/store.ts
var import_obsidian = require("obsidian");

// src/dates.ts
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
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}
function today() {
  return fmtDate(/* @__PURE__ */ new Date());
}
function addDays(d, n) {
  const r = new Date(d.getTime());
  r.setDate(r.getDate() + n);
  return r;
}
var WEEKDAYS = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"];
function humanDate(dateStr, now = today()) {
  if (dateStr === now) return "\u4ECA\u5929";
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return dateStr;
  const diff = Math.round((d.getTime() - t.getTime()) / 864e5);
  if (diff === 1) return "\u660E\u5929";
  if (diff === 2) return "\u540E\u5929";
  if (diff === -1) return "\u6628\u5929";
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`;
}
function overdueDays(dateStr, now = today()) {
  if (!dateStr) return 0;
  const d = parseDate(dateStr);
  const t = parseDate(now);
  if (!d || !t) return 0;
  const diff = Math.round((t.getTime() - d.getTime()) / 864e5);
  return diff > 0 ? diff : 0;
}
var CN_NUM = { \u4E00: 1, \u4E8C: 2, \u4E09: 3, \u56DB: 4, \u4E94: 5, \u516D: 6, \u65E5: 0, \u5929: 0 };
function parseSmartInput(raw, now = today()) {
  let title = raw.trim();
  let due = null;
  let time = null;
  let repeat = null;
  let important = false;
  let urgent = false;
  const t = parseDate(now);
  const take = (re, fn) => {
    const m = re.exec(title);
    if (m) {
      fn(m);
      title = (title.slice(0, m.index) + title.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    }
  };
  take(/(?:^|\s)大后天(?=\s|$)/, () => due = fmtDate(addDays(t, 3)));
  take(/(?:^|\s)后天(?=\s|$)/, () => due = fmtDate(addDays(t, 2)));
  take(/(?:^|\s)明天(?=\s|$)/, () => due = fmtDate(addDays(t, 1)));
  take(/(?:^|\s)今天(?=\s|$)/, () => due = now);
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
  take(/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/, (m) => due = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`);
  take(/(?:^|\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$)/, (m) => {
    const d = new Date(t.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (d < addDays(t, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|$)/, (m) => time = `${pad(Number(m[1]))}:${m[2]}`);
  take(/(?:^|\s)(\d{1,2})点(半|\d{1,2})?(?=\s|$)/, (m) => {
    const h = Number(m[1]);
    time = `${pad(h)}:${m[2] === "\u534A" ? "30" : pad(Number(m[2] || 0))}`;
  });
  take(/(?:^|\s)每个?工作日(?=\s|$)/, () => repeat = "every weekday");
  take(/(?:^|\s)每个?天(?=\s|$)/, () => repeat = "every day");
  take(/(?:^|\s)每个?周(?=\s|$)/, () => repeat = "every week");
  take(/(?:^|\s)每个?月(?=\s|$)/, () => repeat = "every month");
  take(/(?:^|\s)每个?年(?=\s|$)/, () => repeat = "every year");
  take(/(?:^|\s)每(\d+)(天|周|个月|年)(?=\s|$)/, (m) => {
    const unit = { \u5929: "day", \u5468: "week", \u4E2A\u6708: "month", \u5E74: "year" }[m[2]];
    repeat = `every ${m[1]} ${unit}s`;
  });
  take(/(?:^|\s)(重要|重要且紧急)(?=\s|$)/, (m) => {
    important = true;
    if (m[1] === "\u91CD\u8981\u4E14\u7D27\u6025") urgent = true;
  });
  take(/(?:^|\s)紧急(?=\s|$)/, () => urgent = true);
  return { title: title.trim(), due, time, repeat, important, urgent };
}
function nextOccurrence(rule, from, now = today()) {
  const base = parseDate(from) || parseDate(now);
  const n = parseDate(now);
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return fmtDate(addDays(base, 1));
  const n2 = Number(m[1] || 1);
  const step = (d) => {
    switch (m[2]) {
      case "day":
        return addDays(d, n2);
      case "weekday": {
        const r2 = addDays(d, 1);
        if (r2.getDay() === 0) return addDays(r2, 1);
        if (r2.getDay() === 6) return addDays(r2, 2);
        return r2;
      }
      case "week":
        return addDays(d, 7 * n2);
      case "month": {
        const r2 = new Date(d.getTime());
        r2.setMonth(r2.getMonth() + n2);
        return r2;
      }
      case "year":
        const r = new Date(d.getTime());
        r.setFullYear(r.getFullYear() + n2);
        return r;
    }
  };
  let next = step(base);
  let guard = 0;
  while (next <= n && guard++ < 1e3) next = step(next);
  return fmtDate(next);
}
function humanRepeat(rule) {
  if (!rule) return "";
  const m = /^every\s+(?:(\d+)\s+)?(day|weekday|week|month|year)s?$/.exec(rule.trim().toLowerCase());
  if (!m) return rule;
  const n = m[1] && m[1] !== "1" ? m[1] : "";
  const unit = { day: "\u5929", weekday: "\u4E2A\u5DE5\u4F5C\u65E5", week: "\u5468", month: "\u4E2A\u6708", year: "\u5E74" }[m[2]];
  return `\u6BCF${n}${unit}`;
}

// src/store.ts
var FIELD_RE = /\[(重要|紧急)::\s*(是|true|yes|1)\]/g;
var POSTPONE_RE = /\[顺延::\s*(\d+)\]/;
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
    note: [],
    children: [],
    id: ""
  };
}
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
  node.important = !!fields["\u91CD\u8981"];
  node.urgent = !!fields["\u7D27\u6025"];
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
function serializeTask(t, indent = 0) {
  const pad2 = "  ".repeat(indent);
  let s = `${pad2}- [${t.status}] ${t.title}`;
  if (t.due) s += ` \u{1F4C5} ${t.due}`;
  if (t.time) s += ` \u23F0 ${t.time}`;
  if (t.repeat) s += ` \u{1F501} ${t.repeat}`;
  if (t.important) s += " [\u91CD\u8981::\u662F]";
  if (t.urgent) s += " [\u7D27\u6025::\u662F]";
  if (t.postponed > 0) s += ` [\u987A\u5EF6::${t.postponed}]`;
  if (t.completedAt) s += ` ${t.status === "-" ? "\u274C" : "\u2705"} ${t.completedAt}`;
  const lines = [s];
  for (const n of t.note) lines.push(`${pad2}  > ${n}`);
  for (const c of t.children) lines.push(serializeTask(c, indent + 1));
  return lines.join("\n");
}
function parseMarkdown(text, idPrefix = "") {
  const roots = [];
  const stack = [];
  let last = null;
  let counter = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      last = null;
      continue;
    }
    const indent = rawLine.match(/^\s*/)[0].length;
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
  let i = 0;
  const walk = (n) => {
    n.id = idPrefix + i++;
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return roots;
}
function serializeTasks(tasks) {
  return tasks.map((t) => serializeTask(t)).join("\n") + "\n";
}
function walkTasks(tasks, fn, parent = null) {
  for (const t of tasks) {
    fn(t, parent);
    walkTasks(t.children, fn, t);
  }
}
function findTask(tasks, id) {
  let found = null;
  walkTasks(tasks, (t) => {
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
var DEFAULT_LIST_ORDER = ["\u9879\u76EE", "\u4E8B\u4E1A", "passion\u9879\u76EE", "\u7CBE\u8FDB", "desert", "free", "\u6295\u8D44\u8BA1\u5212", "\u5BB6\u5EAD\u751F\u6D3B"];
var DEFAULT_SETTINGS = {
  folder: "\u65F6\u5E8F/\u4E8B\u9879",
  memoFolder: "\u65F6\u5E8F/\u5907\u5FD8\u5F55",
  hideDone: false,
  hideDoneByView: { tasks: true, plan: true, month: false },
  sortMode: "smart",
  autoPostpone: true,
  listOrder: DEFAULT_LIST_ORDER,
  listColors: {}
};
function priorityOf(t) {
  return (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
}
function smartSort(rows, mode = "smart") {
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
var PALETTE = ["green", "blue", "purple", "orange", "teal", "pink", "amber", "rose", "indigo", "cyan"];
var TaskStore = class extends import_obsidian.Events {
  constructor(app, getSettings) {
    super();
    this.app = app;
    this.getSettings = getSettings;
    this.lists = [];
    this.saveSettings = async () => {
    };
  }
  /** 取清单颜色，未分配的按调色板自动分配并保存 */
  colorOf(name) {
    const s = this.getSettings();
    if (!s.listColors) s.listColors = {};
    if (!s.listColors[name]) {
      const used = new Set(Object.values(s.listColors));
      s.listColors[name] = PALETTE.find((c) => !used.has(c)) || PALETTE[Object.keys(s.listColors).length % PALETTE.length];
      void this.saveSettings();
    }
    return s.listColors[name];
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
    const idx = (n) => {
      const i = order.indexOf(n);
      return i < 0 ? 1e3 : i;
    };
    return [...files].sort((a, b) => idx(a.basename) - idx(b.basename) || a.basename.localeCompare(b.basename, "zh"));
  }
  async moveList(name, delta) {
    const s = this.getSettings();
    s.listOrder = (s.listOrder || []).filter((n) => n !== name);
    const names = this.sortLists(this.app.vault.getMarkdownFiles().filter((f) => {
      var _a;
      return ((_a = f.parent) == null ? void 0 : _a.path) === this.folder;
    })).map((f) => f.basename);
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
  get folder() {
    return (0, import_obsidian.normalizePath)(this.getSettings().folder || DEFAULT_SETTINGS.folder);
  }
  get memoFolder() {
    return (0, import_obsidian.normalizePath)(this.getSettings().memoFolder || DEFAULT_SETTINGS.memoFolder);
  }
  async ensureFolder() {
    const path = this.folder;
    if (!await this.app.vault.adapter.exists(path)) {
      await this.app.vault.createFolder(path).catch(() => {
      });
    }
    const files = this.app.vault.getMarkdownFiles().filter((f) => {
      var _a;
      return ((_a = f.parent) == null ? void 0 : _a.path) === path;
    });
    if (files.length === 0) {
      await this.app.vault.create((0, import_obsidian.normalizePath)(`${path}/\u5168\u90E8.md`), "# \u5168\u90E8\n\n");
    }
  }
  async load() {
    await this.ensureFolder();
    const files = this.sortLists(this.app.vault.getMarkdownFiles().filter((f) => {
      var _a;
      return ((_a = f.parent) == null ? void 0 : _a.path) === this.folder;
    }));
    const lists = [];
    for (const f of files) {
      let text = "";
      try {
        text = await this.app.vault.read(f);
      } catch (e) {
        continue;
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
  list(name) {
    return this.lists.find((l) => l.name === name);
  }
  find(id) {
    for (const l of this.lists) {
      const t = findTask(l.tasks, id);
      if (t) return { list: l, task: t };
    }
    return null;
  }
  async persist(list) {
    const text = `# ${list.name}

` + serializeTasks(list.tasks);
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (file instanceof import_obsidian.TFile) await this.app.vault.modify(file, text);
    else await this.app.vault.create(list.path, text);
    list.tasks = parseMarkdown(text.replace(/^#.*\n?/, ""), `${this.lists.indexOf(list)}:`);
    this.trigger("update");
  }
  async addList(name) {
    const path = (0, import_obsidian.normalizePath)(`${this.folder}/${name}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.app.vault.create(path, `# ${name}

`);
    this.colorOf(name);
    await this.load();
    this.trigger("update");
  }
  /** 重命名清单文件（清单名变化时同步颜色配置） */
  async renameList(oldName, newName) {
    var _a;
    const list = this.list(oldName);
    if (!list) return false;
    const file = this.app.vault.getAbstractFileByPath(list.path);
    if (!file) return false;
    const s = this.getSettings();
    if ((_a = s.listColors) == null ? void 0 : _a[oldName]) {
      s.listColors[newName] = s.listColors[oldName];
      delete s.listColors[oldName];
    }
    s.listOrder = (s.listOrder || []).map((n) => n === oldName ? newName : n);
    await this.saveSettings();
    await this.app.fileManager.renameFile(file, (0, import_obsidian.normalizePath)(`${this.folder}/${newName}.md`));
    const f = this.app.vault.getAbstractFileByPath((0, import_obsidian.normalizePath)(`${this.folder}/${newName}.md`));
    if (f instanceof import_obsidian.TFile) await this.app.vault.modify(f, (await this.app.vault.read(f)).replace(/^#.*$/m, `# ${newName}`));
    await this.load();
    this.trigger("update");
    return true;
  }
  async addTask(listName, input, parentId) {
    const list = this.list(listName);
    if (!list || !input.trim()) return;
    const p = parseSmartInput(input);
    const node = { ...blankNode(), title: p.title, due: p.due, time: p.time, repeat: p.repeat, important: p.important, urgent: p.urgent };
    if (parentId) {
      const parent = findTask(list.tasks, parentId);
      if (parent) parent.children.push(node);
      else list.tasks.push(node);
    } else list.tasks.push(node);
    await this.persist(list);
  }
  async update(id, patch) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (patch.due !== void 0 && patch.due !== t.due) {
      if (patch.due && t.due && patch.due > t.due) t.postponed = (t.postponed || 0) + overdueDays(patch.due, t.due);
      else t.postponed = 0;
    }
    Object.assign(t, patch);
    await this.persist(hit.list);
  }
  /** 切换状态：待办 → 完成；完成 → 待办；可选直接标记失败 */
  async toggle(id, fail = false) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (t.status !== " ") {
      t.status = " ";
      t.completedAt = null;
    } else {
      t.status = fail ? "-" : "x";
      t.completedAt = today();
      if (!fail && t.repeat && t.due) {
        const next = nextOccurrence(t.repeat, t.due);
        if (next) {
          const copy = { ...blankNode(), title: t.title, due: next, time: t.time, repeat: t.repeat, important: t.important, urgent: t.urgent };
          const siblings = this.siblingsOf(hit.list.tasks, t);
          const idx = siblings.indexOf(t);
          siblings.splice(idx + 1, 0, copy);
        }
      }
    }
    await this.persist(hit.list);
  }
  siblingsOf(tasks, target) {
    for (const t of tasks) {
      if (t === target) return tasks;
      const r = this.siblingsOf(t.children, target);
      if (r) return r;
    }
    return tasks;
  }
  async remove(id) {
    const hit = this.find(id);
    if (!hit) return;
    removeTask(hit.list.tasks, id);
    await this.persist(hit.list);
  }
  async postpone(id, dateStr) {
    const hit = this.find(id);
    if (!hit) return;
    const t = hit.task;
    if (t.due && dateStr > t.due) t.postponed = (t.postponed || 0) + overdueDays(dateStr, t.due);
    else if (t.due && dateStr <= t.due) t.postponed = 0;
    t.due = dateStr;
    await this.persist(hit.list);
  }
  /** 把事项（含子任务）移动到另一个清单 */
  async moveTask(id, targetName) {
    const hit = this.find(id);
    const target = this.list(targetName);
    if (!hit || !target || target === hit.list) return;
    const detached = [];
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
};

// src/view.ts
var import_obsidian2 = require("obsidian");

// src/lunar.ts
var LUNAR_INFO = [
  19416,
  19168,
  42352,
  21717,
  53856,
  55632,
  91476,
  22176,
  39632,
  21970,
  19168,
  42422,
  42192,
  53840,
  119381,
  46400,
  54944,
  44450,
  38320,
  84343,
  18800,
  42160,
  46261,
  27216,
  27968,
  109396,
  11104,
  38256,
  21234,
  18800,
  25958,
  54432,
  59984,
  28309,
  23248,
  11104,
  100067,
  37600,
  116951,
  51536,
  54432,
  120998,
  46416,
  22176,
  107956,
  9680,
  37584,
  53938,
  43344,
  46423,
  27808,
  46416,
  86869,
  19872,
  42448,
  83315,
  21200,
  43432,
  59728,
  27296,
  44710,
  43856,
  19296,
  43748,
  42352,
  21088,
  62051,
  55632,
  23383,
  22176,
  38608,
  19925,
  19152,
  42192,
  54484,
  53840,
  54616,
  46400,
  46496,
  103846,
  38320,
  18864,
  43380,
  42160,
  45690,
  27216,
  27968,
  44870,
  43872,
  38256,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  21952,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19415,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448,
  84835,
  37744,
  18936,
  18800,
  25776,
  92326,
  59984,
  27424,
  108228,
  43744,
  41696,
  53987,
  51552,
  54615,
  54432,
  55888,
  23893,
  22176,
  42704,
  21972,
  21200,
  43448,
  43344,
  46240,
  48292,
  42674,
  44368,
  13749,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  23232,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19195,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448,
  84835,
  37744,
  18936,
  18800,
  25776,
  92326,
  59984,
  27304,
  42692,
  43744,
  37600,
  53987,
  51552,
  54615,
  54432,
  55888,
  23893,
  22176,
  42704,
  21972,
  21200,
  43448,
  43344,
  46240,
  48292,
  42674,
  44368,
  13749,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  23232,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19415,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448
];
var LUNAR_MONTHS = ["\u6B63", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u4E03", "\u516B", "\u4E5D", "\u5341", "\u51AC", "\u814A"];
var LUNAR_DAYS = ["\u521D\u4E00", "\u521D\u4E8C", "\u521D\u4E09", "\u521D\u56DB", "\u521D\u4E94", "\u521D\u516D", "\u521D\u4E03", "\u521D\u516B", "\u521D\u4E5D", "\u521D\u5341", "\u5341\u4E00", "\u5341\u4E8C", "\u5341\u4E09", "\u5341\u56DB", "\u5341\u4E94", "\u5341\u516D", "\u5341\u4E03", "\u5341\u516B", "\u5341\u4E5D", "\u4E8C\u5341", "\u5EFF\u4E00", "\u5EFF\u4E8C", "\u5EFF\u4E09", "\u5EFF\u56DB", "\u5EFF\u4E94", "\u5EFF\u516D", "\u5EFF\u4E03", "\u5EFF\u516B", "\u5EFF\u4E5D", "\u4E09\u5341"];
function leapMonth(y) {
  return LUNAR_INFO[y - 1900] & 15;
}
function leapDays(y) {
  return LUNAR_INFO[y - 1900] & 65536 ? 30 : 29;
}
function monthDays(y, m) {
  return LUNAR_INFO[y - 1900] >> 16 - m & 1 ? 30 : 29;
}
function yearDays(y) {
  let s = 348;
  for (let i = 32768; i > 8; i >>= 1) s += LUNAR_INFO[y - 1900] & i ? 1 : 0;
  return s + (leapMonth(y) ? leapDays(y) : 0);
}
function solarToLunar(date) {
  const y = date.getFullYear();
  if (y < 1901 || y > 2099) return null;
  const base = new Date(1900, 0, 31);
  let offset = Math.round((date.getTime() - base.getTime()) / 864e5);
  let ly = 1900;
  let temp = 0;
  for (; ly < 2101 && offset >= 0; ly++) {
    temp = yearDays(ly);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    ly--;
  }
  const leap = leapMonth(ly);
  let isLeap = false;
  let lm = 1;
  for (; lm < 13 && offset > 0; lm++) {
    if (leap > 0 && lm === leap + 1 && !isLeap) {
      --lm;
      isLeap = true;
      temp = leapDays(ly);
    } else {
      temp = monthDays(ly, lm);
    }
    if (isLeap && lm === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && lm === leap + 1) {
    if (isLeap) {
      isLeap = false;
    } else {
      isLeap = true;
      --lm;
    }
  }
  if (offset < 0) {
    offset += temp;
    --lm;
  }
  const ld = offset + 1;
  const monthName = (isLeap ? "\u95F0" : "") + LUNAR_MONTHS[lm - 1] + "\u6708";
  return { month: isLeap ? -lm : lm, day: ld, text: ld === 1 ? monthName : LUNAR_DAYS[ld - 1] };
}
var TERMS = ["\u5C0F\u5BD2", "\u5927\u5BD2", "\u7ACB\u6625", "\u96E8\u6C34", "\u60CA\u86F0", "\u6625\u5206", "\u6E05\u660E", "\u8C37\u96E8", "\u7ACB\u590F", "\u5C0F\u6EE1", "\u8292\u79CD", "\u590F\u81F3", "\u5C0F\u6691", "\u5927\u6691", "\u7ACB\u79CB", "\u5904\u6691", "\u767D\u9732", "\u79CB\u5206", "\u5BD2\u9732", "\u971C\u964D", "\u7ACB\u51AC", "\u5C0F\u96EA", "\u5927\u96EA", "\u51AC\u81F3"];
var TERM_INFO = [7740, 28943, 50200, 71553, 93042, 114695, 136531, 158559, 180770, 203149, 225658, 248267, 270913, 293562, 316142, 338628, 360959, 383127, 405098, 426887, 448488, 469939, 491257, 512497];
var TERM_FIX = [10, 14, 8, 0, 17, -12, 0, -24, -27, -19, -50, -58, -13, -50, -39, -48, -36, 0, 0, 0, 0, 19, 0, 0];
var TROPICAL_YEAR = 365.24219878;
var TERM_BASE = new Date(2e3, 0, 1).getTime();
var termCache = /* @__PURE__ */ new Map();
function termsOfMonth(y, m) {
  const key = `${y}-${m}`;
  let map = termCache.get(key);
  if (!map) {
    map = {};
    for (const idx of [m * 2, m * 2 + 1]) {
      const t = new Date(((y - 2e3) * TROPICAL_YEAR * 1440 + TERM_INFO[idx] + TERM_FIX[idx]) * 6e4 + TERM_BASE);
      map[t.getDate()] = TERMS[idx];
    }
    termCache.set(key, map);
  }
  return map;
}
function termOfDay(date) {
  return termsOfMonth(date.getFullYear(), date.getMonth())[date.getDate()] || "";
}
var SOLAR_FESTIVALS = {
  "1-1": "\u5143\u65E6",
  "2-14": "\u60C5\u4EBA\u8282",
  "3-8": "\u5987\u5973\u8282",
  "3-12": "\u690D\u6811\u8282",
  "4-1": "\u611A\u4EBA\u8282",
  "5-1": "\u52B3\u52A8\u8282",
  "5-4": "\u9752\u5E74\u8282",
  "6-1": "\u513F\u7AE5\u8282",
  "7-1": "\u5EFA\u515A\u8282",
  "8-1": "\u5EFA\u519B\u8282",
  "9-10": "\u6559\u5E08\u8282",
  "10-1": "\u56FD\u5E86\u8282",
  "12-24": "\u5E73\u5B89\u591C",
  "12-25": "\u5723\u8BDE\u8282"
};
var DYNAMIC_FESTIVALS = [
  [5, 2, 0, "\u6BCD\u4EB2\u8282"],
  [6, 3, 0, "\u7236\u4EB2\u8282"],
  [11, 4, 4, "\u611F\u6069\u8282"]
];
var LUNAR_FESTIVALS = {
  "1-1": "\u6625\u8282",
  "1-15": "\u5143\u5BB5\u8282",
  "2-2": "\u9F99\u62AC\u5934",
  "5-5": "\u7AEF\u5348\u8282",
  "7-7": "\u4E03\u5915\u8282",
  "7-15": "\u4E2D\u5143\u8282",
  "8-15": "\u4E2D\u79CB\u8282",
  "9-9": "\u91CD\u9633\u8282",
  "12-8": "\u814A\u516B\u8282",
  "12-23": "\u5C0F\u5E74"
};
function dynamicFestival(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  for (const [fm, week, wd, name] of DYNAMIC_FESTIVALS) {
    if (fm !== m) continue;
    const firstWd = new Date(date.getFullYear(), m - 1, 1).getDay();
    const target = 1 + (wd - firstWd + 7) % 7 + (week - 1) * 7;
    if (d === target) return name;
  }
  return "";
}
function dayLabel(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const lunar = solarToLunar(date);
  const sf = SOLAR_FESTIVALS[`${m}-${d}`] || dynamicFestival(date);
  if (sf) return sf;
  const lf = lunar && lunar.month > 0 ? LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`] : "";
  if (lf) return lf;
  if (lunar && lunar.month === 12) {
    const next = solarToLunar(new Date(date.getTime() + 864e5));
    if (next && next.month === 1 && next.day === 1) return "\u9664\u5915";
  }
  const term = termOfDay(date);
  if (term) return term;
  return lunar ? lunar.text : "";
}
function isTerm(date) {
  return !!termOfDay(date);
}
function isFestival(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if (SOLAR_FESTIVALS[`${m}-${d}`] || dynamicFestival(date)) return true;
  const lunar = solarToLunar(date);
  if (lunar && lunar.month > 0 && LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`]) return true;
  return dayLabel(date) === "\u9664\u5915";
}

// src/view.ts
var VIEW_TYPE_SHIXU = "shixu-view";
var SECTIONS = [
  { key: "list", label: "\u5168\u90E8", group: "\u4E8B\u9879" },
  { key: "quadrant", label: "\u56DB\u8C61\u9650", group: "\u4E8B\u9879" },
  { key: "schedule", label: "\u65E5\u7A0B", group: "\u4E8B\u9879" },
  { key: "undated", label: "\u6E05\u5355", group: "\u4E8B\u9879" },
  { key: "repeat", label: "\u91CD\u590D", group: "\u4E8B\u9879" },
  { key: "memo", label: "\u5907\u5FD8\u5F55", group: "\u8BB0\u5F55" },
  { key: "day", label: "\u6211\u7684\u4E00\u5929", group: "\u89C4\u5212" },
  { key: "week", label: "\u6211\u7684\u4E00\u5468", group: "\u89C4\u5212" },
  { key: "month", label: "\u6211\u7684\u4E00\u6708", group: "\u89C4\u5212" }
];
var ShixuView = class extends import_obsidian2.ItemView {
  constructor(leaf, store, saveSettings) {
    super(leaf);
    this.section = "list";
    this.query = "";
    this.selectedId = null;
    this.focusList = null;
    this.expanded = /* @__PURE__ */ new Set();
    this.monthCursor = /* @__PURE__ */ new Date();
    this.planOffset = 0;
    /**
     * 统一的快速添加条：[清单选择] [标题输入]。
     * 日/周/四象限/月历等任何位置新增的事项，都能在添加前直接选清单；写“清单名: 标题”亦可覆盖。
     */
    this.lastAddList = null;
    // ---------- 备忘录 ----------
    this.memoFolder = null;
    // null = 全部
    this.selectedMemo = null;
    this.store = store;
    this.saveSettings = saveSettings;
  }
  getViewType() {
    return VIEW_TYPE_SHIXU;
  }
  getDisplayText() {
    return "\u65F6\u5E8F";
  }
  getIcon() {
    return "calendar-check";
  }
  async onOpen() {
    this.registerEvent(this.store.on("update", () => this.render()));
    await this.store.load();
    this.render();
  }
  async onClose() {
  }
  // ---------- 渲染 ----------
  render() {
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
    if (this.focusList) {
      const cols = board.querySelectorAll(".sx-col");
      cols.forEach((c) => {
        var _a;
        if (((_a = c.querySelector(".sx-col-name")) == null ? void 0 : _a.textContent) === this.focusList) {
          const input = c.querySelector(".sx-quickadd input");
          if (input) input.focus();
        }
      });
      this.focusList = null;
    }
  }
  buildRail(el) {
    const logo = el.createDiv("sx-logo");
    (0, import_obsidian2.setIcon)(logo.createSpan("sx-logo-icon"), "calendar-check");
    logo.createSpan().setText("\u65F6\u5E8F");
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
    const add = el.createDiv("sx-rail-item sx-rail-add");
    add.setText("\uFF0B \u65B0\u5EFA\u6E05\u5355");
    add.addEventListener("click", () => this.promptNewList());
  }
  /** 左侧导航的未完成数量（与时光序一致） */
  railCount(key) {
    let n = 0;
    if (key === "list") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
        if (t.status === " ") n++;
      });
      return n;
    }
    if (key === "quadrant") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
        if (t.status === " " && (t.important || t.urgent)) n++;
      });
      return n;
    }
    if (key === "repeat") {
      for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
        if (t.status === " " && t.repeat) n++;
      });
      return n;
    }
    if (key === "memo") {
      return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(this.store.memoFolder + "/")).length;
    }
    return null;
  }
  /** 当前视图对应的“隐藏已完成”分组：tasks = 清单类视图，plan = 日/周，month = 月历 */
  hideKey() {
    if (this.section === "month") return "month";
    if (this.section === "day" || this.section === "week") return "plan";
    return "tasks";
  }
  hideDone() {
    const v = this.store.getSettings().hideDoneByView;
    return !v || v[this.hideKey()] !== false;
  }
  // ---------- 排序 ----------
  sortMode() {
    return this.store.getSettings().sortMode === "time" ? "time" : "smart";
  }
  sortRows(rows) {
    return smartSort(rows, this.sortMode());
  }
  sortLabel() {
    return this.sortMode() === "smart" ? "\u91CD\u8981\u4F18\u5148" : "\u65F6\u95F4\u4F18\u5148";
  }
  buildHeader(el) {
    const title = el.createDiv("sx-title");
    const s = SECTIONS.find((x) => x.key === this.section);
    title.setText(this.section === "memo" ? "\u5907\u5FD8\u5F55" : `${s.group} \xB7 ${s.label}`);
    const nav = el.createDiv("sx-nav");
    const navBtn = (label, fn) => {
      const b = nav.createEl("button", { cls: "sx-btn", text: label });
      b.addEventListener("click", () => {
        fn();
        this.render();
      });
    };
    if (this.section === "month") {
      const y = this.monthCursor.getFullYear();
      const m = this.monthCursor.getMonth();
      title.setText(`${y}\u5E74${m + 1}\u6708`);
      navBtn("\u2039", () => this.monthCursor = new Date(y, m - 1, 1));
      navBtn("\u672C\u6708", () => {
        const d = /* @__PURE__ */ new Date();
        this.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1);
      });
      navBtn("\u203A", () => this.monthCursor = new Date(y, m + 1, 1));
    }
    if (this.section === "day" || this.section === "week") {
      const step = this.section === "day" ? 1 : 7;
      navBtn("\u2039", () => this.planOffset -= step);
      navBtn(this.section === "day" ? "\u4ECA\u5929" : "\u672C\u5468", () => this.planOffset = 0);
      navBtn("\u203A", () => this.planOffset += step);
    }
    if (this.section === "list" || this.section === "undated" || this.section === "repeat" || this.section === "quadrant") {
      const sb = nav.createEl("button", { cls: "sx-btn sx-sort", text: "\u6392\u5E8F\uFF1A" + this.sortLabel() });
      sb.title = "\u70B9\u51FB\u5207\u6362\uFF1A\u91CD\u8981\u4F18\u5148 \u2194 \u65F6\u95F4\u4F18\u5148";
      sb.addEventListener("click", async () => {
        const st = this.store.getSettings();
        st.sortMode = this.sortMode() === "smart" ? "time" : "smart";
        await this.saveSettings();
        this.render();
      });
      const search = el.createEl("input", { cls: "sx-search", type: "search", placeholder: "\u641C\u7D22\u4E8B\u9879" });
      search.value = this.query;
      search.addEventListener("input", () => {
        this.query = search.value.trim();
        const board = this.contentEl.querySelector(".sx-board");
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
    hide.createSpan().setText("\u9690\u85CF\u5DF2\u5B8C\u6210");
  }
  // ---------- 分栏看板 ----------
  matches(t) {
    if (!this.query) return true;
    const q = this.query.toLowerCase();
    let hit = t.title.toLowerCase().includes(q) || t.note.some((n) => n.toLowerCase().includes(q));
    if (!hit) walkTasks(t.children, (c) => hit = hit || c.title.toLowerCase().includes(q));
    return hit;
  }
  visible(t, filter) {
    if (this.hideDone() && t.status !== " ") return false;
    if (filter && !filter(t) && t.children.length === 0) return false;
    return this.matches(t);
  }
  renderBoard(board, filter, groupByRepeat = false) {
    const hideDone = this.hideDone();
    const groups = [];
    if (groupByRepeat) {
      for (const key of ["\u6BCF\u5929", "\u6BCF\u5468", "\u6BCF\u6708", "\u81EA\u5B9A\u4E49"]) {
        const tasks = [];
        for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
          if (t.repeat && (!hideDone || t.status === " ")) {
            const r = humanRepeat(t.repeat);
            if (key === "\u81EA\u5B9A\u4E49" ? !["\u6BCF\u5929", "\u6BCF\u5468", "\u6BCF\u6708"].includes(r) : r === key) tasks.push(t);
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
      head.createSpan("sx-col-name").setText(g.title);
      const count = l.tasks.filter((t) => t.status === " ").length;
      head.createSpan("sx-col-count").setText(String(count));
      if (!groupByRepeat) {
        const more = head.createSpan("sx-col-more");
        (0, import_obsidian2.setIcon)(more, "ellipsis");
        more.addEventListener("click", (ev) => {
          const menu = new import_obsidian2.Menu();
          menu.addItem((m) => m.setTitle("\u91CD\u547D\u540D\u6E05\u5355").onClick(() => this.promptRenameList(l.name)));
          menu.addItem((m) => m.setTitle("\u6E05\u5355\u989C\u8272").onClick(() => this.showColorPicker(ev, l.name)));
          menu.addItem((m) => m.setTitle("\u5DE6\u79FB").onClick(() => this.store.moveList(l.name, -1)));
          menu.addItem((m) => m.setTitle("\u53F3\u79FB").onClick(() => this.store.moveList(l.name, 1)));
          menu.addItem((m) => m.setTitle("\u6253\u5F00\u6587\u4EF6").onClick(() => this.openFile(l.path)));
          menu.addItem((m) => m.setTitle("\u5220\u9664\u6E05\u5355").onClick(async () => {
            if (!window.confirm(`\u786E\u5B9A\u5220\u9664\u6E05\u5355\u300C${l.name}\u300D\u53CA\u5176 ${l.tasks.length} \u6761\u4E8B\u9879\uFF1F`)) return;
            const f = this.app.vault.getAbstractFileByPath(l.path);
            if (f) await this.app.vault.delete(f);
            await this.store.load();
            this.store.trigger("update");
          }));
          menu.showAtMouseEvent(ev);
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
      if (!any) listEl.createDiv("sx-empty").setText(this.query ? "\u65E0\u5339\u914D\u4E8B\u9879" : "\u6682\u65E0\u4E8B\u9879");
      if (!groupByRepeat) this.buildQuickAdd(col, l.name);
    }
    if (groupByRepeat) return;
    const addCol = board.createDiv("sx-col sx-col-add");
    addCol.setText("\uFF0B \u6E05\u5355");
    addCol.addEventListener("click", () => this.promptNewList());
  }
  /** 「全部」汇总列：所有清单的事项按清单颜色区分，待办优先、按日期排序 */
  buildAggregate(board) {
    const hideDone = this.hideDone();
    const items = [];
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
    head.createSpan("sx-col-name").setText("\u5168\u90E8");
    let openTotal = 0;
    for (const l of this.store.lists) walkTasks(l.tasks, (t) => {
      if (t.status === " " && this.matches(t)) openTotal++;
    });
    head.createSpan("sx-col-count").setText(String(openTotal));
    const body = col.createDiv("sx-col-body");
    if (!items.length) body.createDiv("sx-empty").setText(this.query ? "\u65E0\u5339\u914D\u4E8B\u9879" : "\u6682\u65E0\u4E8B\u9879");
    for (const it of items) this.buildTask(body, it.list, it.task);
  }
  buildQuickAdd(col, listName) {
    const wrap = col.createDiv("sx-quickadd");
    const input = wrap.createEl("input", { type: "text", placeholder: "\u8F93\u5165\u4E8B\u9879\uFF0C\u56DE\u8F66\u6DFB\u52A0\uFF08\u652F\u6301\uFF1A\u660E\u5929 / \u5468\u4E94 / \u6BCF\u6708 / \u91CD\u8981\uFF09" });
    input.addEventListener("keydown", async (ev) => {
      if (ev.key === "Enter") {
        const v = input.value.trim();
        if (!v) return;
        this.focusList = listName;
        await this.store.addTask(listName, v);
        input.value = "";
      }
    });
  }
  buildTask(parent, list, t, depth = 0) {
    const pr = (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
    const row = parent.createDiv("sx-task" + (t.status !== " " ? " is-done" : "") + (pr ? ` sx-p${pr}` : "") + (t.id === this.selectedId ? " is-selected" : ""));
    row.dataset.id = t.id;
    const line = row.createDiv("sx-task-line");
    line.style.paddingLeft = `${depth * 18}px`;
    const circle = line.createEl("button", { cls: "sx-circle c-" + this.store.colorOf(list.name) });
    circle.setText(t.status === "x" ? "\u2713" : t.status === "-" ? "\u2715" : "");
    circle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.store.toggle(t.id);
    });
    circle.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.taskMenu(ev, t, list);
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
      const parts = [];
      if (t.due) parts.push(humanDate(t.due) + (od > 0 ? ` \u5DF2\u987A\u5EF6${od}\u5929` : "") + (t.time ? ` ${t.time}` : ""));
      if (t.repeat) parts.push("\u{1F501} " + humanRepeat(t.repeat));
      meta.setText(parts.join("  "));
    } else {
      const meta = text.createDiv("sx-task-meta");
      const d = parseDate(t.completedAt);
      const wd = d ? " " + WEEKDAYS[d.getDay()] : "";
      meta.setText((t.status === "x" ? "\u5B8C\u6210 " : "\u5931\u8D25 ") + (t.completedAt ? `${t.completedAt}${wd}` : ""));
    }
    if (t.note.length) text.createDiv("sx-task-note").setText(t.note.join(" "));
    if (t.children.length) {
      const open = this.expanded.has(t.id);
      const chev = line.createEl("button", { cls: "sx-chevron" + (open ? " is-open" : "") });
      (0, import_obsidian2.setIcon)(chev, open ? "chevron-down" : "chevron-right");
      chev.title = open ? "\u6298\u53E0\u5B50\u4EFB\u52A1" : "\u5C55\u5F00\u5B50\u4EFB\u52A1";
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
  taskMenu(ev, t, list) {
    const menu = new import_obsidian2.Menu();
    menu.addItem((m) => m.setTitle(t.status === " " ? "\u5B8C\u6210" : "\u91CD\u65B0\u6253\u5F00").onClick(() => this.store.toggle(t.id)));
    if (t.status === " ") menu.addItem((m) => m.setTitle("\u6807\u8BB0\u5931\u8D25").onClick(() => this.store.toggle(t.id, true)));
    menu.addItem((m) => m.setTitle("\u987A\u5EF6\u5230\u4ECA\u5929").onClick(() => this.store.postpone(t.id, today())));
    menu.addItem((m) => m.setTitle("\u987A\u5EF6\u5230\u660E\u5929").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today()), 1)))));
    menu.addItem((m) => m.setTitle("\u987A\u5EF6\u4E00\u5468").onClick(() => this.store.postpone(t.id, fmtDate(addDays(parseDate(today()), 7)))));
    const others = this.store.lists.filter((l) => l.name !== list.name);
    if (others.length) {
      menu.addItem((m) => {
        m.setTitle("\u79FB\u52A8\u5230\u6E05\u5355");
        const sub = m.setSubmenu();
        for (const l of others) sub.addItem((s) => s.setTitle(l.name).onClick(() => this.store.moveTask(t.id, l.name)));
      });
    }
    menu.addItem((m) => m.setTitle("\u7F16\u8F91").onClick(() => {
      this.selectedId = t.id;
      this.render();
    }));
    menu.addItem((m) => m.setTitle("\u5220\u9664").onClick(async () => {
      await this.store.remove(t.id);
      if (this.selectedId === t.id) this.selectedId = null;
      new import_obsidian2.Notice("\u5DF2\u5220\u9664");
    }));
    menu.showAtMouseEvent(ev);
  }
  // ---------- 日程 / 规划：按天分卡片 ----------
  renderDays(board, days) {
    const start = addDays(parseDate(today()), this.planOffset);
    if (days === 7) start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    const hideDone = this.hideDone();
    if (days === 7) board.addClass("sx-week");
    for (let i = 0; i < days; i++) {
      const d = fmtDate(addDays(start, i));
      const isToday = d === today();
      const col = board.createDiv("sx-col sx-day" + (days === 1 ? " sx-day-single" : "") + (isToday ? " is-today" : ""));
      const head = col.createDiv("sx-col-head");
      const dateObj = parseDate(d);
      const md = `${dateObj.getMonth() + 1}\u6708${dateObj.getDate()}\u65E5`;
      head.createSpan("sx-col-name").setText(days === 1 ? `${isToday ? "\u4ECA\u5929 \xB7 " : ""}${md} ${WEEKDAYS[dateObj.getDay()]}` : `${d.slice(5)} ${WEEKDAYS[dateObj.getDay()]}`);
      const cnt = head.createSpan("sx-col-count");
      const body = col.createDiv("sx-col-body");
      let any = false;
      const rows = [];
      for (const l of this.store.lists) {
        walkTasks(l.tasks, (t) => {
          if (hideDone && t.status !== " ") return;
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
      if (!any) body.createDiv("sx-empty").setText("\u6682\u65E0\u4E8B\u9879");
      this.buildAddBar(col, { date: d });
    }
  }
  /** 解析“清单名: 标题 …”后添加；未写清单名则加到指定（或第一个）清单 */
  async smartAdd(raw, dateStr, listName, flags) {
    var _a;
    let target = listName || ((_a = this.store.lists[0]) == null ? void 0 : _a.name) || "\u5168\u90E8";
    let text = raw;
    const mm = /^([^:：]{1,20})[:：]\s*(.+)$/.exec(raw);
    if (mm && this.store.list(mm[1])) {
      target = mm[1];
      text = mm[2];
    }
    const extra = [dateStr || "", (flags == null ? void 0 : flags.important) ? "\u91CD\u8981" : "", (flags == null ? void 0 : flags.urgent) ? "\u7D27\u6025" : ""].filter(Boolean).join(" ");
    await this.store.addTask(target, extra ? `${text} ${extra}` : text);
  }
  buildAddBar(parent, opts = {}) {
    var _a;
    const bar = parent.createDiv("sx-addbar");
    const sel = bar.createEl("select", { cls: "sx-addbar-list" });
    for (const l of this.store.lists) sel.createEl("option", { value: l.name, text: l.name });
    const preferred = this.lastAddList && this.store.list(this.lastAddList) ? this.lastAddList : (_a = this.store.lists[0]) == null ? void 0 : _a.name;
    if (preferred) sel.value = preferred;
    const input = bar.createEl("input", { type: "text", placeholder: opts.placeholder || "\u6DFB\u52A0\u4E8B\u9879\uFF0C\u56DE\u8F66\u4FDD\u5B58" });
    const submit = async () => {
      var _a2;
      const v = input.value.trim();
      if (!v) return;
      this.lastAddList = sel.value;
      await this.smartAdd(v, opts.date, sel.value, opts.flags);
      input.value = "";
      (_a2 = opts.onAdded) == null ? void 0 : _a2.call(opts);
      input.focus();
    };
    input.addEventListener("keydown", (ev) => {
      const k = ev.key;
      if (k === "Enter") submit();
      if (k === "Escape") input.blur();
    });
    bar.addEventListener("mousedown", (ev) => {
      if (ev.target === bar) input.focus();
    });
    return { input, sel };
  }
  // ---------- 四象限 ----------
  renderQuadrant(board) {
    const hideDone = this.hideDone();
    const quads = [
      { title: "\u91CD\u8981\u4E14\u7D27\u6025", idx: "\u2160", cls: "q1", imp: true, urg: true, test: (t) => t.important && t.urgent },
      { title: "\u91CD\u8981\u4E0D\u7D27\u6025", idx: "\u2161", cls: "q2", imp: true, urg: false, test: (t) => t.important && !t.urgent },
      { title: "\u7D27\u6025\u4E0D\u91CD\u8981", idx: "\u2162", cls: "q3", imp: false, urg: true, test: (t) => !t.important && t.urgent },
      { title: "\u4E0D\u91CD\u8981\u4E0D\u7D27\u6025", idx: "\u2163", cls: "q4", imp: false, urg: false, test: (t) => !t.important && !t.urgent }
    ];
    const grid = board.createDiv("sx-quad-grid");
    for (const q of quads) {
      const col = grid.createDiv("sx-quad-card " + q.cls);
      const head = col.createDiv("sx-quad-head");
      head.createSpan("sx-quad-idx").setText(q.idx);
      head.createSpan("sx-quad-title").setText(q.title);
      const rows = [];
      for (const l of this.store.lists)
        walkTasks(l.tasks, (t) => {
          if ((!hideDone || t.status === " ") && q.test(t) && this.matches(t)) rows.push({ list: l, task: t });
        });
      const sorted = this.sortRows(rows);
      sorted.sort((a, b) => (a.task.status === " " ? 0 : 1) - (b.task.status === " " ? 0 : 1));
      head.createSpan("sx-col-count").setText(String(rows.filter((r) => r.task.status === " ").length));
      const body = col.createDiv("sx-quad-body");
      if (!rows.length) body.createDiv("sx-empty").setText("\u6682\u65E0\u4E8B\u9879");
      for (const r of sorted) this.buildTask(body, r.list, r.task);
      this.buildAddBar(col, { flags: { important: q.imp, urgent: q.urg }, placeholder: "\uFF0B \u6DFB\u52A0\u5230\u6B64\u8C61\u9650" });
    }
  }
  /** 月历格子里的“＋”：弹窗选择清单并输入标题 */
  promptAddToDate(ds) {
    new AddTaskModal(this.app, this.store, ds, () => this.render()).open();
  }
  // ---------- 月历 ----------
  renderMonth(board) {
    const y = this.monthCursor.getFullYear();
    const m = this.monthCursor.getMonth();
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const hideDone = this.hideDone();
    const byDay = /* @__PURE__ */ new Map();
    for (const l of this.store.lists)
      walkTasks(l.tasks, (t) => {
        if (!t.due || hideDone && t.status !== " ") return;
        if (!byDay.has(t.due)) byDay.set(t.due, []);
        byDay.get(t.due).push({ list: l, task: t });
      });
    const grid = board.createDiv("sx-month");
    for (const w of ["\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u65E5"]) grid.createDiv("sx-month-wd").setText("\u5468" + w);
    const todayStr = today();
    for (let i = 0; i < offset; i++) grid.createDiv("sx-month-cell is-blank");
    for (let d = 1; d <= days; d++) {
      const dateObj = new Date(y, m, d);
      const ds = fmtDate(dateObj);
      const cell = grid.createDiv("sx-month-cell" + (ds === todayStr ? " is-today" : ""));
      this.buildMonthCell(cell, dateObj, ds, byDay.get(ds) || []);
    }
    const trailing = 42 - offset - days;
    for (let i = 0; i < trailing; i++) grid.createDiv("sx-month-cell is-blank");
  }
  buildMonthCell(cell, dateObj, ds, rows) {
    const todayStr = today();
    const top = cell.createDiv("sx-month-top");
    const num = top.createSpan("sx-month-date");
    num.setText(String(dateObj.getDate()));
    num.addEventListener("click", () => {
      const diff = Math.round((parseDate(ds).getTime() - parseDate(todayStr).getTime()) / 864e5);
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
      it.setText((r.task.status === "x" ? "\u2713 " : r.task.status === "-" ? "\u2715 " : "") + r.task.title);
      it.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.selectedId = r.task.id;
        this.render();
      });
    }
    if (rows.length > max) {
      const more = cell.createDiv("sx-month-more");
      more.setText(`\u8FD8\u6709 ${rows.length - max} \u6761`);
      more.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const diff = Math.round((parseDate(ds).getTime() - parseDate(todayStr).getTime()) / 864e5);
        this.planOffset = diff;
        this.section = "day";
        this.render();
      });
    }
    const add = cell.createDiv("sx-month-add");
    add.setText("\uFF0B");
    add.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.promptAddToDate(ds);
    });
  }
  memoCategory(f) {
    var _a;
    const folder = this.store.memoFolder;
    return ((_a = f.parent) == null ? void 0 : _a.path) === folder ? "\u672A\u5206\u7C7B" : f.parent.name;
  }
  async renderMemo(board) {
    const folder = this.store.memoFolder;
    const files = this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(folder + "/"));
    const categories = [...new Set(files.map((f) => this.memoCategory(f)))].sort();
    const wrap = board.createDiv("sx-memo");
    const side = wrap.createDiv("sx-memo-side");
    const mk = (label, value, count) => {
      const it = side.createDiv("sx-rail-item" + (this.memoFolder === value ? " is-active" : ""));
      it.createSpan().setText(label);
      it.createSpan("sx-col-count").setText(String(count));
      it.addEventListener("click", () => {
        this.memoFolder = value;
        this.selectedMemo = null;
        this.render();
      });
    };
    mk("\u5168\u90E8", null, files.length);
    for (const c of categories) mk(c, c, files.filter((x) => this.memoCategory(x) === c).length);
    const addCat = side.createDiv("sx-rail-item sx-rail-add");
    addCat.setText("\uFF0B \u65B0\u5EFA\u5206\u7C7B");
    addCat.addEventListener(
      "click",
      () => this.promptText("\u65B0\u5206\u7C7B\u540D\u79F0", "", async (name) => {
        if (!name) return;
        await this.app.vault.createFolder((0, import_obsidian2.normalizePath)(`${folder}/${name}`)).catch(() => {
        });
        this.memoFolder = name;
        this.render();
      })
    );
    const listEl = wrap.createDiv("sx-memo-list");
    const shown = files.filter((f) => this.memoFolder === null || this.memoCategory(f) === this.memoFolder).sort((a, b) => b.stat.mtime - a.stat.mtime);
    if (!shown.length) listEl.createDiv("sx-empty").setText("\u6682\u65E0\u5907\u5FD8\u5F55");
    for (const f of shown) {
      const it = listEl.createDiv("sx-memo-item" + (this.selectedMemo === f.path ? " is-selected" : ""));
      it.createDiv("sx-memo-title").setText(f.basename);
      it.createDiv("sx-memo-meta").setText(this.memoCategory(f) + " \xB7 " + humanDate(fmtDate(new Date(f.stat.mtime))));
      it.addEventListener("click", () => {
        this.selectedMemo = f.path;
        this.render();
      });
    }
    const addBtn = listEl.createDiv("sx-memo-add");
    addBtn.setText("\uFF0B \u65B0\u5EFA\u5907\u5FD8\u5F55");
    addBtn.addEventListener("click", () => this.createMemo());
    const detail = wrap.createDiv("sx-memo-detail");
    const file = shown.find((f) => f.path === this.selectedMemo) || shown[0];
    if (!file) {
      detail.createDiv("sx-empty").setText("\u9009\u62E9\u6216\u65B0\u5EFA\u4E00\u6761\u5907\u5FD8\u5F55");
      return;
    }
    const title = detail.createEl("input", { cls: "sx-detail-title", type: "text", value: file.basename });
    title.addEventListener("change", async () => {
      const v = title.value.trim();
      if (!v || v === file.basename) {
        title.value = file.basename;
        return;
      }
      const target = (0, import_obsidian2.normalizePath)(`${file.parent.path}/${v}.md`);
      if (this.app.vault.getAbstractFileByPath(target)) {
        new import_obsidian2.Notice("\u540C\u540D\u5907\u5FD8\u5F55\u5DF2\u5B58\u5728");
        title.value = file.basename;
        return;
      }
      await this.app.fileManager.renameFile(file, target);
      this.selectedMemo = target;
      this.render();
    });
    const ta = detail.createEl("textarea", { cls: "sx-memo-content" });
    ta.value = await this.app.vault.read(file);
    let saveTimer;
    ta.addEventListener("input", () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(async () => {
        await this.app.vault.modify(file, ta.value);
        new import_obsidian2.Notice("\u5DF2\u4FDD\u5B58");
      }, 600);
    });
    const btns = detail.createDiv("sx-detail-btns");
    const others = categories.filter((c) => c !== this.memoCategory(file));
    if (others.length) {
      const sel = btns.createEl("select", { cls: "sx-btn" });
      sel.createEl("option", { text: "\u79FB\u52A8\u5230\u5206\u7C7B\u2026", value: "" });
      for (const o of others) sel.createEl("option", { value: o, text: o });
      sel.addEventListener("change", async () => {
        if (!sel.value) return;
        const dir = sel.value === "\u672A\u5206\u7C7B" ? folder : `${folder}/${sel.value}`;
        await this.app.vault.createFolder((0, import_obsidian2.normalizePath)(dir)).catch(() => {
        });
        const target = (0, import_obsidian2.normalizePath)(`${dir}/${file.name}`);
        await this.app.fileManager.renameFile(file, target);
        this.selectedMemo = target;
        this.render();
      });
    }
    btns.createEl("button", { cls: "sx-btn sx-btn-danger", text: "\u5220\u9664" }).addEventListener("click", async () => {
      if (!window.confirm(`\u5220\u9664\u5907\u5FD8\u5F55\u300C${file.basename}\u300D\uFF1F`)) return;
      await this.app.vault.delete(file);
      this.selectedMemo = null;
      this.render();
    });
    btns.createEl("button", { cls: "sx-btn", text: "\u5728\u7B14\u8BB0\u4E2D\u6253\u5F00" }).addEventListener("click", () => this.openFile(file.path));
  }
  async createMemo() {
    const folder = this.store.memoFolder;
    const dir = this.memoFolder === null || this.memoFolder === "\u672A\u5206\u7C7B" ? folder : `${folder}/${this.memoFolder}`;
    this.promptText("\u5907\u5FD8\u5F55\u6807\u9898", "", async (name) => {
      if (!name) return;
      const safe = name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
      await this.app.vault.createFolder((0, import_obsidian2.normalizePath)(dir)).catch(() => {
      });
      const f = await this.app.vault.create((0, import_obsidian2.normalizePath)(`${dir}/${safe}.md`), "");
      this.selectedMemo = f.path;
      this.render();
    });
  }
  promptText(placeholder, initial, done) {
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
    const finish = (v) => {
      if (finished) return;
      finished = true;
      modal.remove();
      done(v);
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") finish(input.value.trim());
      if (ev.key === "Escape") finish("");
    });
    input.addEventListener("blur", () => setTimeout(() => finish(input.value.trim()), 150));
  }
  // ---------- 详情面板 ----------
  buildDetail(el, list, t) {
    const close = el.createEl("button", { cls: "sx-detail-close", text: "\xD7" });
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
      const base = parseDate(today());
      const quickRow = el.createDiv("sx-detail-row sx-detail-quick");
      const q = (label, off, month = false) => quickRow.createEl("button", { cls: "sx-btn", text: label, title: "\u6539\u671F" }).addEventListener(
        "click",
        () => this.store.postpone(t.id, month ? fmtDate(new Date(base.getFullYear(), base.getMonth() + 1, base.getDate())) : fmtDate(addDays(base, off)))
      );
      q("\u4ECA\u5929", 0);
      q("\u660E\u5929", 1);
      q("\u5468\u672B", (6 - base.getDay() + 7) % 7 || 6);
      q("\u4E0B\u5468", 7);
      q("\u4E0B\u6708", 0, true);
    }
    const repeatRow = el.createDiv("sx-detail-row");
    const rep = repeatRow.createEl("select");
    const options = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of options) rep.createEl("option", { value: o, text: o ? humanRepeat(o) : "\u4E0D\u91CD\u590D" });
    if (t.repeat && !options.includes(t.repeat)) rep.createEl("option", { value: t.repeat, text: t.repeat });
    rep.value = t.repeat || "";
    rep.addEventListener("change", () => this.store.update(t.id, { repeat: rep.value || null }));
    const listRow = el.createDiv("sx-detail-row");
    listRow.createSpan("sx-detail-label-inline").setText("\u6E05\u5355");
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
    const mk = (label, key) => {
      const lab = flags.createEl("label", { cls: "sx-flag" + (t[key] ? " is-on" : "") });
      const cb = lab.createEl("input", { type: "checkbox" });
      cb.checked = t[key];
      lab.createSpan().setText(label);
      cb.addEventListener("change", () => this.store.update(t.id, { [key]: cb.checked }));
    };
    mk("\u91CD\u8981", "important");
    mk("\u7D27\u6025", "urgent");
    const note = el.createEl("textarea", { cls: "sx-detail-note", placeholder: "\u5907\u6CE8" });
    note.value = t.note.join("\n");
    note.addEventListener("change", () => this.store.update(t.id, { note: note.value.split(/\r?\n/).filter((x) => x.trim()) }));
    el.createDiv("sx-detail-label").setText("\u5B50\u4EFB\u52A1");
    for (const c of t.children) {
      const r = el.createDiv("sx-subtask");
      const cb = r.createEl("input", { type: "checkbox" });
      cb.checked = c.status !== " ";
      cb.addEventListener("change", () => this.store.toggle(c.id));
      const ti = r.createEl("input", { type: "text", value: c.title });
      ti.addEventListener("change", () => this.store.update(c.id, { title: ti.value }));
      const del = r.createEl("button", { text: "\xD7" });
      del.addEventListener("click", () => this.store.remove(c.id));
    }
    const addSub = el.createEl("input", { cls: "sx-quickadd", type: "text", placeholder: "\uFF0B \u6DFB\u52A0\u5B50\u4EFB\u52A1" });
    addSub.addEventListener("keydown", async (ev) => {
      if (ev.key === "Enter" && addSub.value.trim()) {
        await this.store.addTask(list.name, addSub.value.trim(), t.id);
        addSub.value = "";
      }
    });
    const btns = el.createDiv("sx-detail-btns");
    btns.createEl("button", { cls: "sx-btn-primary", text: t.status === " " ? "\u5B8C\u6210" : "\u91CD\u65B0\u6253\u5F00" }).addEventListener("click", () => this.store.toggle(t.id));
    if (t.status === " ") btns.createEl("button", { cls: "sx-btn", text: "\u5931\u8D25" }).addEventListener("click", () => this.store.toggle(t.id, true));
    btns.createEl("button", { cls: "sx-btn sx-btn-danger", text: "\u5220\u9664" }).addEventListener("click", async () => {
      await this.store.remove(t.id);
      this.selectedId = null;
      this.render();
    });
    btns.createEl("button", { cls: "sx-btn", text: "\u6253\u5F00\u6587\u4EF6" }).addEventListener("click", () => this.openFile(list.path));
  }
  // ---------- 辅助 ----------
  /** 清单主颜色选择器（与时光序一致：圆圈颜色代表清单） */
  showColorPicker(ev, listName) {
    const names = { green: "\u7EFF", blue: "\u84DD", purple: "\u7D2B", orange: "\u6A59", teal: "\u9752", pink: "\u7C89", amber: "\u9EC4", rose: "\u73AB\u7EA2", indigo: "\u68D5", cyan: "\u7070" };
    document.querySelectorAll(".sx-colorpop").forEach((e) => e.remove());
    const pop = document.body.createDiv("sx-colorpop");
    pop.createDiv("sx-colorpop-title").setText(`\u300C${listName}\u300D\u7684\u6E05\u5355\u989C\u8272`);
    const cur = this.store.colorOf(listName);
    for (const c of PALETTE) {
      const taken = this.store.lists.filter((l) => l.name !== listName && this.store.colorOf(l.name) === c).map((l) => l.name);
      const b = pop.createEl("button", { cls: "sx-color-dot c-" + c + (c === cur ? " is-on" : ""), title: (names[c] || c) + (taken.length ? `\uFF08\u5DF2\u88AB\u300C${taken.join("\u3001")}\u300D\u4F7F\u7528\uFF09` : "") });
      b.addEventListener("click", async () => {
        pop.remove();
        await this.store.setListColor(listName, c);
        this.render();
      });
    }
    setTimeout(() => {
      const close = (e) => {
        if (!pop.isConnected) return document.body.removeEventListener("mousedown", close);
        if (!pop.contains(e.target)) {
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
  openFile(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f) this.app.workspace.getLeaf(false).openFile(f);
  }
  promptNewList() {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "\u6E05\u5355\u540D\u79F0";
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
          new import_obsidian2.Notice(`\u5DF2\u5B58\u5728\u6E05\u5355\u300C${name}\u300D`);
          return;
        }
        await this.store.addList(name);
      }
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") done();
      if (ev.key === "Escape") modal.remove();
    });
    input.addEventListener("blur", () => setTimeout(() => modal.isConnected && modal.remove(), 200));
  }
  promptRenameList(oldName) {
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
      if (ev.key === "Enter") {
        const name = input.value.trim();
        modal.remove();
        if (name && name !== oldName) {
          const target = this.store.list(name);
          if (target) {
            new import_obsidian2.Notice(`\u5DF2\u5B58\u5728\u6E05\u5355\u300C${name}\u300D`);
            return;
          }
          await this.store.renameList(oldName, name);
        }
      }
      if (ev.key === "Escape") modal.remove();
    });
    input.addEventListener("blur", () => setTimeout(() => modal.isConnected && modal.remove(), 200));
  }
};
function barClass(t) {
  if (t.status === "x") return " is-done";
  if (t.status === "-") return " is-fail";
  if (t.urgent) return " is-urgent";
  if (t.important) return " is-important";
  return "";
}
var AddTaskModal = class extends import_obsidian2.Modal {
  constructor(app, store, dateStr, onDone) {
    super(app);
    this.store = store;
    this.dateStr = dateStr;
    this.onDone = onDone;
  }
  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-addmodal");
    this.titleEl.setText(`${this.dateStr} \u6DFB\u52A0\u4E8B\u9879`);
    const row = this.contentEl.createDiv("sx-detail-row");
    row.createSpan("sx-detail-label-inline").setText("\u6E05\u5355");
    const sel = row.createEl("select");
    for (const l of this.store.lists) sel.createEl("option", { value: l.name, text: l.name });
    const input = this.contentEl.createEl("input", { cls: "sx-addmodal-input", type: "text", placeholder: "\u4E8B\u9879\u6807\u9898\uFF08\u652F\u6301\uFF1A\u660E\u5929 / \u5468\u4E94 / \u6BCF\u6708 / \u91CD\u8981\uFF09" });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      await this.store.addTask(sel.value, `${v} ${this.dateStr}`);
      new import_obsidian2.Notice(`\u5DF2\u6DFB\u52A0\u5230\u300C${sel.value}\u300D`);
      this.close();
      this.onDone();
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") submit();
    });
    const btns = this.contentEl.createDiv("sx-detail-btns");
    btns.createEl("button", { cls: "sx-btn", text: "\u53D6\u6D88" }).addEventListener("click", () => this.close());
    btns.createEl("button", { cls: "sx-btn-primary", text: "\u6DFB\u52A0" }).addEventListener("click", submit);
    setTimeout(() => input.focus(), 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/main.ts
var import_obsidian4 = require("obsidian");
var ShixuPlugin = class extends import_obsidian3.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
  }
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();
    this.registerView(VIEW_TYPE_SHIXU, (leaf) => new ShixuView(leaf, this.store, () => this.saveSettings()));
    this.addRibbonIcon("calendar-check", "\u6253\u5F00\u65F6\u5E8F", () => this.activate());
    this.addCommand({ id: "open", name: "\u6253\u5F00\u65F6\u5E8F", callback: () => this.activate() });
    this.addCommand({ id: "quick-add", name: "\u5FEB\u901F\u6DFB\u52A0\u4E8B\u9879\u5230\u201C\u5168\u90E8\u201D", callback: () => this.quickAdd() });
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file.path.startsWith(this.store.folder)) this.store.load().then(() => this.store.trigger("update"));
      })
    );
    this.addSettingTab(new ShixuSettingTab(this.app, this));
  }
  onunload() {
  }
  async activate() {
    const { workspace } = this.app;
    let leaf = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_SHIXU);
    if (leaves.length) leaf = leaves[0];
    else {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_SHIXU, active: true });
    }
    workspace.revealLeaf(leaf);
  }
  async quickAdd() {
    var _a;
    await this.activate();
    const input = (_a = this.app.workspace.getActiveViewOfType(ShixuView)) == null ? void 0 : _a.contentEl.querySelector(".sx-quickadd input");
    input == null ? void 0 : input.focus();
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
var ShixuSettingTab = class extends import_obsidian4.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian4.Setting(containerEl).setName("\u4E8B\u9879\u6587\u4EF6\u5939").setDesc("vault \u5185\u5B58\u653E\u6E05\u5355 Markdown \u7684\u6587\u4EF6\u5939\uFF0C\u6BCF\u4E2A\u6E05\u5355\u4E00\u4E2A\u6587\u4EF6").addText(
      (t) => t.setValue(this.plugin.settings.folder).onChange(async (v) => {
        this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
        await this.plugin.saveSettings();
        await this.plugin.store.load();
        this.plugin.store.trigger("update");
      })
    );
    new import_obsidian4.Setting(containerEl).setName("\u4E8B\u9879\u6392\u5E8F").setDesc("\u91CD\u8981\u4F18\u5148\uFF1A\u5148\u6309\u91CD\u8981\u7D27\u6025\u7A0B\u5EA6\uFF0C\u518D\u5230\u671F\u65F6\u95F4\uFF1B\u65F6\u95F4\u4F18\u5148\uFF1A\u5148\u5230\u671F\u65F6\u95F4\uFF0C\u518D\u91CD\u8981\u7D27\u6025\u7A0B\u5EA6").addDropdown((d) => {
      d.addOption("smart", "\u91CD\u8981\u4F18\u5148").addOption("time", "\u65F6\u95F4\u4F18\u5148");
      d.setValue(this.plugin.settings.sortMode === "time" ? "time" : "smart");
      d.onChange(async (v) => {
        this.plugin.settings.sortMode = v;
        await this.plugin.saveSettings();
        this.plugin.store.trigger("update");
      });
    });
    new import_obsidian4.Setting(containerEl).setName("\u5230\u671F\u672A\u5B8C\u6210\u81EA\u52A8\u987A\u5EF6").setDesc("\u6253\u5F00\u65F6\u81EA\u52A8\u628A\u8FC7\u671F\u672A\u5B8C\u6210\u7684\u4E8B\u9879\u987A\u5EF6\u5230\u4ECA\u5929\uFF0C\u5E76\u7D2F\u8BA1\u201C\u5DF2\u987A\u5EF6 N \u5929\u201D\uFF08\u5173\u95ED\u5219\u4FDD\u7559\u539F\u5230\u671F\u65E5\uFF0C\u4EC5\u5728\u201C\u4ECA\u5929\u201D\u91CC\u663E\u793A\uFF09").addToggle((t) => {
      t.setValue(this.plugin.settings.autoPostpone !== false);
      t.onChange(async (v) => {
        this.plugin.settings.autoPostpone = v;
        await this.plugin.saveSettings();
      });
    });
  }
};
