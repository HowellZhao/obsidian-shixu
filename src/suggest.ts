import { AbstractInputSuggest, App, TFolder } from "obsidian";

/** 设置页中的文件夹输入框：输入时按路径模糊匹配库中已有的文件夹，选中后调用 onPick */
export class FolderSuggest extends AbstractInputSuggest<TFolder> {
  constructor(
    app: App,
    private readonly inputEl: HTMLInputElement,
    private readonly onPick?: (folder: TFolder) => void
  ) {
    super(app, inputEl);
  }

  protected getSuggestions(query: string): TFolder[] {
    const q = query.trim().toLowerCase();
    return this.app.vault
      .getAllFolders(true)
      .filter((f) => f.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  renderSuggestion(folder: TFolder, el: HTMLElement): void {
    el.setText(folder.path);
  }

  selectSuggestion(folder: TFolder): void {
    this.setValue(folder.path);
    this.inputEl.trigger("input");
    this.close();
    this.onPick?.(folder);
  }
}
