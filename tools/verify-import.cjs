// 校验 vault 中的 Markdown 与时光序导出数据是否逐条一致（标题 + 状态 + 日期）
const fs = require("fs");
const path = require("path");
const [exportDir, vaultDir] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(path.join(exportDir, "records_all.json"), "utf8"));
const cls = JSON.parse(fs.readFileSync(path.join(exportDir, "classify.json"), "utf8")).data.list;
const cn = Object.fromEntries(cls.map((x) => [x.classifyId, x.classifyName]));
const d = (s) => (s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : "");
const dueOf = (x) => {
  if (!x.todoTime || x.todoType === 3) return "";
  return d(x.todoPostponed?.lastTodoTime) || d(x.todoTime);
};
const exp = {};
for (const x of rows) {
  const st = x.finishState === 1 ? "x" : x.finishState === 2 ? "-" : " ";
  const k = `${cn[x.todoClassifyId]}>${x.shortTitle.trim()}|${st}|${dueOf(x)}`;
  exp[k] = (exp[k] || 0) + 1;
}
const got = {};
let bad = 0;
const dir = path.join(vaultDir, "时序", "事项");
for (const f of fs.readdirSync(dir)) {
  const name = f.replace(/\.md$/, "");
  for (const l of fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/)) {
    if (!/^- \[/.test(l)) continue;
    const m = /^- \[(.)\] (.*?)(?: 📅 (\S+))?(?: ⏰ \S+)?(?: 🔁 .*?)?(?: \[重要::是\])?(?: \[紧急::是\])?(?: [✅❌] \S+)?$/.exec(l);
    if (!m) { console.log("UNPARSED", l); bad++; continue; }
    const k = `${name}>${m[2].trim()}|${m[1]}|${m[3] || ""}`;
    got[k] = (got[k] || 0) + 1;
  }
}
for (const k in exp) if ((got[k] || 0) !== exp[k]) { bad++; console.log("DIFF", k, exp[k], "vs", got[k] || 0); }
for (const k in got) if (!(k in exp)) { bad++; console.log("EXTRA", k); }
console.log(`export=${rows.length} vault=${Object.values(got).reduce((a, b) => a + b, 0)} mismatches=${bad}`);
process.exitCode = bad ? 1 : 0;
