import { Notice, Plugin, PluginSettingTab, Setting, TAbstractFile, WorkspaceLeaf } from "obsidian";
import { buildDailyMarkdownReport } from "./stats";
import { AddTaskModal } from "./modals";
import { DEFAULT_SETTINGS, ShixuSettings, SortMode, TaskStore } from "./store";
import { Section, ShixuView, VIEW_TYPE_SHIXU } from "./view";

export default class ShixuPlugin extends Plugin {
  settings: ShixuSettings = { ...DEFAULT_SETTINGS };
  store!: TaskStore;
  private reloadTimer: number | null = null;

  async onload() {
    let loaded: any = {};
    try {
      const raw = await this.loadData();
      if (raw && typeof raw === "object") loaded = raw;
    } catch (e) {
      console.error("[时序] data.json 解析异常，已自动回退默认配置:", e);
    }
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.settings.hideDoneByView = Object.assign({}, DEFAULT_SETTINGS.hideDoneByView, loaded.hideDoneByView || {});
    this.settings.listColors = Object.assign({}, loaded.listColors || {});
    this.settings.listIcons = Object.assign({}, loaded.listIcons || {});

    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();

    this.registerView(VIEW_TYPE_SHIXU, (leaf) => new ShixuView(leaf, this.store, () => this.saveSettings()));

    this.addRibbonIcon("calendar-check", "打开时序", () => this.activate());
    this.addCommand({ id: "open", name: "打开时序", callback: () => this.activate() });
    this.addCommand({ id: "open-day", name: "打开我的一天", callback: () => this.activate("day") });
    this.addCommand({ id: "open-list", name: "打开全部事项", callback: () => this.activate("list") });
    this.addCommand({ id: "open-quadrant", name: "打开四象限", callback: () => this.activate("quadrant") });
    this.addCommand({ id: "open-week", name: "打开我的一周", callback: () => this.activate("week") });
    this.addCommand({ id: "open-month", name: "打开我的一月", callback: () => this.activate("month") });
    this.addCommand({ id: "open-schedule", name: "打开日程时间轴", callback: () => this.activate("schedule") });
    this.addCommand({ id: "open-stats", name: "打开统计复盘", callback: () => this.activate("stats") });
    this.addCommand({
      id: "quick-add",
      name: "快速新建事项",
      callback: async () => {
        if (!this.store.lists.length) await this.store.load();
        new AddTaskModal(this.app, this.store, {}).open();
      },
    });
    this.addCommand({
      id: "copy-daily-report",
      name: "复制今日日报",
      callback: async () => {
        if (!this.store.lists.length) await this.store.load();
        try {
          await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
          new Notice("今日日报已复制到剪贴板");
        } catch {
          new Notice("已生成日报");
        }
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
    this.reloadTimer = window.setTimeout(async () => {
      this.reloadTimer = null;
      if (reloadTasks) await this.store.load(false);
      this.store.trigger("update");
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
    workspace.revealLeaf(leaf);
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
  constructor(app: any, plugin: ShixuPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("sx-settings");

    containerEl.createEl("h2", { text: "时序 · 基础设置" });

    new Setting(containerEl)
      .setName("默认打开页面")
      .setDesc("每次打开时序插件时默认显示的视图（推荐「我的一天」）")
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
          .addOption("stats", "统计复盘");
        d.setValue(this.plugin.settings.defaultSection || "day");
        d.onChange(async (v) => {
          this.plugin.settings.defaultSection = v;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("事项文件夹")
      .setDesc("存放清单 Markdown 的目录，每个清单对应一个 .md 文件")
      .addText((t) =>
        t.setValue(this.plugin.settings.folder).onChange(async (v) => {
          this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
          await this.plugin.saveSettings();
          await this.plugin.store.load();
          this.plugin.store.trigger("update");
        })
      );

    new Setting(containerEl)
      .setName("备忘录文件夹")
      .setDesc("存放备忘录 Markdown 的目录，子文件夹即分类")
      .addText((t) =>
        t.setValue(this.plugin.settings.memoFolder).onChange(async (v) => {
          this.plugin.settings.memoFolder = v.trim() || DEFAULT_SETTINGS.memoFolder;
          await this.plugin.saveSettings();
          this.plugin.store.trigger("update");
        })
      );

    new Setting(containerEl)
      .setName("默认排序方式")
      .setDesc("重要优先：先重要紧急后到期日；时间优先：先到期日后重要紧急；手动排序：按拖拽顺序排列")
      .addDropdown((d) => {
        d.addOption("smart", "重要优先").addOption("time", "时间优先").addOption("manual", "手动排序");
        d.setValue(this.plugin.settings.sortMode || "smart");
        d.onChange(async (v) => {
          this.plugin.settings.sortMode = v as SortMode;
          await this.plugin.saveSettings();
          this.plugin.store.trigger("update");
        });
      });

    new Setting(containerEl)
      .setName("到期未完成自动顺延")
      .setDesc("打开及午夜跨天时自动把过期未完成的事项顺延到今天，并累计“已顺延 N 天”")
      .addToggle((t) => {
        t.setValue(this.plugin.settings.autoPostpone !== false);
        t.onChange(async (v) => {
          this.plugin.settings.autoPostpone = v;
          await this.plugin.saveSettings();
        });
      });

    containerEl.createEl("h2", { text: "使用帮助与快捷语法" });
    const help = containerEl.createDiv("sx-help-box");

    const addSection = (title: string, items: string[]) => {
      help.createEl("h3", { text: title });
      const ul = help.createEl("ul");
      for (const it of items) ul.createEl("li", { text: it });
    };

    addSection("1. 新建事项与自然语言语法", [
      "点击任意视图表头或卡片右侧「＋」按钮（或按快捷键 N），即可打开时光序风格「新建事项」弹窗，一站式设置日期、时间、四象限、清单、重复、标签与备注",
      "弹窗标题栏同时支持自然语言解析：如「明天下午3点 提交方案 #项目 重要」「每天早上8点 吃药」",
    ]);

    addSection("2. 长期使用与全量历史搜索", [
      "所有历史记录原样保留在对应清单 Markdown 文件中，无需拆文件归档；已完成分组默认折叠并分页加载，万条记录依然流畅",
      "顶部搜索框（快捷键 /）自动进行全量历史检索，输入关键词即可命中并展开所有历史已完成与待办事项（支持标题、备注、#标签与清单名）",
    ]);

    addSection("3. 鼠标与键盘快捷键", [
      "单击圆圈：完成 / 重新打开；右键任务行：标记失败、快捷改期、移动清单、删除；双击标题：原地改名",
      "点击左侧清单图标或清单菜单：自定义 16 种图标与 12 种主题色；拖拽侧边栏清单可自由调整排序",
      "N 新建事项 ｜ / 全局搜索 ｜ ↑/↓ 切换任务 ｜ Space 完成/重开 ｜ Ctrl/Cmd + Z 多步撤销 ｜ Esc 关闭抽屉或清空搜索",
    ]);
  }
}
