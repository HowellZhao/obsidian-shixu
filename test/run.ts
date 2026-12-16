import { parseSmartInput, nextOccurrence, humanRepeat, overdueDays } from "../src/dates";
import { parseMarkdown, serializeTasks, isTaskLine } from "../src/store";

const NOW = "2026-12-05"; // 周六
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

// ---- 水平分隔线不应解析为任务 ----
const hr = parseMarkdown("- [ ] A\n---\n- [ ] B\n***\n- - -\n___\n  ---\n-----");
assert(hr.length === 2 && hr[0].title === "A" && hr[1].title === "B", `水平分隔线不是任务 (${hr.map((x: any) => x.title).join("|")})`);
const hr2 = parseMarkdown("- [ ] A\n  - [ ] A1\n---\n- B\n-[x] C");
assert(hr2.length === 3 && hr2[0].children.length === 1 && hr2[1].title === "B" && hr2[2].status === "x", "分隔线不影响普通列表项");
assert(parseMarkdown("-foo").length === 0, "-foo 不是列表项");
assert(!isTaskLine("---") && !isTaskLine("- - -") && isTaskLine("- [ ] x") && isTaskLine("- x"), "isTaskLine");
