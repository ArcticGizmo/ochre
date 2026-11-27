// How a changed file is marked in a list: its letter, coloured, and its lines added and removed. Shared by the
// editor's Changes list and the Git view's commit files, so the two read alike.

const letterNames: Record<string, string> = {
  M: 'Modified',
  A: 'Added',
  D: 'Deleted',
  R: 'Renamed',
  C: 'Copied',
  T: 'Type changed',
  U: 'Conflict',
  '?': 'Untracked',
};

export const letterName = (letter: string) => letterNames[letter] ?? letter;

/** The colour class for a change letter. */
export const letterClass = (letter: string) => (letter === '?' ? 'letter-new' : letter === 'U' ? 'letter-conflict' : `letter-${letter.toLowerCase()}`);

export function ChangeLetter({ letter, className = 'changes-letter' }: { letter: string; className?: string }) {
  return (
    <span className={`${className} ${letterClass(letter)}`} title={letterName(letter)} aria-label={letterName(letter)}>
      {letter}
    </span>
  );
}

export function ChangeCounts({ added, removed, binary }: { added: number | null; removed: number | null; binary: boolean }) {
  if (binary) return <span className="muted">binary</span>;
  const add = added ?? 0;
  const del = removed ?? 0;
  return (
    <>
      {add > 0 && <span className="changes-plus">+{add}</span>}
      {add > 0 && del > 0 && ' '}
      {del > 0 && <span className="changes-minus">−{del}</span>}
    </>
  );
}
