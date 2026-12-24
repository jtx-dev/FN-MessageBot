const FORBIDDEN = [/co-authored-by\s*:/i, /generated with/i];

/** Returns every line that credits someone other than the commit author. */
export function findAttribution(text: string): string[] {
  return text.split(/\r?\n/).filter((line) => FORBIDDEN.some((pattern) => pattern.test(line)));
}
