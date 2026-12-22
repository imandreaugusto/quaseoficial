export const DOUBT_MARKS_KEY = -4;

const MARK_COLORS = [
  { backgroundColor: '#bfdbfe', color: '#172554' },
  { backgroundColor: '#ddd6fe', color: '#2e1065' },
  { backgroundColor: '#fef08a', color: '#422006' },
  { backgroundColor: '#fecaca', color: '#450a0a' },
  { backgroundColor: '#bbf7d0', color: '#052e16' },
  { backgroundColor: '#e7c7a6', color: '#422006' },
  { backgroundColor: '#fed7aa', color: '#431407' },
  { backgroundColor: '#a5f3fc', color: '#083344' },
];

export const doubtMarkKey = (
  bookId: number,
  section: 'title' | 'text' | 'question' | 'hint',
  paragraph: number,
  line: number,
  wordIndex: number,
  word: string
) => `${bookId}:${section}:${paragraph}:${line}:${wordIndex}:${encodeURIComponent(word.toLowerCase()).toLowerCase()}`;

export const doubtMarkStyle = (key: string) => {
  let hash = 0;
  for (const character of key) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  return MARK_COLORS[hash % MARK_COLORS.length];
};
