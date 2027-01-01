// Decides whether a guess is close enough to the title that was drawn.
// 'yes' scores, 'near' goes to a "¿Y ahora?" vote, 'no' doesn't score unless a player calls that vote.

// Little words count less: sharing "el", "de" and "los" doesn't make two titles alike.
const SMALL = new Set('el la los las lo un una unos unas de del al a y e o en con por para que se the of and an in on to'.split(' '));
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const DIGITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];

export function words(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' y ')
    .replace(/[.'’´`]/g, '') // E.T. is one word
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => DIGITS[ROMAN[word] ?? word] ?? word);
}

// Edit distance where swapping two neighbouring letters counts as one slip.
export function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

function sameWord(a, b) {
  if (a === b) return true;
  const length = Math.max(a.length, b.length);
  return length >= 5 && distance(a, b) <= (length >= 9 ? 2 : 1);
}

// How many of `wanted` appear in `found`, each used once.
function shared(wanted, found) {
  const left = [...found];
  return wanted.filter((word) => {
    const at = left.findIndex((other) => sameWord(word, other));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
}

const big = (list) => {
  const kept = list.filter((word) => !SMALL.has(word));
  return kept.length ? kept : list;
};

export function compare(original, guess) {
  // "Star Wars: The Return of the Jedi": the subtitle alone is enough, the saga alone isn't.
  const parts = original.match(/^(.+?)(?::| [-–—] )(.+)$/);
  if (parts) {
    if (compare(parts[2], guess) === 'yes') return 'yes';
    if (compare(original.replace(/[:–—]| - /g, ' '), guess) !== 'yes' && compare(parts[1], guess) === 'yes') return 'no';
  }

  const a = words(original);
  const b = words(guess);
  if (!a.length || !b.length) return 'no';
  const joinedA = a.join('');
  const joinedB = b.join('');
  // Spacing differs: "Spider-Man" and "spiderman".
  if (joinedA === joinedB || (a.length !== b.length && sameWord(joinedA, joinedB))) return 'yes';

  const all = shared(a, b) / a.length;
  const main = shared(big(a), big(b));
  const recall = main / big(a).length;
  const precision = main / big(b).length;
  // A long list of guesses shouldn't win by containing the answer somewhere.
  if ((recall >= 0.7 && precision >= 1 / 3) || (all >= 0.7 && precision >= 0.7)) return 'yes';

  const alike = 1 - distance(joinedA, joinedB) / Math.max(joinedA.length, joinedB.length);
  return recall >= 0.5 || (all >= 0.5 && main) || alike >= 0.7 ? 'near' : 'no';
}
