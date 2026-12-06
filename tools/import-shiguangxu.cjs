// 时光序导出 JSON → 时序 Markdown
// 用法: node tools/import-shiguangxu.cjs <exportDir> <vaultPath>
const fs = require("fs");
const path = require("path");

const [exportDir, vaultPath] = process.argv.slice(2);
if (!exportDir || !vaultPath) {
  console.error("用法: node tools/import-shiguangxu.cjs <exportDir> <vaultPath>");
  process.exit(1);
}
const rows = JSON.parse(fs.readFileSync(path.join(exportDir, "records_all.json"), "utf8"));
const cls = JSON.parse(fs.readFileSync(path.join(exportDir, "classify.json"), "utf8")).data.list;
const memos = JSON.parse(fs.readFileSync(path.join(exportDir, "memos.json"), "utf8"));
const folders = JSON.parse(fs.readFileSync(path.join(exportDir, "folders.json"), "utf8")).data.summaryFolderList;

const d = (s) => (s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null);
const t = (s) => (/^\d{14}$/.test(s || "") && !/000000$/.test(s) ? `${s.slice(8, 10)}:${s.slice(10, 12)}` : null);
const IMPORTANCE = { 3: [true, true], 2: [true, false], 1: [false, true], 0: [false, false] };
const REPEAT = { 1: "every day", 2: "every week", 3: "every month", 4: "every year" };

function taskLine(r, indent) {
  const pad = "  ".repeat(indent);
  const status = r.finishState === 1 ? "x" : r.finishState === 2 ? "-" : " ";
  let s = `${pad}- [${status}] ${r.shortTitle.trim()}`;
  if (r.todoTime && r.todoType !== 3) {
    const due = d(r.todoPostponed?.lastTodoTime) || d(r.todoTime);
    s += ` 📅 ${due}`;
    if (t(r.todoTime)) s += ` ⏰ ${t(r.todoTime)}`;
  }
  if (r.todoType === 2 && r.repeatType) s += ` 🔁 ${REPEAT[r.repeatType] || "every day"}`;
  const [imp, urg] = IMPORTANCE[r.importance] || [false, false];
  if (imp) s += " [重要::是]";
  if (urg) s += " [紧急::是]";
  if (r.finishState && r.finishTime) s += ` ${r.finishState === 2 ? "❌" : "✅"} ${d(r.finishTime)}`;
  const lines = [s];
  for (const n of (r.remark || "").split(/\r?\n/).filter((x) => x.trim())) lines.push(`${pad}  > ${n.trim()}`);
  for (const c of r.tasks || []) {
    if (c.deleted) continue;
    const cs = c.finishState === 1 ? "x" : c.finishState === 2 ? "-" : " ";
    let cl = `${pad}  - [${cs}] ${c.title.trim()}`;
    if (c.finishState && c.finishTime) cl += ` ${c.finishState === 2 ? "❌" : "✅"} ${d(c.finishTime)}`;
    lines.push(cl);
  }
  return lines;
}

const byList = {};
for (const r of rows) (byList[r.todoClassifyId] = byList[r.todoClassifyId] || []).push(r);
const outDir = path.join(vaultPath, "时序", "事项");
fs.mkdirSync(outDir, { recursive: true });
let total = 0;
const order = [...cls.sort((a, b) => a.grade - b.grade).map((c) => [c.classifyId, c.classifyName]), ...Object.keys(byList).filter((k) => !cls.some((c) => c.classifyId === k)).map((k) => [k, k])];
for (const [id, name] of order) {
  const list = byList[id] || [];
  const pending = list.filter((r) => r.finishState === 0).sort((a, b) => ((a.todoTime || "9999") + String(a.created)).localeCompare((b.todoTime || "9999") + String(b.created)));
  const finished = list.filter((r) => r.finishState !== 0).sort((a, b) => String(b.finishTime).localeCompare(String(a.finishTime)));
  const lines = [`# ${name}`, ""];
  for (const r of [...pending, ...finished]) lines.push(...taskLine(r, 0));
  const safe = name.replace(/[\\/:*?"<>|]/g, "_");
  fs.writeFileSync(path.join(outDir, `${safe}.md`), lines.join("\n") + "\n", "utf8");
  total += list.length;
  console.log(`${name}: 待办 ${pending.length}，已完成/失败 ${finished.length}`);
}

// 备忘录
const memoDir = path.join(vaultPath, "时序", "备忘录");
let memoCount = 0;
for (const m of memos.details) {
  const folder = (folders.find((f) => f.id === m.folderId) || {}).folderName || "未分类";
  const dir = path.join(memoDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  const safe = (m.title || "无标题").replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
  fs.writeFileSync(path.join(dir, `${safe}.md`), (m.content || "").trim() + "\n", "utf8");
  memoCount++;
}
console.log(`完成：${total} 条事项，${memoCount} 条备忘录 → ${path.join(vaultPath, "时序")}`);
