// Visual PageArena DOM Pruner & Token Counter.
// Prunes bloated HTML into clean, semantic Markdown for LLM consumption,
// and calculates exact token savings compared to raw HTML.

export interface PageArenaSummary {
  rawBytes: number;
  rawTokens: number;
  markdownBytes: number;
  markdownTokens: number;
  savedBytes: number;
  savedTokens: number;
  savingsPercent: number;
}

export interface PageArenaResult extends PageArenaSummary {
  rawHtml: string;
  markdown: string;
}

/**
 * Computes exact UTF-8 byte length of a JS string without allocating a Uint8Array copy.
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

const STRIP_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "svg",
  "canvas",
  "template",
  "link",
  "meta",
  "iframe",
]);

/**
 * Estimates token count using standard LLM token ratio (~4 characters/bytes per token).
 */
export function estimateTokens(bytes: number): number {
  return Math.max(1, Math.ceil(bytes / 4));
}

/**
 * Recursively converts a DOM node to clean Markdown.
 */
function nodeToMarkdown(node: Node, orderedIndex?: number): string {
  if (node.nodeType === 3) {
    // Text node
    const text = node.textContent ?? "";
    return text.replace(/\s+/g, " ");
  }

  if (node.nodeType !== 1) {
    return "";
  }

  const el = node as Element;
  const tag = el.localName.toLowerCase();

  if (STRIP_TAGS.has(tag)) {
    return "";
  }

  if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") {
    return "";
  }

  switch (tag) {
    case "br":
      return "\n";
    case "hr":
      return "\n\n---\n\n";
    case "pre":
      return `\n\n\`\`\`\n${el.textContent?.trim() ?? ""}\n\`\`\`\n\n`;
    case "img": {
      const alt = el.getAttribute("alt") || "";
      const src = el.getAttribute("src") || "";
      return src ? `![${alt}](${src})` : "";
    }
    case "input": {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (type === "hidden") return "";
      if (type === "checkbox") {
        const checked = (el as HTMLInputElement).checked || el.hasAttribute("checked");
        return checked ? " [x] " : " [ ] ";
      }
      if (type === "radio") {
        const checked = (el as HTMLInputElement).checked || el.hasAttribute("checked");
        return checked ? " (x) " : " ( ) ";
      }
      if (type === "submit" || type === "button") {
        const val = el.getAttribute("value") || "Submit";
        return ` [Button: ${val}] `;
      }
      const val = el.getAttribute("placeholder") || el.getAttribute("value") || el.getAttribute("name") || "";
      return ` [Input (${type}): ${val}] `;
    }
    case "textarea": {
      const ph = el.getAttribute("placeholder") || el.textContent || "";
      return ` [Textarea: ${ph.trim()}] `;
    }
    case "select": {
      const sel = el as HTMLSelectElement;
      const selected = sel.selectedOptions?.[0]?.textContent || el.querySelector("option[selected]")?.textContent || "Select";
      return ` [Select: ${selected.trim()}] `;
    }
    case "table": {
      return formatTable(el);
    }
  }

  let rawInner = "";
  const isOl = tag === "ol";
  let olIndex = 0;
  for (let child = el.firstChild; child !== null; child = child.nextSibling) {
    if (isOl && child.nodeType === 1) {
      olIndex++;
      rawInner += nodeToMarkdown(child, olIndex);
    } else {
      rawInner += nodeToMarkdown(child);
    }
  }
  const inner = rawInner.trim();

  switch (tag) {
    case "h1":
      return `\n\n# ${inner}\n\n`;
    case "h2":
      return `\n\n## ${inner}\n\n`;
    case "h3":
      return `\n\n### ${inner}\n\n`;
    case "h4":
      return `\n\n#### ${inner}\n\n`;
    case "h5":
      return `\n\n##### ${inner}\n\n`;
    case "h6":
      return `\n\n###### ${inner}\n\n`;
    case "p":
      return `\n\n${inner}\n\n`;
    case "strong":
    case "b":
      return inner ? `**${inner}**` : "";
    case "em":
    case "i":
      return inner ? `*${inner}*` : "";
    case "code":
      if (el.parentElement?.localName.toLowerCase() === "pre") {
        return inner;
      }
      return inner ? `\`${inner}\`` : "";
    case "blockquote":
      return `\n\n> ${inner}\n\n`;
    case "a": {
      const href = el.getAttribute("href");
      if (!href || href.startsWith("javascript:")) {
        return inner;
      }
      return `[${inner || href}](${href})`;
    }
    case "ul":
    case "ol":
      return `\n\n${inner}\n\n`;
    case "li": {
      if (orderedIndex !== undefined) {
        return `\n${orderedIndex}. ${inner}`;
      }
      if (el.parentElement?.localName.toLowerCase() === "ol") {
        let index = 1;
        for (let prev = el.previousElementSibling; prev !== null; prev = prev.previousElementSibling) {
          index++;
        }
        return `\n${index}. ${inner}`;
      }
      return `\n- ${inner}`;
    }
    case "button": {
      const btnText = inner || el.getAttribute("aria-label") || el.getAttribute("value") || "Button";
      return ` [Button: ${btnText}] `;
    }
    default:
      return inner;
  }
}

function formatTable(table: Element): string {
  const htmlRows = (table as HTMLTableElement).rows;
  const rows: ArrayLike<Element> = htmlRows && htmlRows.length > 0 ? htmlRows : table.querySelectorAll("tr");
  if (rows.length === 0) return "";

  const lines: string[] = [];
  let headerFormatted = false;

  for (let r = 0; r < rows.length; r++) {
    const tr = rows[r];
    if (!tr) continue;
    const rowCells = (tr as HTMLTableRowElement).cells;
    const children: ArrayLike<Element> = rowCells && rowCells.length > 0 ? rowCells : tr.children;
    const ths: Element[] = [];
    const tds: Element[] = [];
    for (let c = 0; c < children.length; c++) {
      const cell = children[c];
      if (!cell) continue;
      const cellTag = cell.localName.toLowerCase();
      if (cellTag === "th") ths.push(cell);
      else if (cellTag === "td") tds.push(cell);
    }
    const cells = ths.length > 0 ? ths : tds;
    const textCells = cells.map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim());
    lines.push(`| ${textCells.join(" | ")} |`);

    if (ths.length > 0 && !headerFormatted) {
      lines.push(`| ${textCells.map(() => "---").join(" | ")} |`);
      headerFormatted = true;
    }
  }

  return `\n\n${lines.join("\n")}\n\n`;
}

/**
 * Normalizes Markdown text, trimming excess line breaks and spaces.
 */
export function cleanMarkdown(rawMarkdown: string): string {
  return rawMarkdown
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

/**
 * Prunes a DOM element into PageArena clean Markdown and calculates exact LLM token savings.
 */
export function pruneAndCountTokens(el: Element): PageArenaResult {
  const rawHtml = el.outerHTML ?? "";
  const rawBytes = utf8ByteLength(rawHtml);
  const rawTokens = estimateTokens(rawBytes);

  const mdRaw = nodeToMarkdown(el);
  const markdown = cleanMarkdown(mdRaw);
  const markdownBytes = utf8ByteLength(markdown);
  const markdownTokens = estimateTokens(markdownBytes);

  const savedBytes = Math.max(0, rawBytes - markdownBytes);
  const savedTokens = Math.max(0, rawTokens - markdownTokens);
  const savingsPercent = rawBytes > 0 ? Math.round((savedBytes / rawBytes) * 100) : 0;

  return {
    rawHtml,
    rawBytes,
    rawTokens,
    markdown,
    markdownBytes,
    markdownTokens,
    savedBytes,
    savedTokens,
    savingsPercent,
  };
}
