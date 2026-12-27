const STOP_FRAGMENTS = new Set([
  '什么', '哪些', '怎么', '为什么', '是谁', '真的', '作用', '关系', '的', '了', '是', '在', '和', '与', '吗', '呢',
]);

/**
 * Splits text into plain and highlighted segments based on user query terms.
 * Returns pure data segments so React renders them safely without innerHTML.
 */
export function splitHighlightSegments(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  const trimmed = query.trim();
  if (!trimmed) return [{ text, match: false }];

  const rawTokens = trimmed
    .replace(/[？?！!。，,、；;：:"'“”‘’()（）]/g, ' ')
    .split(/\s+/)
    .flatMap((part) => {
      if (/^[\u4e00-\u9fff]+$/.test(part) && part.length > 4) {
        const subs = [part];
        for (let i = 0; i < part.length - 1; i++) {
          const bi = part.slice(i, i + 2);
          if (!STOP_FRAGMENTS.has(bi)) subs.push(bi);
        }
        return subs;
      }
      return [part];
    })
    .filter((tok) => tok.length >= 2 && !STOP_FRAGMENTS.has(tok));

  const uniqueTokens = [...new Set(rawTokens)].sort((a, b) => b.length - a.length).slice(0, 12);
  if (uniqueTokens.length === 0) return [{ text, match: false }];

  const tokenSet = new Set(uniqueTokens.map((t) => t.toLowerCase()));
  const escaped = uniqueTokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');

  return text
    .split(re)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: tokenSet.has(part.toLowerCase()),
    }));
}
