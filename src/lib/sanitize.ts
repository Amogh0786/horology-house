// Pure plain-text sanitization helpers (no Node-only or server-only imports).

const CONTROL_CHARS_SINGLE_LINE = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_MULTI_LINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DANGEROUS_BLOCKS =
  /<(script|style|iframe|object|embed|noscript|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi;
const UNCLOSED_DANGEROUS_BLOCKS =
  /<(script|style|iframe|object|embed|noscript|svg|math)\b[\s\S]*$/gi;
const HTML_COMMENTS = /<!--[\s\S]*?-->/g;
const UNCLOSED_HTML_COMMENTS = /<!--[\s\S]*$/g;
const HTML_TAGS = /<\/?[a-zA-Z][^>]*>/g;
const DANGEROUS_URI_SCHEMES = /\b(?:javascript|vbscript|data)\s*:/gi;
const INLINE_EVENT_ATTRS = /\bon[a-z]+\s*=/gi;
const MAX_SANITIZE_PASSES = 10;

function stripMarkupIteratively(input: string, replacement: string): string {
  let output = input;
  for (let pass = 0; pass < MAX_SANITIZE_PASSES; pass += 1) {
    const next = output
      .replace(HTML_COMMENTS, replacement)
      .replace(UNCLOSED_HTML_COMMENTS, replacement)
      .replace(DANGEROUS_BLOCKS, replacement)
      .replace(UNCLOSED_DANGEROUS_BLOCKS, replacement)
      .replace(HTML_TAGS, replacement)
      .replace(DANGEROUS_URI_SCHEMES, "")
      .replace(INLINE_EVENT_ATTRS, "");
    if (next === output) {
      break;
    }
    output = next;
  }
  return output.replace(/[<>]/g, "");
}

/**
 * Strips script/style/HTML tags, comments, dangerous URI schemes, inline event
 * handler fragments, and ASCII control characters from single-line plain text.
 * Leaves normal punctuation intact so React JSX escapes entities exactly once.
 */
export function sanitizePlainText(input: string): string {
  const normalized = input.normalize("NFC").replace(CONTROL_CHARS_SINGLE_LINE, " ");
  return stripMarkupIteratively(normalized, " ").replace(/\s+/g, " ").trim();
}

/**
 * Same XSS protections as sanitizePlainText, while preserving intentional newlines
 * for multi-line descriptions and order fulfillment notes.
 */
export function sanitizeMultilineText(input: string): string {
  const normalized = input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_MULTI_LINE, "");
  return stripMarkupIteratively(normalized, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
