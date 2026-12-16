<div align="center">

# Shixu · 时序

**Minimalist, local-first task management & daily planning inside your Markdown vault.**

*My Day · Eisenhower Matrix · Hourly Schedule · Monthly Green Heatmap · Memos · Analytics*

[Version](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FHowellZhao%2Fobsidian-shixu%2Freleases)
[Obsidian](https://www.google.com/search?q=https%3A%2F%2Fobsidian.md)


[English](#-why-shixu) · [Views](#-10-purpose-built-views) · [Markdown Syntax](#-pure-markdown-syntax) · [Installation](#-installation) · [简体中文](#-简体中文)

</div>

## ✨ Why Shixu?

Most task plugins force a trade-off: either raw text lists that lack visual planning tools, or heavy databases that lock your tasks away from plain Markdown. **Shixu** gives you the speed and polish of a dedicated task app—while keeping every single task, subtask, note, and memo as clean, human-readable Markdown right in your vault.

* **100% Pure Local Markdown, Zero Lock-in** — Every list is a standard `.md` file in your chosen folder (default `Shixu/Tasks`, or `时序/事项` with a Chinese interface). YAML frontmatter and preamble content are always preserved. No hidden database, no cloud sync required, and **no auto-archiving**—full-history search always hits every completed task.

* **From Daily Focus to Monthly Reflection** — Seamlessly switch across **10 views**: My Day, All & Custom Lists (List + Kanban), Eisenhower Matrix, Hourly Schedule, My Week, My Month Heatmap, Unscheduled, Recurring, Memos, and Analytics.

* **Built for Real-World Workflows** — Native support for **multi-day continuous tasks** (`🛫 Start` → `📅 Due` with live `Day 1/3` progress badges), hierarchical subtasks, sidebar `#Tag` overview & filtering, auto-postponing overdue tasks, one-click **Daily & Monthly Markdown Reports**, and **Create & Complete** for quick task backfilling.

* **Crafted for Both Desktop & Mobile** — Keyboard-driven speed and drag-and-drop on Desktop; a purpose-built mobile UI with a 48px single-row header, slide-out drawer, 40×40px touch targets, long-press menus, swipe-to-close drawers, and pinned detail actions.

## 🧭 10 Purpose-Built Views

| View | What It Does | Highlights |
| ----- | ----- | ----- |
| **My Day** (`我的一天`) | Your daily command center | `Today / 3 Days / 7 Days` stacked cards, completion progress bar, auto-postpone overdue tasks, one-click **Copy Daily Report** |
| **All & Custom Lists** (`全部 / 我的清单`) | Organize by project or area | Draggable list order, 16 icons × 12 colors, **List / Kanban** dual layout, quick filters (`Today / Overdue / Important / Urgent / Repeat / #Tag`) |
| **Eisenhower Matrix** (`四象限`) | Prioritize by impact & urgency | Unified 4-quadrant semantic palette (Q1 Rose, Q2 Amber, Q3 Sky, Q4 Slate), filter by List / `#Tag` / Date, single-quadrant zoom |
| **Hourly Schedule** (`日程`) | Time-block your day | `07:00–23:00` timeline with live current-time line, All-Day strip, desktop drag-to-schedule |
| **My Week** (`我的一周`) | See the week at a glance | Clean single-column 7-day vertical stream with multi-day task continuation |
| **My Month** (`我的一月`) | Track consistency over time | 5-level GitHub-style **green completion heatmap** + independent continuous day stream + `Only Completed` filter + one-click **Copy Monthly Report** |
| **Unscheduled** (`待排期`) | Triage your backlog | Surface tasks without dates and schedule them in one click |
| **Recurring** (`重复`) | Manage habits & routines | Smart deduplication and automatic next-occurrence spawning on completion |
| **Memos** (`备忘录`) | Capture quick reference notes | Folder-categorized Markdown memos (default `Shixu/Memos`, or `时序/备忘录` with a Chinese interface) with instant Edit / Preview toggle (`Ctrl/Cmd + E`) |
| **Analytics** (`统计复盘`) | Review execution trends | 2×2 KPI summary cards, completion trend bar chart, and per-list distribution |

## 🔥 Standout Capabilities

### 📅 Multi-Day Continuous Tasks

Assign both a **Start Date (`🛫`)** and a **Due Date (`📅`)** to any task. Shixu automatically projects the task across every covered day in **My Day**, **My Week**, **My Month**, **Hourly Schedule**, and **Eisenhower Matrix**, complete with a live progress badge (e.g. `12/8~12/10 · Day 1/3`).

### ⚡ Frictionless Capture & Polished Detail Drawer

* **Natural-Language Quick Add**: Type dates, times, priorities, repeat rules, and `#tags` with real-time parsed preview.

* **Create & Complete (`✓ 创建并完成`)**: Backfill a task you already finished today in a single click—no need to create and then check it off.

* **Content-First Detail Drawer**: **Notes** and **Subtasks** sit right at the top where you need them most. The note box starts at a crisp single-line height and **auto-expands** as you type.

* **Instant List Switching & Soft Color Coding**: Tap the color-coded list pill at the top-left of the detail drawer to move a task between lists; subtle pastel accents distinguish dates, recurrence, tags, and notes at a glance.

* **Pinned Footer Actions**: `Complete · Fail · Open File · Delete` stay anchored at the bottom of the drawer and never scroll out of reach.

### 🌿 Hierarchical Subtasks & `#Tag` Navigation

* Subtasks render with clear indentation, a `1.5px` vertical guide line, and refined typography—keeping open subtasks first and collapsing completed ones neatly.

* The always-visible **Tags (`标签`)** sidebar section lists every tag with live counts and filters across views (recursively matching subtask tags as well).

## 📝 Pure Markdown Syntax

Every list is a plain `.md` file that stays clean and portable in any Markdown editor:

```
---
icon: briefcase
color: "#2563eb"
---

- [ ] Prepare Q4 architecture review ⏫ 🔺 🛫 2026-12-08 📅 2026-12-10 ⏰ 14:00 #work #review
    Confirm benchmark numbers with backend team before Friday
    - [x] Collect latency metrics ✅ 2026-12-08
    - [ ] Draft executive summary slides #slides
- [ ] Weekly team sync 🔁 every week 📅 2026-12-11 ⏰ 10:00 #team
- [x] Publish plugin release notes ✅ 2026-12-07 #release
- [-] Cancelled vendor demo #archive

```

| Token | Meaning |
| ----- | ----- |
| `- [ ]` / `- [x]` / `- [-]` | Open / Completed (`✅ YYYY-MM-DD`) / Failed or Cancelled |
| `⏫` / `🔺` | Important / Urgent (maps directly to Eisenhower Quadrants) |
| `[important::yes]` / `[urgent::yes]` | Important / Urgent (maps directly to Eisenhower Quadrants) |
| `[postponed::N]` | Number of days the task was auto-postponed |
| `🛫 YYYY-MM-DD` | Start Date (pair with `📅` for multi-day tasks) |
| `📅 YYYY-MM-DD` | Due Date |
| `⏰ HH:MM` | Scheduled Time (places task on the Hourly Schedule) |
| `🔁 ...` | Recurrence rule (e.g. `every day`, `every week`, `every month`, `every weekday`) |
| `#tag` | Tag (indexed in the sidebar Tag Overview and filterable across views) |
| 4-space indent | Subtasks (`- [ ] ...`) or multi-line task notes |

The field names are configurable under **Settings → Markdown fields**. They default to the language Obsidian uses on the plugin's first start (`[important::yes]` in English, `[重要::是]` in Chinese); installations from before this setting existed keep the Chinese names. The configured names and the built-in English and Chinese names are recognized when reading. Changing a name does not rewrite existing files: a list is written with the new name only when the plugin next saves it, so lines that still use a previous custom name are no longer recognized as flagged.

Important and urgent are written as the `⏫` / `🔺` emojis shown above when **Settings → Markdown fields → Use emoji shorthands** is on, and as the `[important::yes]` / `[urgent::yes]` fields when it is off (the default). Both forms are always recognized when reading, so switching the option does not rewrite existing files: a list switches to the new form the next time the plugin saves it. Postponed days are always written as a field.

## 💻 Desktop & Mobile Experience

|  | Desktop | Mobile |
| ----- | ----- | ----- |
| **Layout** | Full sidebar + main workspace + right detail drawer | Compact 48px single-row header + slide-out `☰` drawer |
| **Interactions** | Keyboard shortcuts, drag-and-drop list/schedule ordering | 40×40px circle touch targets, 500ms long-press task menu, swipe-to-close drawers |
| **Detail View** | Resizable/pinned side drawer with instant autosave | Full-screen sheet with pinned 4-button footer & safe-area clearance above mobile toolbar |
| **Month View** | Split calendar heatmap + scrolling day stream | Fixed top heatmap + independently scrollable bottom day stream |

### ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| ----- | ----- |
| `N` | Quick-add task (inherits current list, date, or quadrant) |
| `/` | Focus full-history instant search |
| `↑` / `↓` | Navigate through visible tasks |
| `Ctrl/Cmd + Z` | Undo last task action |
| `Ctrl/Cmd + E` | Toggle Edit / Preview mode in Memos |
| `Esc` | Close detail drawer, exit batch/zoom mode, or clear search & tag filter |

## 📦 Installation

### Option 1: Obsidian Community Plugins (Recommended)

1. Open **Settings → Community plugins → Browse**.

2. Search for **Shixu**.

3. Click **Install**, then **Enable**.

### Option 2: Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub Release](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FHowellZhao%2Fobsidian-shixu%2Freleases%2Flatest).

2. Create the folder `<YourVault>/.obsidian/plugins/shixu/` and copy all three files into it.

3. Reload Obsidian and enable **Shixu** under **Settings → Community plugins**.

### ⚙️ Key Settings

* **Default View**: Choose which view opens first (default: `My Day`).

* **Tasks Folder**: Vault folder storing your list `.md` files (default: `Shixu/Tasks`; `时序/事项` with a Chinese interface).

* **Memos Folder**: Vault folder storing categorized memo notes (default: `Shixu/Memos`; `时序/备忘录` with a Chinese interface).

  The default folders are chosen from Obsidian's language on the plugin's first start and saved, so changing the language later does not move your data. Vaults that already contain `时序/事项` or `时序/备忘录` keep using them.

* **Default Sort Mode**: `Smart (Priority first)`, `Time first`, or `Manual drag order`.

* **Auto-Postpone Overdue Tasks**: Automatically carry unfinished past tasks into today's focus.

### 🌐 Interface Language

The interface follows Obsidian's language setting: it is shown in Chinese when Obsidian is set to Chinese (简体中文 / 繁體中文), and in English for every other language. Restart Obsidian after changing its language. Under **Settings → Quick add parsing** you choose which languages' quick-add keywords are recognized: Chinese (`明天`, `下周五`, `每2周`, `重要`, `下午3点半`, `12月9日`), English (`tomorrow`, `next friday`, `every 2 weeks`, `important`, `3pm`), or both. Each option lists the keywords it recognizes. Both languages are enabled by default. `#tags`, times such as `15:30` and dates such as `12/9` and `2026-12-09` always work.

Translations are managed with [i18next](https://www.i18next.com/) and live in `src/locales/en.json` and `src/locales/zh.json`; translation keys are type-checked against `en.json` at build time.

### 🛠️ Build from Source

```
git clone https://github.com/HowellZhao/obsidian-shixu.git
cd obsidian-shixu
npm install
npm run build

```

## 🇨🇳 简体中文

**Shixu（时序）** 是一款专为 Obsidian 打造的**极简、高颜值、纯本地 Markdown** 任务管理与日程规划插件。

它把「我的一天、四象限、日程时间轴、绿色月度热力图、备忘录、统计复盘」融为一体，同时坚持 **100% 纯本地 Markdown 存储**——没有专有数据库、不自动归档隐藏历史任务，你的每一条任务、子任务与备注，永远是你库里干净可读的标准 `.md` 文件。

### 🌟 核心亮点

* **纯本地 Markdown，数据零锁定**：每个清单就是一个 `.md` 文件（中文界面默认存于 `时序/事项`，其他语言为 `Shixu/Tasks`；首次启动时按当时的语言确定并保存），完整保留 YAML Frontmatter 与正文前言；不自动归档，历史已完成任务随时全文检索命中。

* **10 大核心视图，覆盖「计划 → 执行 → 复盘」全闭环**：

  * **我的一天**：支持 `今天 / 近3天 / 近7天` 堆叠卡片、进度条、过期任务自动顺延、**一键复制 Markdown 日报**。

  * **全部 & 我的清单**：支持 16 种图标 × 12 种主题色、拖拽排序、**列表 / 看板双视图**、多维快捷筛选（今天 / 已顺延 / 重要 / 紧急 / 重复 / `#标签`）。

  * **四象限**：统一语义色系（Q1 玫红 / Q2 琥珀 / Q3 天蓝 / Q4 灰蓝，绿色专用于已完成与热力图），支持按清单、标签、日期筛选与单象限放大聚焦。

  * **日程时间轴**：`07:00–23:00` 小时级时间轴、实时当前时间线、全天任务区、桌面端拖拽排程。

  * **我的一周 & 我的一月**：单列 7 天垂直流 + 类 GitHub **5 阶绿色月度热力图** + 独立滚动日程流 +「仅看已完成」+ **一键复制 Markdown 月报**。

  * **待排期 / 重复 / 备忘录 / 统计复盘**：未排期任务集中整理、重复任务自动防重并生成下一次实例、子文件夹分类备忘录（`Ctrl/Cmd + E` 瞬切预览）、2×2 KPI 与趋势复盘图表。

* **多天持续任务**：同时设置开始日期（`🛫`）与截止日期（`📅`），任务自动贯穿覆盖的每一天，并实时显示进度徽章（如 `12/8~12/10 · 第1/3天`）。

* **极速新建与顺手好用的详情抽屉**：

  * 支持自然语言智能解析与实时预览；

  * 新建窗口内置 **「✓ 创建并完成」** 按钮，补录当天已完成事项一步到位；

  * 详情窗口将 **备注与子任务置顶**，备注框默认单行高度、随字数**自动伸缩**；左上角彩色清单胶囊点击即可直接切换所属清单；底部 **「完成 / 失败 / 打开文件 / 删除」** 固定吸底不随滚动消失；

  * 柔和低饱和色块区分日期、重复、标签与备注，视觉层次清爽不刺眼。

* **子任务层级与 `#标签` 体系**：子任务带缩进与 `1.5px` 竖向引导线，未完成置顶、已完成折叠；侧边栏常驻「标签」总览与计数，点击即可跨视图筛选（自动递归匹配子任务标签）。

* **PC 与移动端双端深度打磨**：桌面端支持快捷键与拖拽；移动端配备 48px 单行顶栏、侧滑 `☰` 抽屉、40×40px 大触控圆圈、500ms 长按快捷菜单、手势滑闭与底部安全区避让。

* **界面语言**：跟随 Obsidian 的语言设置——选择中文（简体 / 繁體）时显示中文界面，选择其他任何语言时显示英文界面（切换语言后需重启 Obsidian）。

### 📦 安装方式

1. **社区插件市场（推荐）**：打开 Obsidian `设置 → 第三方插件 → 浏览`，搜索 **Shixu** 并安装启用。

2. **手动安装**：前往 [Releases 页面](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FHowellZhao%2Fobsidian-shixu%2Freleases%2Flatest) 下载 `main.js`、`manifest.json`、`styles.css`，放入 `<你的库>/.obsidian/plugins/shixu/` 目录后重启 Obsidian 启用即可。

<div align="center">

If **Shixu** helps you stay calm and focused, consider giving it a ⭐ on [GitHub](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FHowellZhao%2Fobsidian-shixu)!

</div>
