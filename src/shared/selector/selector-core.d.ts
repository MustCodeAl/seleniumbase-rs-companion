// Type declarations for the canonical JS selector core shared with
// `seleniumbase-rs/src/foundation/js_code/selector_core.js`.

export const SB_TESTID_ATTRIBUTES: readonly string[];

export function sbNormalizeSpace(text: string | null | undefined): string;
export function sbCssEscape(value: string): string;
export function sbCssQuote(value: string): string;
export function sbXpathLiteral(value: string): string;
export function sbLooksGenerated(token: string): boolean;
export function sbSelectorSyntax(text: string): "css" | "xpath" | "link";
