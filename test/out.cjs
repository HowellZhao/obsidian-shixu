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
function overdueDays(dateStr, now = today()) {
  if (!dateStr) return 0;
  const d = parseDate(dateStr);
  const t2 = parseDate(now);
  if (!d || !t2) return 0;
  const diff = Math.round((t2.getTime() - d.getTime()) / 864e5);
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
  const t2 = parseDate(now);
  const take = (re, fn) => {
    const m = re.exec(title);
    if (m) {
      fn(m);
      title = (title.slice(0, m.index) + title.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    }
  };
  take(/(?:^|\s)大后天(?=\s|$)/, () => due = fmtDate(addDays(t2, 3)));
  take(/(?:^|\s)后天(?=\s|$)/, () => due = fmtDate(addDays(t2, 2)));
  take(/(?:^|\s)明天(?=\s|$)/, () => due = fmtDate(addDays(t2, 1)));
  take(/(?:^|\s)今天(?=\s|$)/, () => due = now);
  take(/(?:^|\s)下(?:周|星期)([一二三四五六日天])(?=\s|$)/, (m) => {
    const target = CN_NUM[m[1]];
    const cur = t2.getDay();
    let add = (target - cur + 7) % 7;
    if (add === 0) add = 7;
    due = fmtDate(addDays(t2, add + 7));
  });
  take(/(?:^|\s)(?:本)?(?:周|星期)([一二三四五六日天])(?=\s|$)/, (m) => {
    const target = CN_NUM[m[1]];
    const cur = t2.getDay();
    let add = (target - cur + 7) % 7;
    if (add < 0) add += 7;
    due = fmtDate(addDays(t2, add));
  });
  take(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/, (m) => {
    const d = new Date(t2.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (d < addDays(t2, -180)) d.setFullYear(d.getFullYear() + 1);
    due = fmtDate(d);
  });
  take(/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/, (m) => due = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`);
  take(/(?:^|\s)(\d{1,2})月(\d{1,2})[日号](?=\s|$)/, (m) => {
    const d = new Date(t2.getFullYear(), Number(m[1]) - 1, Number(m[2]));
    if (d < addDays(t2, -180)) d.setFullYear(d.getFullYear() + 1);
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
    const p2 = dm[1].split("-");
    node.due = `${p2[0]}-${p2[1].padStart(2, "0")}-${p2[2].padStart(2, "0")}`;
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
    const p2 = cm[1].split("-");
    node.completedAt = `${p2[0]}-${p2[1].padStart(2, "0")}-${p2[2].padStart(2, "0")}`;
    rest = rest.replace(cm[0], "");
  }
  const fm2 = /❌\s*(\d{4}-\d{1,2}-\d{1,2})/.exec(rest);
  if (fm2) {
    const p2 = fm2[1].split("-");
    node.completedAt = `${p2[0]}-${p2[1].padStart(2, "0")}-${p2[2].padStart(2, "0")}`;
    rest = rest.replace(fm2[0], "");
  }
  node.title = rest.replace(/\s+/g, " ").trim();
  return node;
}
function serializeTask(t2, indent = 0) {
  const pad2 = "  ".repeat(indent);
  let s = `${pad2}- [${t2.status}] ${t2.title}`;
  if (t2.due) s += ` \u{1F4C5} ${t2.due}`;
  if (t2.time) s += ` \u23F0 ${t2.time}`;
  if (t2.repeat) s += ` \u{1F501} ${t2.repeat}`;
  if (t2.important) s += " [\u91CD\u8981::\u662F]";
  if (t2.urgent) s += " [\u7D27\u6025::\u662F]";
  if (t2.postponed > 0) s += ` [\u987A\u5EF6::${t2.postponed}]`;
  if (t2.completedAt) s += ` ${t2.status === "-" ? "\u274C" : "\u2705"} ${t2.completedAt}`;
  const lines = [s];
  for (const n of t2.note) lines.push(`${pad2}  > ${n}`);
  for (const c of t2.children) lines.push(serializeTask(c, indent + 1));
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
function serializeTasks(tasks2) {
  return tasks2.map((t2) => serializeTask(t2)).join("\n") + "\n";
}

// test/run.ts
var NOW = "2026-12-05";
var assert = (cond, msg) => {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
  } else console.log("ok  :", msg);
};
var p = parseSmartInput("TTA\u6EB6\u89E3\u65B9\u6848 \u660E\u5929 \u91CD\u8981", NOW);
assert(p.title === "TTA\u6EB6\u89E3\u65B9\u6848" && p.due === "2026-12-06" && p.important, "\u660E\u5929+\u91CD\u8981");
p = parseSmartInput("\u5468\u62A5 \u4E0B\u5468\u4E00", NOW);
assert(p.due === "2026-12-14", `\u4E0B\u5468\u4E00 \u2192 ${p.due}`);
p = parseSmartInput("\u5F00\u4F1A \u5468\u4E94", NOW);
assert(p.due === "2026-12-11", `\u5468\u4E94 \u2192 ${p.due}`);
p = parseSmartInput("\u5E74\u62A5 12/9", NOW);
assert(p.due === "2026-12-09", `12/9 \u2192 ${p.due}`);
p = parseSmartInput("\u65E5\u62A5 \u6BCF\u5929", NOW);
assert(p.repeat === "every day" && p.title === "\u65E5\u62A5", "\u6BCF\u5929");
p = parseSmartInput("\u5B66\u4E60 \u6BCF\u6708 \u91CD\u8981\u4E14\u7D27\u6025", NOW);
assert(p.repeat === "every month" && p.important && p.urgent, "\u6BCF\u6708+\u91CD\u8981\u4E14\u7D27\u6025");
p = parseSmartInput("\u6BCF2\u5468 \u590D\u76D8", NOW);
assert(p.repeat === "every 2 weeks" && p.title === "\u590D\u76D8", `\u6BCF2\u5468 \u2192 ${p.repeat}`);
assert(nextOccurrence("every day", "2026-12-05", NOW) === "2026-12-06", "every day next");
assert(nextOccurrence("every week", "2026-12-05", NOW) === "2026-12-12", "every week next");
assert(nextOccurrence("every month", "2026-12-05", NOW) === "2027-01-05", "every month next");
assert(nextOccurrence("every month", "2026-11-01", NOW) === "2027-01-01", "\u8FC7\u671F\u6708\u4EFD\u987A\u63A8\u5230\u672A\u6765");
assert(humanRepeat("every weekday") === "\u6BCF\u4E2A\u5DE5\u4F5C\u65E5", humanRepeat("every weekday"));
assert(overdueDays("2026-12-03", NOW) === 2, "\u987A\u5EF6 2 \u5929");
assert(overdueDays("2026-12-06", NOW) === 0, "\u672A\u5230\u671F\u4E0D\u987A\u5EF6");
var md = `# \u9879\u76EE

- [ ] TTA\u6EB6\u89E3\u65B9\u6848 \u{1F4C5} 2026-12-03 \u23F0 09:30 \u{1F501} every month [\u91CD\u8981::\u662F]
  > \u65B9\u6848\u9700\u5148\u548C\u5382\u5BB6\u786E\u8BA4
  - \u5316\u5B66\u836F\u54C1\u4F7F\u7528\u91CF\u4F30\u7B97
  - [x] \u5316\u9A8C\u53C2\u6570\u6E05\u5355 \u2705 2026-12-04
- [x] \u6708\u5EA6\u6C47\u62A5 \u{1F4C5} 2026-12-05 \u2705 2026-12-05
`;
var tasks = parseMarkdown(md.replace(/^#.*\n?/, ""));
assert(tasks.length === 2, `\u9876\u5C42\u4EFB\u52A1\u6570 ${tasks.length}`);
var t = tasks[0];
assert(t.title === "TTA\u6EB6\u89E3\u65B9\u6848" && t.due === "2026-12-03" && t.time === "09:30" && t.repeat === "every month" && t.important, "\u89E3\u6790\u5B57\u6BB5");
assert(t.children.length === 2 && t.children[1].status === "x" && t.note[0] === "\u65B9\u6848\u9700\u5148\u548C\u5382\u5BB6\u786E\u8BA4", "\u5B50\u4EFB\u52A1\u4E0E\u5907\u6CE8");
var out = serializeTasks(tasks);
var again = parseMarkdown(out);
assert(JSON.stringify(again.map((x) => [x.title, x.due, x.children.length])) === JSON.stringify([["TTA\u6EB6\u89E3\u65B9\u6848", "2026-12-03", 2], ["\u6708\u5EA6\u6C47\u62A5", "2026-12-05", 0]]), "\u5E8F\u5217\u5316\u5F80\u8FD4");
console.log(out);
p = parseSmartInput("\u5199\u5468\u62A5 \u660E\u5929 9:30 \u6BCF\u6708 \u91CD\u8981", NOW);
assert(p.title === "\u5199\u5468\u62A5" && p.time === "09:30" && p.repeat === "every month" && p.due === "2026-12-06", "\u65F6\u95F4 9:30 \u89E3\u6790");
p = parseSmartInput("\u7AD9\u4F1A \u4ECA\u5929 9\u70B9", NOW);
assert(p.title === "\u7AD9\u4F1A" && p.time === "09:00", "9\u70B9 \u89E3\u6790");
p = parseSmartInput(" lunch 12\u70B9\u534A", NOW);
assert(p.title === "lunch" && p.time === "12:30", "12\u70B9\u534A \u89E3\u6790");
p = parseSmartInput("\u7248\u672C 1.2.3 \u53D1\u5E03", NOW);
assert(p.title === "\u7248\u672C 1.2.3 \u53D1\u5E03" && p.time === null, "\u7248\u672C\u53F7\u4E0D\u8BEF\u5224\u4E3A\u65F6\u95F4");
var a = parseMarkdown("- [ ] A\n  - [ ] A1", "3:");
var b = parseMarkdown("- [ ] B", "7:");
assert(a[0].id === "3:0" && a[0].children[0].id === "3:1" && b[0].id === "7:0", "\u8DE8\u6E05\u5355 id \u552F\u4E00");
