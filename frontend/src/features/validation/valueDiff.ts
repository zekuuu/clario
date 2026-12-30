export interface DiffPart {
  text: string;
  changed: boolean;
}

// The comparison grows with the product of both lengths; longer cells are marked as a whole.
const MAX_TOKENS = 200;

function split(value: string) {
  return value.match(/[\p{L}\p{N}]+(?:[.,]\p{N}+)*|\s+|[^\p{L}\p{N}\s]/gu) ?? [];
}

function join(tokens: string[], shared: Set<number>): DiffPart[] {
  const parts: DiffPart[] = [];
  tokens.forEach((text, index) => {
    const changed = !shared.has(index);
    const last = parts.at(-1);
    if (last?.changed === changed) last.text += text;
    else parts.push({ text, changed });
  });
  return parts;
}

/** Splits two values into the words they share and the words that differ. */
export function diffValues(expected: string, actual: string): { expected: DiffPart[]; actual: DiffPart[] } {
  const left = split(expected);
  const right = split(actual);
  const whole = { expected: [{ text: expected, changed: true }], actual: [{ text: actual, changed: true }] };
  if (left.length > MAX_TOKENS || right.length > MAX_TOKENS) return whole;

  // Longest common subsequence, filled from the end so it can be read forwards.
  const lengths = left.map(() => new Array<number>(right.length).fill(0));
  const common = (i: number, j: number) => lengths[i]?.[j] ?? 0;
  for (let i = left.length - 1; i >= 0; i -= 1) {
    const row = lengths[i];
    for (let j = right.length - 1; row && j >= 0; j -= 1) {
      row[j] = left[i] === right[j] ? common(i + 1, j + 1) + 1 : Math.max(common(i + 1, j), common(i, j + 1));
    }
  }
  const leftShared = new Set<number>();
  const rightShared = new Set<number>();
  let sharesWord = false;
  for (let i = 0, j = 0; i < left.length && j < right.length;) {
    if (left[i] === right[j]) {
      sharesWord ||= /[\p{L}\p{N}]/u.test(left[i] ?? "");
      leftShared.add(i);
      rightShared.add(j);
      i += 1;
      j += 1;
    } else if (common(i + 1, j) >= common(i, j + 1)) i += 1;
    else j += 1;
  }
  return sharesWord ? { expected: join(left, leftShared), actual: join(right, rightShared) } : whole;
}
