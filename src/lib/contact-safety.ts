/**
 * Detects and redacts obvious credentials shared in free-text contact
 * messages (e.g. "Password :- ExamplePass123", "token=abc").
 * This is a defence-in-depth layer; users are also warned not to send
 * passwords, and any real password that was disclosed should still be rotated.
 */

const CREDENTIAL_RE =
  /\b(password|passwd|pwd|passcode|pin|secret|api[_-]?key|access[_-]?token|auth[_-]?token|token)\b(\s*(?::\s*-?|=\s*-?|-\s*|–|—|\bis\b|\bare\b)\s*)([^\s,;]+)/gi;

export function containsCredentialPattern(text: string): boolean {
  CREDENTIAL_RE.lastIndex = 0;
  return CREDENTIAL_RE.test(text);
}

export function redactCredentials(text: string): { text: string; found: boolean } {
  let found = false;
  const redacted = text.replace(CREDENTIAL_RE, (_match, key: string, separator: string) => {
    found = true;
    return `${key}${separator}[REDACTED]`;
  });
  return { text: redacted, found };
}
