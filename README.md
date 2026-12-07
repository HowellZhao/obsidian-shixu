# Shixu (时序)

A minimalist, pure-Markdown personal task management workspace featuring **My Day**, **Eisenhower Matrix (Quadrant)**, **Hourly Schedule**, **Single-Column Week**, **Green Monthly Completion Heatmap**, **Memos**, and **Analytics** — designed for both desktop and mobile.

## Features

- **Pure Markdown Storage**: Every list is a standard `.md` file in your vault (`- [ ] Task #tag 📅 YYYY-MM-DD ⏰ HH:MM 🔁 every week [重要::是]`). Your YAML frontmatter and file notes are preserved intact.
- **Focused Multi-View Workflow**:
  - **My Day**: Stacked upcoming days (`Today / 3 Days / 7 Days`) with daily progress tracking and one-click daily report export.
  - **All & Lists**: Draggable custom lists with 16 icons and 12 theme colors, focused list or Kanban view, and full-history search.
  - **Eisenhower Matrix**: 4-quadrant priority board with multi-dimensional filters (list, date presets, undated, custom date) and single-quadrant zoom.
  - **Hourly Schedule**: `07:00–23:00` timeline with a live current-time indicator and drag-to-schedule on desktop.
  - **My Month**: Compact 5-level green completion heatmap paired with a continuous scrolling day stream and monthly report export.
  - **Tags & Subtasks**: Sidebar tag explorer, open subtasks prioritized first, and completed subtasks collapsed by default.
- **Desktop & Mobile Optimized**: Clean left-right symmetrical single-row layout on desktop; single-row header, slide-out drawer, touch long-press menu, and fixed top heatmap calendar on mobile.

## Installation

### From Community Plugins (Recommended)
1. Open **Settings → Community plugins** and disable Restricted Mode if needed.
2. Select **Browse**, search for **Shixu**, and click **Install**.
3. Enable **Shixu** in your installed plugins list.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Copy them into `<your-vault>/.obsidian/plugins/shixu/`.
3. Reload the app and enable **Shixu** under **Settings → Community plugins**.

## Usage

1. Click the **Shixu** calendar-check icon in the left ribbon (or run **Open task board** from the command palette).
2. Click the **`+`** button in the top-right header (or press `N` on desktop) to create a task with quick date pills, priority, list, repeat rule, `#tags`, and notes.
3. Click any task to edit full details, change its list, or manage subtasks in the right-side drawer; click any `#tag` in the sidebar to filter tasks across all lists.
4. Configure your default landing view (e.g., **My Day**), folders, sort mode, and auto-postpone behavior in **Settings → Shixu**.

---

## 中文简介

**时序（Shixu）** 是一款纯 Markdown 存储的极简个人任务管理插件，支持 PC 与移动端双端协同，提供「我的一天」「全部/看板」「四象限多维筛选」「小时级日程时间轴」「我的一周」「绿色热力月历」「标签筛选」「备忘录」与「统计复盘」等完整视图。
