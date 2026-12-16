import { parseSmartInput, nextOccurrence, humanRepeat, humanDate, overdueDays, canonicalRepeat } from "../src/dates";
import { resolveLang, setLang } from "../src/i18n";
import { parseMarkdown, serializeTasks } from "../src/store";

const NOW = "2026-12-05"; // 周六
setLang("zh");
const assert = (cond: boolean, msg: string) => {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exitCode = 1;
  } else console.log("ok  :", msg);
};

let p = parseSmartInput("TTA溶解方案 明天 重要", NOW);
assert(p.title === "TTA溶解方案" && p.due === "2026-12-06" && p.important, "明天+重要");
p = parseSmartInput("周报 下周一", NOW);
assert(p.due === "2026-12-14", `下周一 → ${p.due}`);
p = parseSmartInput("开会 周五", NOW);
assert(p.due === "2026-12-11", `周五 → ${p.due}`);
p = parseSmartInput("年报 12/9", NOW);
assert(p.due === "2026-12-09", `12/9 → ${p.due}`);
p = parseSmartInput("日报 每天", NOW);
assert(p.repeat === "every day" && p.title === "日报", "每天");
p = parseSmartInput("学习 每月 重要且紧急", NOW);
assert(p.repeat === "every month" && p.important && p.urgent, "每月+重要且紧急");
p = parseSmartInput("每2周 复盘", NOW);
assert(p.repeat === "every 2 weeks" && p.title === "复盘", `每2周 → ${p.repeat}`);

assert(nextOccurrence("every day", "2026-12-05", NOW) === "2026-12-06", "every day next");
assert(nextOccurrence("every week", "2026-12-05", NOW) === "2026-12-12", "every week next");
assert(nextOccurrence("every month", "2026-12-05", NOW) === "2027-01-05", "every month next");
assert(nextOccurrence("every month", "2026-11-01", NOW) === "2027-01-01", "过期月份顺推到未来");
assert(humanRepeat("every weekday") === "每个工作日", humanRepeat("every weekday"));

assert(overdueDays("2026-12-03", NOW) === 2, "顺延 2 天");
assert(overdueDays("2026-12-06", NOW) === 0, "未到期不顺延");

const md = `# 项目

- [ ] TTA溶解方案 📅 2026-12-03 ⏰ 09:30 🔁 every month [重要::是]
  > 方案需先和厂家确认
  - 化学药品使用量估算
  - [x] 化验参数清单 ✅ 2026-12-04
- [x] 月度汇报 📅 2026-12-05 ✅ 2026-12-05
`;
const tasks = parseMarkdown(md.replace(/^#.*\n?/, ""));
assert(tasks.length === 2, `顶层任务数 ${tasks.length}`);
const t = tasks[0];
assert(t.title === "TTA溶解方案" && t.due === "2026-12-03" && t.time === "09:30" && t.repeat === "every month" && t.important, "解析字段");
assert(t.children.length === 2 && t.children[1].status === "x" && t.note[0] === "方案需先和厂家确认", "子任务与备注");
const out = serializeTasks(tasks);
const again = parseMarkdown(out);
assert(JSON.stringify(again.map((x: any) => [x.title, x.due, x.children.length])) === JSON.stringify([["TTA溶解方案", "2026-12-03", 2], ["月度汇报", "2026-12-05", 0]]), "序列化往返");
console.log(out);

// ---- v0.2 新增：时间解析、跨清单唯一 id ----
p = parseSmartInput("写周报 明天 9:30 每月 重要", NOW);
assert(p.title === "写周报" && p.time === "09:30" && p.repeat === "every month" && p.due === "2026-12-06", "时间 9:30 解析");
p = parseSmartInput("站会 今天 9点", NOW);
assert(p.title === "站会" && p.time === "09:00", "9点 解析");
p = parseSmartInput(" lunch 12点半", NOW);
assert(p.title === "lunch" && p.time === "12:30", "12点半 解析");
p = parseSmartInput("版本 1.2.3 发布", NOW);
assert(p.title === "版本 1.2.3 发布" && p.time === null, "版本号不误判为时间");
const a = parseMarkdown("- [ ] A\n  - [ ] A1", "3:");
const b = parseMarkdown("- [ ] B", "7:");
assert(a[0].id === "3:0" && a[0].children[0].id === "3:1" && b[0].id === "7:0", "跨清单 id 唯一");

// ---- 界面语言：中文界面仅用于 zh*，其余语言回退英文 ----
assert(resolveLang("zh") === "zh" && resolveLang("zh-TW") === "zh", "zh / zh-TW → 中文");
assert(resolveLang(null) === "en" && resolveLang("en") === "en", "未设置 / en → 英文");
assert(resolveLang("de") === "en" && resolveLang("ja") === "en" && resolveLang("fr") === "en", "不支持的语言 → 英文");
assert(canonicalRepeat("every 1 week") === "every week" && canonicalRepeat("every 2 weeks") === null, "canonicalRepeat");
setLang("en");
assert(humanRepeat("every weekday") === "Every weekday", humanRepeat("every weekday"));
assert(humanRepeat("every month") === "Monthly" && humanRepeat("every 3 days") === "Every 3 days", "英文重复规则");
assert(humanDate("2026-12-06", NOW) === "Tomorrow" && humanDate("2026-12-19", NOW) === "12/19 Sat", humanDate("2026-12-19", NOW));
setLang("zh");
assert(humanDate("2026-12-06", NOW) === "明天", "中文 humanDate");

// ---- i18next 资源：中英文键一致、插值与复数 ----
import en from "../src/locales/en.json";
import zh from "../src/locales/zh.json";
import { tr } from "../src/i18n";
const flatKeys = (o: any, pre = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flatKeys(v, `${pre}${k}.`) : [`${pre}${k}`.replace(/_(one|other)$/, "")]));
const enKeys = new Set(flatKeys(en));
const zhKeys = new Set(flatKeys(zh));
const missingZh = [...enKeys].filter((k) => !zhKeys.has(k));
const extraZh = [...zhKeys].filter((k) => !enKeys.has(k));
assert(!missingZh.length && !extraZh.length, `中英文键一致 (缺 ${missingZh.join(",")} 多 ${extraZh.join(",")})`);
setLang("en");
assert(tr("view.matchedTasks", { count: 1 }) === "1 task" && tr("view.matchedTasks", { count: 3 }) === "3 tasks", tr("view.matchedTasks", { count: 3 }));
assert(tr("common.newTaskIn", { name: "<Inbox>" }) === 'New task in "<Inbox>"', "插值不做 HTML 转义");
setLang("zh");
assert(tr("view.matchedTasks", { count: 3 }) === "共 3 项", tr("view.matchedTasks", { count: 3 }));
assert(humanRepeat("every 2 weeks") === "每2周" && humanRepeat("every year") === "每年", "中文重复规则");

// ---- 首次启动的默认文件夹（模块加载时语言为英文：node 环境无 localStorage） ----
import { resolveInitialSettings, setFieldNames, parseTaskLine, serializeTask, LEGACY_FIELD_NAMES, ENGLISH_FIELD_NAMES, TaskStore, sortByDayOrder, DEFAULT_SETTINGS } from "../src/store";
void (async () => {
  const none = async () => false;
  let r = await resolveInitialSettings({}, none);
  assert(r.folder === "Shixu/Tasks" && r.memoFolder === "Shixu/Memos", `新用户使用当前语言默认文件夹 ${JSON.stringify(r)}`);
  assert(r.fieldNames?.important === "important" && r.fieldNames?.yes === "yes", `新用户使用当前语言字段名 ${JSON.stringify(r.fieldNames)}`);
  assert(JSON.stringify(r.quickAddLanguages) === '["zh","en"]', `新用户默认同时启用中英文快捷输入解析 ${JSON.stringify(r.quickAddLanguages)}`);
  r = await resolveInitialSettings({}, async (p) => p === "时序/事项");
  assert(r.folder === "时序/事项" && r.memoFolder === "Shixu/Memos", `老用户沿用已存在的中文文件夹 ${JSON.stringify(r)}`);
  assert(r.fieldNames?.important === "重要" && r.fieldNames?.yes === "是", "有旧文件夹的老用户沿用中文字段名");
  assert(JSON.stringify(r.quickAddLanguages) === '["zh","en"]', "老用户同样默认同时启用中英文快捷输入解析");
  r = await resolveInitialSettings({ folder: "Work", memoFolder: "Notes", fieldNames: { important: "i", urgent: "u", postponed: "p", order: "o", yes: "y" }, quickAddLanguages: [] }, async () => true);
  assert(!Object.keys(r).length, "已保存的设置保持不变");
  r = await resolveInitialSettings({ folder: "Work" }, none);
  assert(!("folder" in r) && r.memoFolder === "Shixu/Memos", "只补全缺失的字段");
  assert(r.fieldNames?.important === "重要" && r.fieldNames?.order === "排序", "已有 data.json 的老用户沿用中文字段名");
  // 新增 order 字段前已保存的字段名：按“是”的写法补全对应语言的 order 字段名
  const old = (names: object) => resolveInitialSettings({ folder: "Work", memoFolder: "Notes", fieldNames: names as never, quickAddLanguages: [] }, none);
  r = await old({ important: "important", urgent: "urgent", postponed: "postponed", yes: "yes" });
  assert(JSON.stringify(r.fieldNames) === JSON.stringify({ ...ENGLISH_FIELD_NAMES }), `英文字段名补全 order ${JSON.stringify(r.fieldNames)}`);
  r = await old({ important: "重要", urgent: "紧急", postponed: "顺延", yes: "是" });
  assert(r.fieldNames?.order === "排序" && r.fieldNames?.important === "重要", `中文字段名补全 排序 ${JSON.stringify(r.fieldNames)}`);
  r = await old({ important: "i", urgent: "u", postponed: "p", yes: "y" });
  assert(r.fieldNames?.order === "order" && r.fieldNames?.important === "i", `自定义字段名按当前语言补全 order ${JSON.stringify(r.fieldNames)}`);
  r = await old({ important: "order", urgent: "u", postponed: "p", yes: "yes" });
  assert(r.fieldNames?.order === "排序" && r.fieldNames?.important === "order", `补全的名称不与已有名称重复 ${JSON.stringify(r.fieldNames)}`);
})();

// ---- Markdown 字段名可配置；内置中英文字段名始终可识别 ----
setFieldNames(ENGLISH_FIELD_NAMES);
let line = parseTaskLine("- [ ] 写周报 [重要::是] [紧急::是] [顺延::3]")!;
assert(line.important && line.urgent && line.postponed === 3 && line.title === "写周报", "英文设置下仍识别中文字段");
assert(serializeTask(line) === "- [ ] 写周报 [important::yes] [urgent::yes] [postponed::3]", serializeTask(line));
setFieldNames({ important: "prio", urgent: "rush", postponed: "delay", order: "pos", yes: "ja" });
line = parseTaskLine("- [ ] A [prio:: ja] [urgent::true] [delay::2]")!;
assert(line.important && line.urgent && line.postponed === 2 && line.title === "A", `自定义字段名 ${JSON.stringify(line)}`);
assert(serializeTask(line) === "- [ ] A [prio::ja] [rush::ja] [delay::2]", serializeTask(line));
line = parseTaskLine("- [ ] B [prio::nein]")!;
assert(!line.important && line.title === "B [prio::nein]", "非“是”值不视为标记");

// ---- 日视图手动排序字段 [order::n] ----
line = parseTaskLine("- [ ] C 📅 2026-12-05 [pos:: 2] [排序::9]")!;
assert(line.order === 2 && line.title === "C [排序::9]", `自定义 order 字段名 ${JSON.stringify(line)}`);
line = parseTaskLine("- [ ] D [order::3] #work")!;
assert(line.order === 3 && line.title === "D" && line.tags[0] === "work", "内置英文 order 字段始终识别");
assert(serializeTask(line) === "- [ ] D #work [pos::3]", serializeTask(line));
assert(parseTaskLine("- [ ] E")!.order === null && serializeTask(parseTaskLine("- [ ] E")!) === "- [ ] E", "无序号不写入字段");
setFieldNames(LEGACY_FIELD_NAMES);
assert(parseTaskLine("- [ ] F [排序::1.5]")!.order === 1.5, "小数序号");

const row = (title: string, order: number | null, status: " " | "x" = " ") => ({ task: { ...parseTaskLine(`- [${status}] ${title}`)!, order } });
const sortedTitles = sortByDayOrder([row("a", null), row("b", 2), row("c", 1, "x"), row("d", 1), row("e", null)]).map((r) => r.task.title).join("");
assert(sortedTitles === "dbaec", `按序号排序，无序号者保持原顺序排在后面 ${sortedTitles}`);

void (async () => {
  const written = new Map<string, string>();
  const app = { vault: { getAbstractFileByPath: () => null, create: async (p: string, t: string) => void written.set(p, t) } };
  const store = new TaskStore(app as never, () => DEFAULT_SETTINGS);
  const mk = (name: string, md: string) => ({ name, path: `T/${name}.md`, frontmatter: "", preamble: "", tasks: parseMarkdown(md, name + ":") });
  store.lists = [mk("A", "- [ ] a1 [排序::1]\n- [ ] a2\n"), mk("B", "- [ ] b1 [排序::3]\n")];
  // 当前显示顺序 a1, b1, a2：把 a2 拖到 a1 之前
  assert(await store.reorderDay(["A:0", "B:0", "A:1"], "A:1", "A:0"), "拖拽排序成功");
  assert(written.get("T/A.md") === "# A\n\n- [ ] a1 [排序::2]\n- [ ] a2 [排序::1]\n", JSON.stringify(written.get("T/A.md")));
  assert(!written.has("T/B.md"), "序号未变的清单不重写");
  written.clear();
  assert(await store.reorderDay(["A:1", "A:0", "B:0"], "A:1", null), "拖到当天末尾");
  assert(store.find("A:1")!.task.order === 3 && store.find("A:0")!.task.order === 1 && store.find("B:0")!.task.order === 2, "末尾序号");
  assert(!(await store.reorderDay(["A:0", "B:0", "A:1"], "A:1", null)), "顺序不变时不写入");
  assert(store.canUndo, "可撤销");
  written.clear();
  assert((await store.clearOrder(["A:0", "A:1", "B:0"])) === 3, "重置手动排序");
  assert(written.get("T/A.md") === "# A\n\n- [ ] a1\n- [ ] a2\n" && written.has("T/B.md"), JSON.stringify(written.get("T/A.md")));
  written.clear();
  assert((await store.clearOrder(["A:0", "B:0"])) === 0 && !written.size, "没有序号时不写入");
})();

// ---- 快捷输入解析语言：英文 / 中文 / 同时启用 / 全部关闭 ----
import { setQuickAddLanguages } from "../src/dates";
setQuickAddLanguages(["en"]);
const en1 = parseSmartInput("Report tomorrow 3pm important #work", NOW);
assert(en1.title === "Report" && en1.due === "2026-12-06" && en1.time === "15:00" && en1.important && en1.tags[0] === "work", `英文关键词 ${JSON.stringify(en1)}`);
const en2 = parseSmartInput("Retro every 2 weeks next Monday", NOW);
assert(en2.title === "Retro" && en2.repeat === "every 2 weeks" && en2.due === "2026-12-14", `英文 every N / next ${JSON.stringify(en2)}`);
const en3 = parseSmartInput("Standup weekdays 9:30am Important and Urgent", NOW);
assert(en3.title === "Standup" && en3.repeat === "every weekday" && en3.time === "09:30" && en3.important && en3.urgent, `英文工作日/大小写 ${JSON.stringify(en3)}`);
const en4 = parseSmartInput("Todays notes on Mondays", NOW);
assert(en4.title === "Todays notes on Mondays" && !en4.due, `英文关键词需为独立词 ${JSON.stringify(en4)}`);
const en5 = parseSmartInput("Pay rent end of month daily 12pm", NOW);
assert(en5.due === "2026-12-31" && en5.repeat === "every day" && en5.time === "12:00" && en5.title === "Pay rent", `多词关键词 ${JSON.stringify(en5)}`);
const en6 = parseSmartInput("明天下午3点 评审 重要", NOW);
assert(!en6.due && !en6.time && !en6.important, `仅英文时不识别中文关键词 ${JSON.stringify(en6)}`);
setQuickAddLanguages(["zh"]);
const zh1 = parseSmartInput("Report tomorrow 3pm important", NOW);
assert(!zh1.due && !zh1.time && !zh1.important, `仅中文时不识别英文关键词 ${JSON.stringify(zh1)}`);
assert(parseSmartInput("工作日志", NOW).repeat === null, "“工作日志”不被拆开");
setQuickAddLanguages(["zh", "en"]);
const both = parseSmartInput("明天 Report 3pm important 每周", NOW);
assert(both.due === "2026-12-06" && both.time === "15:00" && both.important && both.repeat === "every week" && both.title === "Report", `中英文同时启用 ${JSON.stringify(both)}`);
setQuickAddLanguages([]);
const none2 = parseSmartInput("明天 tomorrow 15:30 12/9 #tag", NOW);
assert(none2.title === "明天 tomorrow" && none2.time === "15:30" && none2.due === "2026-12-09" && none2.tags[0] === "tag", `全部关闭时仅识别通用格式 ${JSON.stringify(none2)}`);
setQuickAddLanguages(["zh"]);
