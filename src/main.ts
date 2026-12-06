import { Plugin, WorkspaceLeaf } from "obsidian";
import { DEFAULT_SETTINGS, ShixuSettings, TaskStore } from "./store";
import { ShixuView, VIEW_TYPE_SHIXU } from "./view";

export default class ShixuPlugin extends Plugin {
  settings: ShixuSettings = { ...DEFAULT_SETTINGS };
  store!: TaskStore;

  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();

    this.registerView(VIEW_TYPE_SHIXU, (leaf) => new ShixuView(leaf, this.store, () => this.saveSettings()));

    this.addRibbonIcon("calendar-check", "打开时序", () => this.activate());
    this.addCommand({ id: "open", name: "打开时序", callback: () => this.activate() });
    this.addCommand({ id: "quick-add", name: "快速添加事项到“全部”", callback: () => this.quickAdd() });

    // 文件在外部被修改（包括坚果云同步）时刷新
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file.path.startsWith(this.store.folder)) this.store.load().then(() => this.store.trigger("update"));
      })
    );

    this.addSettingTab(new ShixuSettingTab(this.app, this));
  }

  onunload() {}

  private async activate() {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_SHIXU);
    if (leaves.length) leaf = leaves[0];
    else {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_SHIXU, active: true });
    }
    workspace.revealLeaf(leaf);
  }

  private async quickAdd() {
    await this.activate();
    const input = this.app.workspace.getActiveViewOfType(ShixuView)?.contentEl.querySelector(".sx-quickadd input") as HTMLInputElement | null;
    input?.focus();
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

import { PluginSettingTab, Setting } from "obsidian";
class ShixuSettingTab extends PluginSettingTab {
  plugin: ShixuPlugin;
  constructor(app: any, plugin: ShixuPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName("事项文件夹").setDesc("vault 内存放清单 Markdown 的文件夹，每个清单一个文件").addText((t) =>
      t.setValue(this.plugin.settings.folder).onChange(async (v) => {
        this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
        await this.plugin.saveSettings();
        await this.plugin.store.load();
        this.plugin.store.trigger("update");
      })
    );
    new Setting(containerEl)
      .setName("事项排序")
      .setDesc("重要优先：先按重要紧急程度，再到期时间；时间优先：先到期时间，再重要紧急程度")
      .addDropdown((d) => {
        d.addOption("smart", "重要优先").addOption("time", "时间优先");
        d.setValue(this.plugin.settings.sortMode === "time" ? "time" : "smart");
        d.onChange(async (v) => {
          this.plugin.settings.sortMode = v as "smart" | "time";
          await this.plugin.saveSettings();
          this.plugin.store.trigger("update");
        });
      });
    new Setting(containerEl)
      .setName("到期未完成自动顺延")
      .setDesc("打开时自动把过期未完成的事项顺延到今天，并累计“已顺延 N 天”（关闭则保留原到期日，仅在“今天”里显示）")
      .addToggle((t) => {
        t.setValue(this.plugin.settings.autoPostpone !== false);
        t.onChange(async (v) => {
          this.plugin.settings.autoPostpone = v;
          await this.plugin.saveSettings();
        });
      });
  }
}
