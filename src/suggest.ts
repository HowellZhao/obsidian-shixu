// 输入框自动补全：基于 Obsidian 原生 AbstractInputSuggest（标签补全等）
import { AbstractInputSuggest, App } from "obsidian";
import { TaskStore } from "./store";

const TAG_SEPARATOR = /[\s,，]/;

export class TagSuggest extends AbstractInputSuggest<string> {
  private isOpen = false;
  private lastSelectEvent: Event | null = null;

  /**
   * @param multi true：输入框可含多个标签（新建弹窗），补全光标处的标签；false：一次一个标签（详情抽屉），选中即通过 onPick 添加
   * @param exclude 不再建议的标签（已添加的标签）
   */
  constructor(
    app: App,
    private inputEl: HTMLInputElement,
    private store: TaskStore,
    private opts: { multi: boolean; exclude?: () => string[]; onPick?: (tag: string) => void }
  ) {
    super(app, inputEl);
    this.limit = 20;
  }

  /** 该按键是否由候选列表处理（列表已打开，或本次按键刚选中了候选项）：此时外层不应再响应 Enter / Escape */
  consumes(ev: KeyboardEvent): boolean {
    return this.isOpen || ev.defaultPrevented || this.lastSelectEvent === ev;
  }

  open() {
    super.open();
    this.isOpen = true;
    this.inputEl.addClass("is-suggesting");
  }

  close() {
    super.close();
    this.isOpen = false;
    this.inputEl.removeClass("is-suggesting");
  }

  /** 光标所在标签片段的起止位置 */
  private currentToken(): { start: number; end: number; text: string } {
    const value = this.inputEl.value;
    if (!this.opts.multi) return { start: 0, end: value.length, text: value.trim() };
    const caret = this.inputEl.selectionStart ?? value.length;
    let start = caret;
    while (start > 0 && !TAG_SEPARATOR.test(value[start - 1])) start--;
    let end = caret;
    while (end < value.length && !TAG_SEPARATOR.test(value[end])) end++;
    return { start, end, text: value.slice(start, end) };
  }

  protected getSuggestions(): string[] {
    const raw = this.currentToken().text;
    const query = raw.replace(/^#+/, "").toLowerCase();
    // 至少输入一个字符，或单独输入「#」以列出全部标签
    if (!query && !raw.startsWith("#")) return [];

    const taken = new Set((this.opts.exclude?.() ?? []).map((t) => t.toLowerCase()));
    if (this.opts.multi) {
      for (const part of this.inputEl.value.split(TAG_SEPARATOR)) {
        const t = part.replace(/^#+/, "").toLowerCase();
        if (t && t !== query) taken.add(t);
      }
    }

    const prefix: string[] = [];
    const contains: string[] = [];
    for (const { tag } of this.store.allTags()) {
      const lower = tag.toLowerCase();
      if (taken.has(lower)) continue;
      if (lower.startsWith(query)) prefix.push(tag);
      else if (lower.includes(query)) contains.push(tag);
    }
    return [...prefix, ...contains];
  }

  renderSuggestion(tag: string, el: HTMLElement) {
    el.setText(`#${tag}`);
  }

  selectSuggestion(tag: string, evt: MouseEvent | KeyboardEvent) {
    this.lastSelectEvent = evt;
    if (this.opts.multi) {
      const value = this.inputEl.value;
      const { start, end } = this.currentToken();
      const rest = value.slice(end).replace(/^[\s,，]+/, "");
      const inserted = `#${tag} `;
      this.inputEl.value = value.slice(0, start) + inserted + rest;
      const caret = start + inserted.length;
      this.inputEl.setSelectionRange(caret, caret);
    } else {
      this.inputEl.value = "";
      this.opts.onPick?.(tag);
    }
    this.close();
  }
}
