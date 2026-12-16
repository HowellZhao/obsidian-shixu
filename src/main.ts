import { App, Notice, Plugin, PluginSettingTab, Setting, TAbstractFile, WorkspaceLeaf } from "obsidian";
import { KEYWORD_GROUPS, KeywordKey, QUICK_ADD_EXAMPLES, QUICK_ADD_KEYWORDS, QUICK_ADD_LANGS, QuickAddLang, setQuickAddLanguages } from "./dates";
import { resources, tr } from "./i18n";
import { AddTaskModal, ConfirmModal } from "./modals";
import { buildDailyMarkdownReport } from "./stats";
import {
  DEFAULT_SETTINGS,
  FieldNames,
  ShixuSettings,
  SortMode,
  TaskStore,
  getFieldNames,
  isValidFieldName,
  resolveInitialSettings,
  setInsertSpaceAfterDateEmoji,
  setFieldNames,
} from "./store";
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

    this.settings.fieldNames = Object.assign({}, loaded.fieldNames || DEFAULT_SETTINGS.fieldNames);
    this.settings.quickAddLanguages = [...(loaded.quickAddLanguages || DEFAULT_SETTINGS.quickAddLanguages)];

    // 首次启动：按此时的界面语言确定默认文件夹与字段名并立即保存，之后切换 Obsidian 语言也不会改变它们
    const initial = await resolveInitialSettings(loaded, (p) => this.app.vault.adapter.exists(p));
    if (Object.keys(initial).length) {
      Object.assign(this.settings, initial);
      await this.saveSettings();
    }
    setFieldNames(this.settings.fieldNames);
    setInsertSpaceAfterDateEmoji(this.settings.insertSpaceAfterDateEmoji);
    setQuickAddLanguages(this.settings.quickAddLanguages);

    this.store = new TaskStore(this.app, () => this.settings);
    this.store.saveSettings = () => this.saveSettings();

    this.registerView(VIEW_TYPE_SHIXU, (leaf) => new ShixuView(leaf, this.store, () => this.saveSettings()));

    this.addRibbonIcon("calendar-check", tr("command.openTaskPanel"), () => {
      void this.activate();
    });
    this.addCommand({ id: "open", name: tr("command.openTaskPanel"), callback: () => void this.activate() });
    this.addCommand({ id: "open-day", name: tr("command.openMyDay"), callback: () => void this.activate("day") });
    this.addCommand({ id: "open-list", name: tr("command.openAllTasks"), callback: () => void this.activate("list") });
    this.addCommand({ id: "open-quadrant", name: tr("command.openMatrix"), callback: () => void this.activate("quadrant") });
    this.addCommand({ id: "open-week", name: tr("command.openMyWeek"), callback: () => void this.activate("week") });
    this.addCommand({ id: "open-month", name: tr("command.openMyMonth"), callback: () => void this.activate("month") });
    this.addCommand({ id: "open-schedule", name: tr("command.openSchedule"), callback: () => void this.activate("schedule") });
    this.addCommand({ id: "open-stats", name: tr("command.openStatistics"), callback: () => void this.activate("stats") });
    this.addCommand({
      id: "quick-add",
      name: tr("command.quickAddTask"),
      callback: () => {
        void (async () => {
          if (!this.store.lists.length) await this.store.load();
          new AddTaskModal(this.app, this.store, {}).open();
        })();
      },
    });
    this.addCommand({
      id: "copy-daily-report",
      name: tr("common.copyDailyReport"),
      callback: () => {
        void (async () => {
          if (!this.store.lists.length) await this.store.load();
          try {
            await navigator.clipboard.writeText(buildDailyMarkdownReport(this.store));
            new Notice(tr("common.dailyReportCopiedToClipboard"));
          } catch {
            new Notice(tr("common.dailyReportGenerated"));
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

    new Setting(containerEl).setName(tr("settings.general")).setHeading();

    new Setting(containerEl)
      .setName(tr("settings.defaultView"))
      .setDesc(tr("settings.defaultViewDesc"))
      .addDropdown((d) => {
        d.addOption("day", tr("common.myDay"))
          .addOption("list", tr("common.all"))
          .addOption("quadrant", tr("common.matrix"))
          .addOption("schedule", tr("common.schedule"))
          .addOption("week", tr("common.myWeek"))
          .addOption("month", tr("common.myMonth"))
          .addOption("undated", tr("common.unscheduled"))
          .addOption("repeat", tr("common.recurring"))
          .addOption("memo", tr("common.memos"))
          .addOption("stats", tr("common.statistics"));
        d.setValue(this.plugin.settings.defaultSection || "day");
        d.onChange((v) => {
          this.plugin.settings.defaultSection = v;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(tr("settings.taskFolder"))
      .setDesc(tr("settings.taskFolderDesc"))
      .addText((t) =>
        t.setPlaceholder(DEFAULT_SETTINGS.folder).setValue(this.plugin.settings.folder).onChange((v) => {
          this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
          void (async () => {
            await this.plugin.saveSettings();
            await this.plugin.store.load();
            this.plugin.store.trigger("update");
          })();
        })
      );

    new Setting(containerEl)
      .setName(tr("settings.memoFolder"))
      .setDesc(tr("settings.memoFolderDesc"))
      .addText((t) =>
        t.setPlaceholder(DEFAULT_SETTINGS.memoFolder).setValue(this.plugin.settings.memoFolder).onChange((v) => {
          this.plugin.settings.memoFolder = v.trim() || DEFAULT_SETTINGS.memoFolder;
          void (async () => {
            await this.plugin.saveSettings();
            this.plugin.store.trigger("update");
          })();
        })
      );

    new Setting(containerEl)
      .setName(tr("settings.defaultSortOrder"))
      .setDesc(
        tr("settings.sortOrderDesc")
      )
      .addDropdown((d) => {
        d.addOption("smart", tr("common.priorityFirst")).addOption("time", tr("common.dateFirst")).addOption("manual", tr("common.manual"));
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
      .setName(tr("settings.autoPostponeOverdueTasks"))
      .setDesc(
        tr("settings.autoPostponeDesc")
      )
      .addToggle((t) => {
        t.setValue(this.plugin.settings.autoPostpone !== false);
        t.onChange((v) => {
          this.plugin.settings.autoPostpone = v;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(tr("settings.setCreatedDate"))
      .setDesc(tr("settings.setCreatedDateDesc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.setCreatedDate);
        toggle.onChange((v) => {
          this.plugin.settings.setCreatedDate = v;
          void this.plugin.saveSettings();
        });
      });

    this.displayFieldSettings(containerEl);
    this.displayKeywordSettings(containerEl);

    new Setting(containerEl).setName(tr("settings.helpQuickSyntax")).setHeading();
    const help = containerEl.createDiv("sx-help-box");

    const addSection = (title: string, items: string[]) => {
      help.createDiv("sx-help-title").setText(title);
      const ul = help.createEl("ul");
      for (const it of items) ul.createEl("li", { text: it });
    };

    for (const sec of tr("help.sections", { returnObjects: true })) addSection(sec.title, sec.items);
  }

  /** Markdown 行内字段名设置：离开输入框（change 事件）时才提交，并重写受影响的清单文件 */
  private displayFieldSettings(containerEl: HTMLElement) {
    new Setting(containerEl).setName(tr("settings.fieldsHeading")).setDesc(tr("settings.fieldsDesc")).setHeading();

    const inputs: Partial<Record<keyof FieldNames, HTMLInputElement>> = {};
    const defaults = DEFAULT_SETTINGS.fieldNames;
    const defaultList = [defaults.important, defaults.urgent, defaults.postponed, defaults.yes].join(tr("common.listSeparator"));
    new Setting(containerEl)
      .setName(tr("settings.fieldsReset"))
      .setDesc(tr("settings.fieldsResetDesc", { names: defaultList }))
      .addButton((button) =>
        button.setButtonText(tr("settings.fieldsResetButton")).setIcon("rotate-ccw").onClick(() => {
          new ConfirmModal(this.app, {
            title: tr("settings.fieldsReset"),
            message: tr("settings.fieldsResetConfirm", { names: defaultList }),
            confirmText: tr("settings.fieldsResetButton"),
            onConfirm: () => this.resetFieldNames(inputs),
          }).open();
        })
      );

    const rows: { key: keyof FieldNames; name: string; desc: string }[] = [
      { key: "important", name: tr("settings.fieldImportant"), desc: tr("settings.fieldImportantDesc") },
      { key: "urgent", name: tr("settings.fieldUrgent"), desc: tr("settings.fieldUrgentDesc") },
      { key: "postponed", name: tr("settings.fieldPostponed"), desc: tr("settings.fieldPostponedDesc") },
      { key: "yes", name: tr("settings.fieldYes"), desc: tr("settings.fieldYesDesc") },
    ];
    for (const row of rows) {
      const defaults = tr("settings.fieldDefaults", {
        en: resources.en.translation.defaults.fields[row.key],
        zh: resources.zh.translation.defaults.fields[row.key],
      });
      new Setting(containerEl).setName(row.name).setDesc(`${row.desc} ${defaults}`).addText((text) => {
        text.setPlaceholder(DEFAULT_SETTINGS.fieldNames[row.key]).setValue(this.plugin.settings.fieldNames[row.key]);
        inputs[row.key] = text.inputEl;
        text.inputEl.addEventListener("change", () => {
          void this.commitFieldName(row.key, text.inputEl);
        });
      });
    }

    new Setting(containerEl)
      .setName(tr("settings.insertSpaceAfterDateEmoji"))
      .setDesc(tr("settings.insertSpaceAfterDateEmojiDesc"))
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.insertSpaceAfterDateEmoji);
        toggle.onChange((v) => {
          this.plugin.settings.insertSpaceAfterDateEmoji = v;
          setInsertSpaceAfterDateEmoji(v);
          void this.plugin.saveSettings();
        });
      });
  }

  private async resetFieldNames(inputs: Partial<Record<keyof FieldNames, HTMLInputElement>>) {
    const next: FieldNames = { ...DEFAULT_SETTINGS.fieldNames };
    for (const key of Object.keys(next) as (keyof FieldNames)[]) {
      const input = inputs[key];
      if (input) input.value = next[key];
    }
    const current = getFieldNames();
    if ((Object.keys(next) as (keyof FieldNames)[]).every((k) => next[k] === current[k])) return;
    this.plugin.settings.fieldNames = next;
    await this.plugin.saveSettings();
    await this.plugin.store.applyFieldNames(next);
  }

  private async commitFieldName(key: keyof FieldNames, input: HTMLInputElement) {
    const current = getFieldNames();
    const value = input.value.trim() || DEFAULT_SETTINGS.fieldNames[key];
    if (value === current[key]) {
      input.value = value;
      return;
    }
    const next: FieldNames = { ...current, [key]: value };
    const names = [next.important, next.urgent, next.postponed].map((n) => n.toLowerCase());
    if (!isValidFieldName(value) || new Set(names).size !== names.length) {
      new Notice(tr("settings.fieldInvalid"));
      input.value = current[key];
      return;
    }
    input.value = value;
    this.plugin.settings.fieldNames = next;
    await this.plugin.saveSettings();
    await this.plugin.store.applyFieldNames(next);
  }

  /** 快捷输入解析语言：每种语言一个开关，说明中列出该语言识别的关键词与写法 */
  private displayKeywordSettings(containerEl: HTMLElement) {
    new Setting(containerEl).setName(tr("settings.quickAddHeading")).setDesc(tr("settings.quickAddDesc")).setHeading();

    for (const l of QUICK_ADD_LANGS) {
      new Setting(containerEl)
        .setName(tr(`settings.quickAddLang.${l}`))
        .setDesc(this.quickAddLanguageDesc(l))
        .addToggle((toggle) => {
          toggle.setValue(this.plugin.settings.quickAddLanguages.includes(l));
          toggle.onChange((on) => {
            const set = new Set(this.plugin.settings.quickAddLanguages);
            if (on) set.add(l);
            else set.delete(l);
            this.plugin.settings.quickAddLanguages = QUICK_ADD_LANGS.filter((x) => set.has(x));
            setQuickAddLanguages(this.plugin.settings.quickAddLanguages);
            void this.plugin.saveSettings();
          });
        });
    }
  }

  /** 由内置关键词表生成说明，保证与实际识别的关键词一致 */
  private quickAddLanguageDesc(l: QuickAddLang): DocumentFragment {
    const kw = QUICK_ADD_KEYWORDS[l];
    const sep = tr("common.listSeparator");
    // “下/本/每”与单位词只作为组合写法的一部分，以示例形式展示
    const structural = new Set<KeywordKey>(["next", "this", "every", "unitDay", "unitWeek", "unitMonth", "unitYear"]);
    const lines = KEYWORD_GROUPS.map(({ group, keys }) => {
      const words = keys.filter((k) => !structural.has(k)).flatMap((k) => kw[k]);
      const examples = group === "weekdays" || group === "repeat" ? QUICK_ADD_EXAMPLES[l][group] : [];
      return tr("settings.quickAddLine", {
        label: tr(`settings.quickAddGroup.${group}`),
        items: words.join(sep) + (examples.length ? tr("settings.quickAddExampleSuffix", { examples: examples.join(sep) }) : ""),
      });
    });
    lines.push(tr("settings.quickAddLine", { label: tr("settings.quickAddGroup.times"), items: QUICK_ADD_EXAMPLES[l].times.join(sep) }));
    return createFragment((frag) => {
      for (const line of lines) frag.createDiv({ text: line });
    });
  }

}
