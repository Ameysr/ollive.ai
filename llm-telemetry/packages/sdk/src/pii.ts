/**
 * PII Redaction Module
 * Detects and redacts personally identifiable information from text.
 */

const PII_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  {
    name: 'email',
    pattern: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g,
  },
  {
    name: 'phone_us',
    // Matches: (123) 456-7890, 123-456-7890, 123.456.7890, +1 123 456 7890
    pattern: /(\+?1[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}/g,
  },
  {
    name: 'phone_international',
    // Matches international numbers like +44 20 7946 0958
    pattern: /\+(?:[0-9][\s\-.]?){6,14}[0-9]/g,
  },
  {
    name: 'ssn',
    // Matches: 123-45-6789
    pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    name: 'credit_card',
    // Matches 13-19 digit sequences with optional spaces or dashes
    pattern: /\b(?:\d[ \-]?){13,19}\b/g,
  },
  {
    name: 'api_key_sk',
    // Matches OpenAI-style keys: sk-... or sk-proj-...
    pattern: /sk-[a-zA-Z0-9\-_]{20,}/g,
  },
  {
    name: 'api_key_generic',
    // Matches common API key patterns: Bearer tokens, long hex strings
    pattern: /(?:api[_\-]?key|token|secret|password|passwd|pwd)\s*[:=]\s*["']?[a-zA-Z0-9\-_./+]{16,}["']?/gi,
  },
];

/**
 * Redacts PII from the given text, replacing matches with [REDACTED].
 */
export function redactPii(text: string): string {
  if (!text) return text;

  let result = text;
  for (const { pattern } of PII_PATTERNS) {
    // Reset lastIndex for global patterns
    pattern.lastIndex = 0;
    result = result.replace(pattern, '[REDACTED]');
  }
  return result;
}

/**
 * Returns true if the text contains any detectable PII.
 */
export function containsPii(text: string): boolean {
  if (!text) return false;

  for (const { pattern } of PII_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      return true;
    }
  }
  return false;
}
