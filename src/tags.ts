/**
 * #标签识别规则，与 Obsidian 本体保持一致。
 *
 * Obsidian (app.js) 的规则：
 *   - `#` 必须位于行首或空白字符之后；
 *   - 标签体为最长的一段「非禁用字符」，禁用字符为：空白、
 *     U+2000–U+206F（常规标点）、U+2E00–U+2E7F（补充标点）以及
 *     ' ! " # $ % & ( ) * + , . : ; < = > ? @ ^ ` { | } ~ [ ] \
 *     因此中文、日文、带变音符的字母（ä ö ü ß é …）、emoji、`_`、`-`、`/` 都允许；
 *   - 遇到禁用字符即结束（如 `#tag,` 识别为 `tag`），无长度限制；
 *   - 纯数字（如 `#123`）不是标签。
 */
const TAG_CHAR = "[^\\u2000-\\u206F\\u2E00-\\u2E7F'!\"#$%&()*+,.:;<=>?@^`{|}~\\[\\]\\\\\\s]";

/** 匹配文本中的 #标签：捕获组 1 为前导空白（或空），捕获组 2 为标签名（不含 #）。 */
export const TAG_IN_TEXT_RE = new RegExp(`(^|\\s)#(${TAG_CHAR}+)`, "g");

const TAG_NAME_RE = new RegExp(`^${TAG_CHAR}+$`);
const NUMERIC_RE = /^\d+$/;

/** 标签名（不含 #）是否为 Obsidian 认可的合法标签。 */
export function isValidTag(tag: string): boolean {
  return TAG_NAME_RE.test(tag) && !NUMERIC_RE.test(tag);
}

/**
 * 从文本中提取并移除 #标签，返回剩余文本（未压缩空白）。
 * 不合法的（如纯数字的 `#123`）保持原样。
 */
export function extractTags(text: string, tags: string[]): string {
  return text.replace(TAG_IN_TEXT_RE, (whole: string, lead: string, tag: string) => {
    if (NUMERIC_RE.test(tag)) return whole;
    if (!tags.includes(tag)) tags.push(tag);
    return lead + " ";
  });
}
