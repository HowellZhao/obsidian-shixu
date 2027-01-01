import { App, Notice, Plugin, PluginSettingTab, Setting, TAbstractFile, WorkspaceLeaf } from "obsidian";
import { AddTaskModal } from "./modals";
import { buildDailyMarkdownReport } from "./stats";
import { DEFAULT_SETTINGS, ShixuSettings, SortMode, TaskStore } from "./store";
import { Section, ShixuView, VIEW_TYPE_SHIXU } from "./view";

export default class ShixuPlugin extends Plugin {
  settings: ShixuSettings = { ...DEFAULT_SETTINGS };
  store!: TaskStore;
  private reloadTimer: number | null = null;

  async onload() {
    let loaded: Partial<ShixuSettings> = {};
    try {
      const raw: unknown = await this.loadData();
      if (raw && typeof raw === "object") {
        Object.assign(loaded, raw);
      }
    } catch (e) {
      console.error("[Shixu] Failed to parse data.json, falling back to defaults:", e);
    }

    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.settings.hideDoneByView = Object.assign({}, DEFAULT_SETTINGS.hideDoneByView, loaded.hideDoneByView || {});
    this.settings.listColors = Object.assign({}, loaded.listColors || {});
    this.settings.listIcons = Object.assign({}, loaded.listIcons || {});
    this.settings.timerLogs = Object.assign({}, loaded.timerLogs || {});
    this.settings.activeTimer = loaded.activeTimer || null;

    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();

    this.registerView(VIEW_TYPE_SHIXU, (leaf) => new ShixuView(leaf, this.store, () => this.saveSettings()));

    this.addRibbonIcon("calendar-check", "打开任务面板", () => {
      void this.activate();
    });
    this.addCommand({ id: "open", name: "打开任务面板", callback: () => void this.activate() });
    this.addCommand({ id: "open-day", name: "打开我的一天", callback: () => void this.activate("day") });
    this.addCommand({ id: "open-list", name: "打开全部事项", callback: () => void this.activate("list") });
    this.addCommand({ id: "open-quadrant", name: "打开四象限", callback: () => void this.activate("quadrant") });
    this.addCommand({ id: "open-week", name: "打开我的一周", callback: () => void this.activate("week") });
    this.addCommand({ id: "open-month", name: "打开我的一月", callback: () => void this.activate("month") });
    this.addCommand({ id: "open-schedule", name: "打开日程时间轴", callback: () => void this.activate("schedule") });
    this.addCommand({ id: "open-stats", name: "打开统计复盘", callback: () => void this.activate("stats") });
    this.addCommand({ id: "open-timer", name: "打开计时统计", callback: () => void this.activate("timer") });
    this.addCommand({
      id: "quick-add",
      name: "快速新建事项",
      callback: () => {
        void (async () => {
          if (!this.store.lists.length) await this.store.load();
          new AddTaskModal(this.app, this.store, {}).open();
        })();
      },
    });
    this.addCommand({
      id: "copy-daily-report",
      name: "复制今日日报",
      callback: () => {
        void (async () => {
          if (!this.store.lists.length) await this.store.load();
          try {
            await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
            new Notice("今日日报已复制到剪贴板");
          } catch {
            new Notice("已生成日报");
          }
        })();
      },
    });

    const onVaultChange = (file: TAbstractFile, oldPath?: string) => {
      if (this.store.isSelfWrite(file.path) || (oldPath && this.store.isSelfWrite(oldPath))) return;
      const inTaskFolder = this.isInFolder(file.path, this.store.folder) || (oldPath ? this.isInFolder(oldPath, this.store.folder) : false);
      const inMemoFolder = this.isInFolder(file.path, this.store.memoFolder) || (oldPath ? this.isInFolder(oldPath, this.store.memoFolder) : false);
      if (!inTaskFolder && !inMemoFolder) return;
      this.scheduleReload(inTaskFolder);
    };

    this.registerEvent(this.app.vault.on("modify", (f) => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("create", (f) => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("delete", (f) => onVaultChange(f)));
    this.registerEvent(this.app.vault.on("rename", (f, oldPath) => onVaultChange(f, oldPath)));

    this.addSettingTab(new ShixuSettingTab(this.app, this));
  }

  onunload() {
    if (this.reloadTimer !== null) {
      window.clearTimeout(this.reloadTimer);
      this.reloadTimer = null;
    }
  }

  private isInFolder(filePath: string, folder: string): boolean {
    return filePath === folder || filePath.startsWith(folder + "/");
  }

  private scheduleReload(reloadTasks: boolean) {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      this.reloadTimer = null;
      void (async () => {
        if (reloadTasks) await this.store.load(false);
        this.store.trigger("update");
      })();
    }, 250);
  }

  private async activate(section?: Section) {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_SHIXU);
    if (leaves.length) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_SHIXU, active: true });
    }
    await workspace.revealLeaf(leaf);
    if (section && leaf.view instanceof ShixuView) {
      leaf.view.setSection(section);
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class ShixuSettingTab extends PluginSettingTab {
  plugin: ShixuPlugin;
  constructor(app: App, plugin: ShixuPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("sx-settings");

    new Setting(containerEl).setName("基础设置").setHeading();

    new Setting(containerEl)
      .setName("默认打开页面")
      .setDesc("每次打开插件时默认显示的视图（推荐「我的一天」）")
      .addDropdown((d) => {
        d.addOption("day", "我的一天")
          .addOption("list", "全部")
          .addOption("quadrant", "四象限")
          .addOption("schedule", "日程")
          .addOption("week", "我的一周")
          .addOption("month", "我的一月")
          .addOption("undated", "待排期")
          .addOption("repeat", "重复")
          .addOption("memo", "备忘录")
          .addOption("stats", "统计复盘")
          .addOption("timer", "计时统计");
        d.setValue(this.plugin.settings.defaultSection || "day");
        d.onChange((v) => {
          this.plugin.settings.defaultSection = v;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("事项文件夹")
      .setDesc("存放清单 Markdown 的目录，每个清单对应一个 .md 文件")
      .addText((t) =>
        t.setValue(this.plugin.settings.folder).onChange((v) => {
          this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
          void (async () => {
            await this.plugin.saveSettings();
            await this.plugin.store.load();
            this.plugin.store.trigger("update");
          })();
        })
      );

    new Setting(containerEl)
      .setName("备忘录文件夹")
      .setDesc("存放备忘录 Markdown 的目录，子文件夹即分类")
      .addText((t) =>
        t.setValue(this.plugin.settings.memoFolder).onChange((v) => {
          this.plugin.settings.memoFolder = v.trim() || DEFAULT_SETTINGS.memoFolder;
          void (async () => {
            await this.plugin.saveSettings();
            this.plugin.store.trigger("update");
          })();
        })
      );

    new Setting(containerEl)
      .setName("默认排序方式")
      .setDesc("重要优先：先重要紧急后到期日；时间优先：先到期日后重要紧急；手动排序：按拖拽顺序排列")
      .addDropdown((d) => {
        d.addOption("smart", "重要优先").addOption("time", "时间优先").addOption("manual", "手动排序");
        d.setValue(this.plugin.settings.sortMode || "smart");
        d.onChange((v) => {
          this.plugin.settings.sortMode = v as SortMode;
          void (async () => {
            await this.plugin.saveSettings();
            this.plugin.store.trigger("update");
          })();
        });
      });

    new Setting(containerEl)
      .setName("到期未完成自动顺延")
      .setDesc("展示层自动顺延到今天并累计“已顺延 N 天”，仅在操作任务时写回文件（启动与跨天 0 写入，避免多端同步冲突）")
      .addToggle((t) => {
        t.setValue(this.plugin.settings.autoPostpone !== false);
        t.onChange((v) => {
          this.plugin.settings.autoPostpone = v;
          void this.plugin.saveSettings().then(() => this.plugin.store.trigger("update"));
        });
      });

    new Setting(containerEl).setName("使用帮助与快捷语法").setHeading();
    const help = containerEl.createDiv("sx-help-box");

    const addSection = (title: string, items: string[]) => {
      help.createDiv("sx-help-title").setText(title);
      const ul = help.createEl("ul");
      for (const it of items) ul.createEl("li", { text: it });
    };

    addSection("1. 新建事项与自然语言语法", [
      "点击任意视图表头或卡片右侧「＋」按钮（或按快捷键 N），即可打开「新建事项」弹窗，一站式设置日期、时间、四象限、清单、重复、标签与备注",
      "弹窗标题栏同时支持自然语言解析：如「明天下午3点 提交方案 #项目 重要」「每天早上8点 吃药」",
    ]);

    addSection("2. 标签筛选与全量历史搜索", [
      "左侧导航栏底部（手机端在左上角 ☰ 抽屉中）集中展示所有 #标签，点击即可跨清单筛选对应事项",
      "顶部搜索框（快捷键 /）自动进行全量历史检索，输入关键词即可命中并展开所有历史已完成与待办事项（支持标题、备注、#标签与清单名）",
    ]);

    addSection("3. 鼠标、触控与快捷键", [
      "单击圆圈：完成 / 重新打开；右键或手机长按任务行：标记失败、快捷改期、移动清单、删除；双击标题：原地改名",
      "点击左侧清单图标或清单菜单：自定义 16 种图标与 12 种主题色；PC 端拖拽侧边栏清单可自由调整排序",
      "N 新建事项 ｜ / 全局搜索 ｜ ↑/↓ 切换任务 ｜ Space 完成/重开 ｜ Ctrl/Cmd + Z 多步撤销 ｜ Esc 关闭抽屉或清空搜索",
    ]);
  }
}
