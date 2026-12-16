// 统一弹窗组件 v5.4：时光序风格精致「新建事项」弹窗（自动伸缩备注框+浅色属性区分+多天起止日期+四象限胶囊+创建并完成）、文本输入、删除确认、清单外观选择器
import { App, Modal, Notice, setIcon } from "obsidian";
import { addDays, diffDays, fmtDate, humanDate, humanRepeat, parseDate, parseDateOrToday, parseSmartInput, today } from "./dates";
import { LIST_ICONS, PALETTE, TaskStore } from "./store";
import { TagSuggest } from "./suggest";

export function isImeEvent(ev: KeyboardEvent): boolean {
  return ev.isComposing || ev.key === "Process";
}

/** 备注输入框按文字内容自动伸缩高度（零内联 style 赋值，完全合规 Obsidian 审核规范） */
export function autoSizeTextarea(el: HTMLTextAreaElement, minPx = 56, maxPx = 280) {
  const apply = (val: string) => {
    const maybe = el as HTMLTextAreaElement & { setCssProps?: (props: Record<string, string>) => void };
    if (typeof maybe.setCssProps === "function") {
      maybe.setCssProps({ "--sx-ta-h": val });
    } else {
      el.style.setProperty("--sx-ta-h", val);
    }
  };
  apply("0px");
  const sh = el.scrollHeight || minPx;
  const next = Math.max(minPx, Math.min(maxPx, sh));
  apply(`${next}px`);
  el.toggleClass("is-overflow", sh > maxPx);
}

/** 渲染智能解析实时预览标签（仅在用户输入了可识别关键词时浮现） */
export function renderSmartPreview(container: HTMLElement, raw: string) {
  container.empty();
  const v = raw.trim();
  if (!v) {
    container.addClass("sx-hidden");
    return;
  }
  const p = parseSmartInput(v);
  const chips: { text: string; cls: string }[] = [];
  if (p.due) chips.push({ text: `📅 ${humanDate(p.due)}`, cls: "sx-chip-date" });
  if (p.time) chips.push({ text: `⏰ ${p.time}`, cls: "sx-chip-time" });
  if (p.repeat) chips.push({ text: `🔁 ${humanRepeat(p.repeat)}`, cls: "sx-chip-repeat" });
  if (p.important && p.urgent) chips.push({ text: "重要且紧急", cls: "sx-chip-q1" });
  else if (p.important) chips.push({ text: "重要", cls: "sx-chip-q2" });
  else if (p.urgent) chips.push({ text: "紧急", cls: "sx-chip-q3" });
  for (const tag of p.tags) chips.push({ text: `#${tag}`, cls: "sx-chip-tag" });

  if (!chips.length) {
    container.addClass("sx-hidden");
    return;
  }
  container.removeClass("sx-hidden");
  for (const c of chips) {
    container.createSpan("sx-smart-chip " + c.cls).setText(c.text);
  }
}

/** 将一组胶囊按钮变为单选组：方向键 / Home / End / 数字键切换选中项，仅选中项可通过 Tab 聚焦（roving tabindex） */
export function initPillGroup(group: HTMLElement) {
  group.setAttr("role", "radiogroup");
  group.addEventListener("keydown", (ev) => {
    const pills = Array.from(group.querySelectorAll<HTMLButtonElement>("button.sx-add-pill"));
    const cur = pills.indexOf(ev.target as HTMLButtonElement);
    if (cur < 0 || !pills.length) return;
    let next: number;
    switch (ev.key) {
      case "ArrowLeft":
      case "ArrowUp":
        next = (cur - 1 + pills.length) % pills.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = (cur + 1) % pills.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = pills.length - 1;
        break;
      default:
        // 数字键：1-9 按从左到右的序号选中；0 选中默认项（目前默认项总是最后一个：「无日期」/「普通」）
        if (/^[0-9]$/.test(ev.key)) {
          const n = Number(ev.key);
          next = n === 0 ? pills.length - 1 : n - 1;
          if (next >= pills.length) return;
          break;
        }
        return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    ev.preventDefault();
    // 避免外层视图把方向键当作任务列表上下切换
    ev.stopPropagation();
    pills[next].click();
    pills[next].focus();
  });
}

/** 将一组操作按钮变为工具栏：方向键 / Home / End 只移动焦点（不触发按钮），整组只占一个 Tab 位（roving tabindex） */
export function initToolbarGroup(group: HTMLElement, buttons: HTMLButtonElement[], tabStop = 0, onFocusIndex?: (index: number) => void) {
  group.setAttr("role", "toolbar");
  const setTabStop = (index: number) => buttons.forEach((b, i) => (b.tabIndex = i === index ? 0 : -1));
  setTabStop(Math.min(Math.max(tabStop, 0), buttons.length - 1));
  buttons.forEach((b, i) =>
    b.addEventListener("focus", () => {
      setTabStop(i);
      onFocusIndex?.(i);
    })
  );
  group.addEventListener("keydown", (ev) => {
    const cur = buttons.indexOf(ev.target as HTMLButtonElement);
    if (cur < 0 || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    let next: number;
    switch (ev.key) {
      case "ArrowLeft":
      case "ArrowUp":
        next = (cur - 1 + buttons.length) % buttons.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = (cur + 1) % buttons.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = buttons.length - 1;
        break;
      default:
        return;
    }
    ev.preventDefault();
    // 避免外层视图把方向键当作任务列表上下切换
    ev.stopPropagation();
    buttons[next].focus();
  });
}

/** 胶囊文字：附带不可见的加粗副本（见 .sx-pill-label::after），按加粗宽度预留空间，切换选中时不抖动 */
export function createPillLabel(pill: HTMLElement, text: string) {
  const label = pill.createSpan("sx-pill-label");
  label.setText(text);
  label.setAttr("data-text", text);
  return label;
}

/** 同步胶囊组选中状态（样式 + ARIA + tabindex）；无选中项时首个胶囊可聚焦 */
export function syncPillGroup(pills: HTMLButtonElement[], isOn: (i: number) => boolean) {
  const states = pills.map((_, i) => isOn(i));
  const tabIdx = Math.max(0, states.indexOf(true));
  pills.forEach((el, i) => {
    el.setAttr("role", "radio");
    el.toggleClass("is-on", states[i]);
    el.setAttr("aria-checked", states[i] ? "true" : "false");
    el.tabIndex = i === tabIdx ? 0 : -1;
  });
}

export class TextPromptModal extends Modal {
  constructor(
    app: App,
    private opts: {
      title: string;
      placeholder?: string;
      initial?: string;
      confirmText?: string;
      onSubmit: (value: string) => void | Promise<void>;
    }
  ) {
    super(app);
  }

  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-modal");
    this.titleEl.setText(this.opts.title);

    const input = this.contentEl.createEl("input", {
      cls: "sx-modal-input",
      type: "text",
      placeholder: this.opts.placeholder || "",
      value: this.opts.initial || "",
    });

    const submit = async () => {
      const v = input.value.trim();
      if (!v) return;
      this.close();
      await this.opts.onSubmit(v);
    };

    input.addEventListener("keydown", (ev) => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        void submit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        this.close();
      }
    });

    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", { cls: "sx-btn", text: "取消" }).addEventListener("click", () => this.close());
    btns.createEl("button", { cls: "sx-btn-primary", text: this.opts.confirmText || "确定" }).addEventListener("click", () => void submit());

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  }

  onClose() {
    this.contentEl.empty();
  }
}

export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private opts: {
      title: string;
      message: string;
      confirmText?: string;
      danger?: boolean;
      onConfirm: () => void | Promise<void>;
    }
  ) {
    super(app);
  }

  onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("sx-modal");
    this.titleEl.setText(this.opts.title);
    this.contentEl.createDiv("sx-modal-msg").setText(this.opts.message);

    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", { cls: "sx-btn", text: "取消" }).addEventListener("click", () => this.close());
    const okBtn = btns.createEl("button", {
      cls: this.opts.danger ? "sx-btn sx-btn-danger-solid" : "sx-btn-primary",
      text: this.opts.confirmText || "确定",
    });
    okBtn.addEventListener("click", () => {
      this.close();
      void this.opts.onConfirm();
    });
    window.setTimeout(() => okBtn.focus(), 30);
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** 仿时光序：清单图标与主题色自定义弹窗（含实时预览、16 图标、12 主题色） */
export class ListAppearanceModal extends Modal {
  constructor(app: App, private store: TaskStore, private listName: string) {
    super(app);
  }

  onOpen() {
    this.contentEl.empty();
    this.contentEl.classList.add("sx-modal", "sx-appear-modal");
    this.titleEl.setText("清单外观");

    let selColor = this.store.colorOf(this.listName);
    let selIcon = this.store.iconOf(this.listName);

    const colorNames: Record<string, string> = {
      blue: "湖蓝", green: "翠绿", purple: "紫罗兰", orange: "暖橙",
      teal: "青碧", rose: "玫红", indigo: "靛蓝", amber: "琥珀",
      pink: "樱粉", sky: "天青", emerald: "森绿", slate: "雅灰",
    };

    const preview = this.contentEl.createDiv("sx-appear-preview");
    const renderPreview = () => {
      preview.empty();
      const badge = preview.createDiv("sx-appear-badge c-" + selColor);
      setIcon(badge, selIcon);
      const info = preview.createDiv("sx-appear-info");
      info.createDiv("sx-appear-name").setText(this.listName);
      info.createDiv("sx-appear-sub").setText(`主题色：${colorNames[selColor] || selColor}`);
    };
    renderPreview();

    this.contentEl.createDiv("sx-appear-sec-title").setText("主题色");
    const colorGrid = this.contentEl.createDiv("sx-appear-colors");
    const colorBtns: { c: string; el: HTMLButtonElement }[] = [];
    for (const c of PALETTE) {
      const taken = this.store.lists.filter((l) => l.name !== this.listName && this.store.colorOf(l.name) === c).map((l) => l.name);
      const b = colorGrid.createEl("button", {
        cls: "sx-appear-swatch c-" + c + (c === selColor ? " is-on" : ""),
        title: (colorNames[c] || c) + (taken.length ? `（已用于「${taken.join("、")}」）` : ""),
      });
      b.setText(c === selColor ? "✓" : "");
      b.addEventListener("click", () => {
        selColor = c;
        for (const item of colorBtns) {
          item.el.toggleClass("is-on", item.c === selColor);
          item.el.setText(item.c === selColor ? "✓" : "");
        }
        iconGrid.className = "sx-appear-icons c-" + selColor;
        renderPreview();
      });
      colorBtns.push({ c, el: b });
    }

    this.contentEl.createDiv("sx-appear-sec-title").setText("图标");
    const iconGrid = this.contentEl.createDiv("sx-appear-icons c-" + selColor);
    const iconBtns: { id: string; el: HTMLButtonElement }[] = [];
    for (const ic of LIST_ICONS) {
      const b = iconGrid.createEl("button", {
        cls: "sx-appear-icon-btn" + (ic.id === selIcon ? " is-on" : ""),
        title: ic.label,
      });
      setIcon(b, ic.id);
      b.addEventListener("click", () => {
        selIcon = ic.id;
        for (const item of iconBtns) item.el.toggleClass("is-on", item.id === selIcon);
        renderPreview();
      });
      iconBtns.push({ id: ic.id, el: b });
    }

    const btns = this.contentEl.createDiv("sx-modal-btns");
    btns.createEl("button", { cls: "sx-btn", text: "取消" }).addEventListener("click", () => this.close());
    btns.createEl("button", { cls: "sx-btn-primary", text: "应用" }).addEventListener("click", () => {
      void (async () => {
        await this.store.setListAppearance(this.listName, selColor, selIcon);
        this.close();
      })();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** 仿时光序旗舰级「新建事项」弹窗：自动伸缩备注框 + 柔和浅色属性区分 + 起止多天日期 + 四象限 + 创建并完成 */
export class AddTaskModal extends Modal {
  private tagSuggest: TagSuggest | null = null;
  constructor(
    app: App,
    private store: TaskStore,
    private opts: {
      dateStr?: string;
      startDateStr?: string;
      timeStr?: string;
      repeat?: string;
      important?: boolean;
      urgent?: boolean;
      defaultList?: string | null;
      defaultTag?: string | null;
      onDone?: (listName: string) => void;
    }
  ) {
    super(app);
  }

  onOpen() {
    this.contentEl.empty();
    this.contentEl.classList.add("sx-modal", "sx-addmodal");
    this.titleEl.setText("新建事项");

    // 1. 标题与自适应高度备注输入卡片（无干扰极简输入）
    const editorCard = this.contentEl.createDiv("sx-add-editor-card");
    const input = editorCard.createEl("input", {
      cls: "sx-add-title-inp",
      type: "text",
      placeholder: "",
    });
    const preview = editorCard.createDiv("sx-smart-preview");
    preview.addClass("sx-hidden");
    input.addEventListener("input", () => renderSmartPreview(preview, input.value));

    const noteArea = editorCard.createEl("textarea", {
      cls: "sx-add-note-inp sx-auto-ta",
      placeholder: "备注（可选）",
    });
    noteArea.rows = 1;
    noteArea.addEventListener("input", () => autoSizeTextarea(noteArea, 34, 220));
    window.requestAnimationFrame(() => autoSizeTextarea(noteArea, 34, 220));

    // 2. 快捷日期胶囊 + 精准起止日期/时间（浅天蓝柔和区分）
    const nowStr = today();
    const nowDate = parseDateOrToday(nowStr);
    const tmrStr = fmtDate(addDays(nowDate, 1));
    const afterTmrStr = fmtDate(addDays(nowDate, 2));
    const nextMonStr = fmtDate(addDays(nowDate, (8 - nowDate.getDay()) % 7 || 7));

    let curDate = this.opts.dateStr ?? "";
    let curStartDate = this.opts.startDateStr ?? "";

    const dateSection = this.contentEl.createDiv("sx-add-sec sx-prop-group sx-prop-date");
    const dateHead = dateSection.createDiv("sx-add-sec-head");
    dateHead.createDiv("sx-add-sec-lbl").setText("日期与持续天数");
    const spanBadge = dateHead.createSpan("sx-add-span-badge sx-hidden");

    const quickDates = dateSection.createDiv("sx-add-pills");
    initPillGroup(quickDates);
    const datePresets = [
      { label: "今天", val: nowStr },
      { label: "明天", val: tmrStr },
      { label: "后天", val: afterTmrStr },
      { label: "下周一", val: nextMonStr },
      { label: "无日期", val: "" },
    ];
    const presetBtns: { val: string; el: HTMLButtonElement }[] = [];

    const dtRow = dateSection.createDiv("sx-add-row sx-add-date-grid");
    const startCol = dtRow.createDiv("sx-add-field-col");
    startCol.createSpan("sx-add-field-cap").setText("开始日期（多天可选）");
    const startInput = startCol.createEl("input", { cls: "sx-add-field sx-field-date", type: "date", value: curStartDate });

    const dueCol = dtRow.createDiv("sx-add-field-col");
    dueCol.createSpan("sx-add-field-cap").setText("截止日期");
    const dueInput = dueCol.createEl("input", { cls: "sx-add-field sx-field-date", type: "date", value: curDate });

    const timeCol = dtRow.createDiv("sx-add-field-col sx-add-time-col");
    timeCol.createSpan("sx-add-field-cap").setText("时间（可选）");
    const timeInput = timeCol.createEl("input", { cls: "sx-add-field sx-field-date", type: "time", value: this.opts.timeStr || "" });

    const syncDateUi = () => {
      syncPillGroup(
        presetBtns.map((p) => p.el),
        (i) => !curStartDate && presetBtns[i].val === curDate
      );
      if (curStartDate && curDate && curStartDate < curDate) {
        const days = diffDays(curStartDate, curDate) + 1;
        spanBadge.setText(`持续 ${days} 天`);
        spanBadge.removeClass("sx-hidden");
      } else {
        spanBadge.addClass("sx-hidden");
      }
    };

    for (const p of datePresets) {
      const b = quickDates.createEl("button", { cls: "sx-add-pill" });
      createPillLabel(b, p.label);
      b.addEventListener("click", () => {
        curDate = p.val;
        dueInput.value = curDate;
        if (!curDate) {
          curStartDate = "";
          startInput.value = "";
        }
        syncDateUi();
      });
      presetBtns.push({ val: p.val, el: b });
    }
    startInput.addEventListener("change", () => {
      curStartDate = startInput.value;
      if (curStartDate && !curDate) {
        curDate = curStartDate;
        dueInput.value = curDate;
      }
      syncDateUi();
    });
    dueInput.addEventListener("change", () => {
      curDate = dueInput.value;
      syncDateUi();
    });
    syncDateUi();

    // 3. 四象限优先级一键胶囊
    let important = !!this.opts.important;
    let urgent = !!this.opts.urgent;

    const priSection = this.contentEl.createDiv("sx-add-sec");
    priSection.createDiv("sx-add-sec-lbl").setText("优先级");
    const priPills = priSection.createDiv("sx-add-pills");
    initPillGroup(priPills);
    const priOpts = [
      { label: "重要且紧急", imp: true, urg: true, cls: "is-q1" },
      { label: "重要", imp: true, urg: false, cls: "is-q2" },
      { label: "紧急", imp: false, urg: true, cls: "is-q3" },
      { label: "普通", imp: false, urg: false, cls: "is-q4" },
    ];
    const priBtns: { imp: boolean; urg: boolean; el: HTMLButtonElement }[] = [];
    const syncPri = () => {
      syncPillGroup(
        priBtns.map((x) => x.el),
        (i) => priBtns[i].imp === important && priBtns[i].urg === urgent
      );
    };
    for (const o of priOpts) {
      const b = priPills.createEl("button", { cls: `sx-add-pill sx-pri-pill ${o.cls}` });
      b.createSpan("sx-pri-dot");
      createPillLabel(b, o.label);
      b.addEventListener("click", () => {
        important = o.imp;
        urgent = o.urg;
        syncPri();
      });
      priBtns.push({ imp: o.imp, urg: o.urg, el: b });
    }
    syncPri();

    // 4. 清单（跟随清单主题色）· 重复（浅紫）· 标签（浅青）
    const metaSection = this.contentEl.createDiv("sx-add-sec");
    metaSection.createDiv("sx-add-sec-lbl").setText("清单、重复与标签");
    const metaRow = metaSection.createDiv("sx-add-row");

    const initListName =
      this.opts.defaultList && this.store.list(this.opts.defaultList)
        ? this.opts.defaultList
        : this.store.lists[0]?.name || "";

    const sel = metaRow.createEl("select", { cls: `sx-add-field sx-field-list c-${this.store.colorOf(initListName)}` });
    for (const l of this.store.lists) {
      const opt = sel.createEl("option", { text: l.name });
      opt.value = l.name;
    }
    if (initListName) sel.value = initListName;
    sel.addEventListener("change", () => {
      sel.className = `sx-add-field sx-field-list c-${this.store.colorOf(sel.value)}`;
    });

    const rep = metaRow.createEl("select", { cls: "sx-add-field sx-field-repeat" });
    const repOpts = ["", "every day", "every weekday", "every week", "every month", "every year"];
    for (const o of repOpts) {
      const opt = rep.createEl("option", { text: o ? humanRepeat(o) : "不重复" });
      opt.value = o;
    }
    if (this.opts.repeat && repOpts.includes(this.opts.repeat)) rep.value = this.opts.repeat;

    const tagInp = metaRow.createEl("input", {
      cls: "sx-add-field sx-add-tag-inp sx-field-tag",
      type: "text",
      placeholder: "#标签",
      value: this.opts.defaultTag ? `#${this.opts.defaultTag}` : "",
    });
    const tagSuggest = new TagSuggest(this.app, tagInp, this.store, { multi: true });
    this.tagSuggest = tagSuggest;

    let submitting = false;
    const submit = async (markDone = false) => {
      if (submitting) return;
      const v = input.value.trim();
      if (!v) {
        input.focus();
        return;
      }
      const listName = sel.value || this.store.lists[0]?.name;
      if (!listName) return;

      const extraTags = tagInp.value
        .split(/[\s,，]+/)
        .map((x) => x.replace(/^#+/, "").trim())
        .filter(Boolean);
      const noteLines = noteArea.value
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);

      const finalDue = dueInput.value || (markDone ? today() : null);
      const finalStart = startInput.value || null;

      submitting = true;
      await this.store.addTask(listName, v, undefined, {
        startDate: finalStart,
        due: finalDue,
        time: timeInput.value || null,
        repeat: rep.value || null,
        important,
        urgent,
        tags: extraTags.length ? extraTags : undefined,
        note: noteLines.length ? noteLines : undefined,
        status: markDone ? "x" : " ",
        completedAt: markDone ? (finalDue || today()) : null,
      });
      new Notice(markDone ? `已补录完成事项到「${listName}」` : `已添加到「${listName}」`);
      this.close();
      this.opts.onDone?.(listName);
    };

    // 键盘提交：单行输入框中按 Enter，或弹窗内任意位置按 Ctrl/Cmd+Enter；Ctrl/Cmd+Shift+Enter 创建并完成
    this.modalEl.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" || isImeEvent(ev)) return;
      const withMod = ev.ctrlKey || ev.metaKey;
      if (!withMod && ev.target === tagInp && tagSuggest.consumes(ev)) return;
      const inSingleLine = ev.target instanceof HTMLInputElement && !ev.shiftKey && !ev.altKey;
      if (!withMod && !inSingleLine) return;
      ev.preventDefault();
      ev.stopPropagation();
      void submit(withMod && ev.shiftKey && !ev.altKey);
    });
    input.addEventListener("keydown", (ev) => {
      if (isImeEvent(ev)) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.close();
      }
    });

    const btns = this.contentEl.createDiv("sx-modal-btns sx-add-btns");
    btns.createEl("button", { cls: "sx-btn", text: "取消" }).addEventListener("click", () => this.close());
    btns.createEl("button", { cls: "sx-btn sx-btn-done-add", text: "✓ 创建并完成" }).addEventListener("click", () => void submit(true));
    btns.createEl("button", { cls: "sx-btn-primary", text: "创建事项" }).addEventListener("click", () => void submit(false));

    window.setTimeout(() => input.focus(), 30);
  }

  onClose() {
    this.tagSuggest?.close();
    this.tagSuggest = null;
    this.contentEl.empty();
  }
}
