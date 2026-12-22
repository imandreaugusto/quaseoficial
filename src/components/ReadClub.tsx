import React, { useState, useEffect, useRef } from 'react';
import { StoryItem, ReadSession, GlossaryEntry } from '../types';
import { Plus, Trash2, Edit, ChevronRight, ChevronLeft, ChevronDown, BookOpen, Coffee, Volume2, HelpCircle, FileText, Settings, Compass, Search, SlidersHorizontal, Download, Trash, Maximize2, X, Check, Languages, Bookmark, BookmarkCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { translateText, lookupDictionary } from '../lib/translator';
import { formatStoryText } from '../lib/storyFormatting';
import { DOUBT_MARKS_KEY, doubtMarkKey, doubtMarkStyle } from '../lib/readClubMarks';

interface ReadClubProps {
  library: StoryItem[];
  canManageLibrary?: boolean;
  onAddStory: (story: Omit<StoryItem, 'id'>) => void;
  onUpdateStory: (id: number, updated: Partial<StoryItem>) => void;
  onDeleteStory: (id: number) => void;
  sessions: ReadSession[];
  onSaveSession: (session: ReadSession) => void;
  onDeleteSession: (key: string) => void;
  glossary: Record<string, GlossaryEntry>;
  onAddGlossary: (word: string, translation: string, bookId: number | null, bookTitle: string) => void;
  onRemoveGlossary: (word: string) => void;
  onClearGlossary: () => void;
  learnedWords: Record<number, string[]>;
  onToggleLearnedWord: (bookId: number, word: string) => void;
  onUpdateLearnedWords?: (next: Record<number, string[]>) => void;
  heightClass?: string;
  accentColor: string;
}

// Progresso de leitura salvo na conta dentro de learnedWords, com chaves reservadas (sem coluna nova no banco).
const READ_BOOKS_KEY = -1;
const BOOKMARKS_KEY = -2;
const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const ReadClub: React.FC<ReadClubProps> = ({
  library,
  canManageLibrary = false,
  onAddStory,
  onUpdateStory,
  onDeleteStory,
  sessions,
  onSaveSession,
  onDeleteSession,
  glossary,
  onAddGlossary,
  onRemoveGlossary,
  onClearGlossary,
  learnedWords,
  onToggleLearnedWord,
  onUpdateLearnedWords,
  heightClass = 'h-screen',
  accentColor,
}) => {
  const activeTab: StoryItem['type'] = 'story';
  const [selectedLevel, setSelectedLevel] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showLibraryFilters, setShowLibraryFilters] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [activeBook, setActiveBook] = useState<StoryItem | null>(null);
  const [activeSession, setActiveSession] = useState<ReadSession | null>(null);

  // Modal forms
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<StoryItem | null>(null);
  const [modalCoverUrl, setModalCoverUrl] = useState('');
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [newSessionModalOpen, setNewSessionModalOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);

  // Reader Customization State
  const [readerTheme, setReaderTheme] = useState<'night' | 'sepia' | 'cream' | 'paper'>('night');
  const [fontSize, setFontSize] = useState(24);
  const [fontFamily, setFontFamily] = useState<'poppins' | 'lora' | 'crimson' | 'playfair' | 'space' | 'cursive' | 'mono'>('poppins');
  const [alignMode, setAlignMode] = useState<'center' | 'justify'>('center');
  const [showReaderSettings, setShowReaderSettings] = useState(false);

  // Reading progress state
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [readProgress, setReadProgress] = useState(0);
  const [resumeNotice, setResumeNotice] = useState(false);

  // Interactive Tools Toggles
  const [rulerActive, setRulerActive] = useState(false);
  const [rulerY, setRulerY] = useState(0);
  const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isQsOpen, setIsQsOpen] = useState(false);

  // Q&A / Hints step
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [hintRevealed, setHintRevealed] = useState(false);

  // TTS Engine State
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsCurrentParagraph, setTtsCurrentParagraph] = useState<number | null>(null);
  const [selectedTranslateWord, setSelectedTranslateWord] = useState('');
  const [selectedDoubtMark, setSelectedDoubtMark] = useState<string | null>(null);
  const [translationText, setTranslationText] = useState('');
  const [transCoords, setTransCoords] = useState({ x: 0, y: 0 });
  const transTimerRef = useRef<NodeJS.Timeout | null>(null);

  const startTransTimer = (durationMs = 5000) => {
    if (transTimerRef.current) {
      clearTimeout(transTimerRef.current);
    }
    transTimerRef.current = setTimeout(() => {
      setSelectedTranslateWord('');
      setSelectedDoubtMark(null);
      setTranslationText('');
    }, durationMs);
  };

  const clearTransTimer = () => {
    if (transTimerRef.current) {
      clearTimeout(transTimerRef.current);
      transTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTransTimer();
    };
  }, []);

  // Google Meet Presentation Mode State
  const [isMeetFullscreen, setIsMeetFullscreen] = useState(false);

  const paperRef = useRef<HTMLDivElement>(null);
  const ttsParagraphsRef = useRef<string[]>([]);
  const ttsUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const readBookIds = new Set(learnedWords[READ_BOOKS_KEY] || []);
  const doubtMarks = learnedWords[DOUBT_MARKS_KEY] || [];
  const doubtMarkSet = new Set(doubtMarks);
  const isBookRead = (bookId: number) => readBookIds.has(String(bookId));

  const setDoubtMark = (key: string, marked: boolean) => {
    if (doubtMarkSet.has(key) === marked) return;
    if (onUpdateLearnedWords) {
      onUpdateLearnedWords({
        ...learnedWords,
        [DOUBT_MARKS_KEY]: marked ? [...doubtMarks, key] : doubtMarks.filter((item) => item !== key),
      });
    } else {
      onToggleLearnedWord(DOUBT_MARKS_KEY, key);
    }
  };

  const getBookmark = (bookId: number): number | null => {
    const entry = (learnedWords[BOOKMARKS_KEY] || []).find((item) => item.startsWith(`${bookId}:`));
    if (!entry) return null;
    const paragraph = Number(entry.split(':')[1]);
    return Number.isInteger(paragraph) ? paragraph : null;
  };

  const setBookRead = (bookId: number, read: boolean) => {
    const current = learnedWords[READ_BOOKS_KEY] || [];
    const has = current.includes(String(bookId));
    if (has === read) return;
    const nextList = read ? [...current, String(bookId)] : current.filter((item) => item !== String(bookId));
    if (onUpdateLearnedWords) onUpdateLearnedWords({ ...learnedWords, [READ_BOOKS_KEY]: nextList });
    else onToggleLearnedWord(READ_BOOKS_KEY, String(bookId));
  };

  const setBookmark = (bookId: number, paragraph: number | null) => {
    if (!onUpdateLearnedWords) return;
    const others = (learnedWords[BOOKMARKS_KEY] || []).filter((item) => !item.startsWith(`${bookId}:`));
    onUpdateLearnedWords({
      ...learnedWords,
      [BOOKMARKS_KEY]: paragraph === null ? others : [...others, `${bookId}:${paragraph}`],
    });
  };

  // Group books by category
  const getGroupedBooks = () => {
    const filtered = library.filter((b) => {
      const typeMatch = b.type === activeTab;
      const q = searchQuery.toLowerCase();
      if (!typeMatch) return false;
      const bookLevel = (b.level || '').trim().toUpperCase();
      if (selectedLevel === 'unassigned' && bookLevel) return false;
      if (selectedLevel !== 'all' && selectedLevel !== 'unassigned' && bookLevel !== selectedLevel) return false;
      if (readFilter === 'read' && !isBookRead(b.id)) return false;
      if (readFilter === 'unread' && isBookRead(b.id)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.cat.toLowerCase().includes(q) ||
        b.text.toLowerCase().includes(q)
      );
    });

    const groups: Record<string, StoryItem[]> = {};
    filtered.forEach((b) => {
      const category = (b.cat || 'GERAL').toUpperCase();
      if (!groups[category]) groups[category] = [];
      groups[category].push(b);
    });

    Object.values(groups).forEach((books) => {
      books.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }));
    });

    return groups;
  };

  const groupedBooks = getGroupedBooks();
  const libraryLevels = [...new Set(library
    .filter((book) => book.type === activeTab)
    .map((book) => (book.level || '').trim().toUpperCase())
    .filter(Boolean))];
  const availableLevels = [
    ...CEFR_LEVELS.filter((level) => libraryLevels.includes(level)),
    ...libraryLevels.filter((level) => !CEFR_LEVELS.includes(level)).sort()
  ];
  const hasBooksWithoutLevel = library.some((book) =>
    book.type === activeTab && !(book.level || '').trim()
  );
  const tabBooks = library.filter((book) => {
    if (book.type !== activeTab) return false;
    if (selectedLevel === 'all') return true;
    if (selectedLevel === 'unassigned') return !(book.level || '').trim();
    return (book.level || '').trim().toUpperCase() === selectedLevel;
  });
  const readCount = tabBooks.filter((book) => isBookRead(book.id)).length;
  const readPercent = tabBooks.length ? Math.round((readCount / tabBooks.length) * 100) : 0;
  const activeFilterCount = Number(readFilter !== 'all');

  const handleToggleCategory = (category: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: prev[category] !== true,
    }));
  };

  // Starting a session
  const handleOpenNewSession = (book: StoryItem) => {
    setActiveBook(book);
    setNewSessionName('');
    setNewSessionModalOpen(true);
  };

  const handleStartSession = () => {
    if (!newSessionName.trim() || !activeBook) return;
    const key = `${activeBook.id}_${newSessionName.trim()}`;

    // Create session structure
    const newSession: ReadSession = {
      key,
      bookId: activeBook.id,
      className: newSessionName.trim(),
      notes: '',
      marks: {},
    };

    onSaveSession(newSession);
    setActiveSession(newSession);
    setNewSessionModalOpen(false);
    enterReadingMode(activeBook, newSession);
  };

  const rcChangeSize = (d: number) => {
    setFontSize((prev) => Math.max(12, Math.min(48, prev + d)));
  };

  const enterReadingMode = (book: StoryItem, session: ReadSession | null) => {
    setActiveBook(book);
    setActiveSession(session);
    setReadProgress(0);
    setResumeNotice(getBookmark(book.id) !== null);
    setCurrentQIdx(0);
    setHintRevealed(false);
    setSelectedTranslateWord('');
    setSelectedDoubtMark(null);
    setTranslationText('');
    setTtsCurrentParagraph(null);
    setTtsPlaying(false);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  };

  const exitReadingMode = () => {
    if (activeSession) {
      onSaveSession(activeSession);
    }
    setActiveBook(null);
    setActiveSession(null);
    setTtsPlaying(false);
    setTtsCurrentParagraph(null);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  };

  // Concluir marca o texto como lido; sair antes disso mantém a fitinha.
  const finishReading = (force: boolean) => {
    if (activeBook && (force || readProgress >= 0.9)) {
      setBookRead(activeBook.id, true);
      if (getBookmark(activeBook.id) !== null) setBookmark(activeBook.id, null);
    }
    exitReadingMode();
  };

  const handleReaderScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    setReadProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 1);
  };

  // Retoma a leitura no parágrafo marcado com a fitinha.
  useEffect(() => {
    if (!activeBook) return;
    const paragraph = getBookmark(activeBook.id);
    if (paragraph === null) return;
    const scrollTimer = window.setTimeout(() => {
      paperRef.current?.querySelector(`[data-para="${paragraph}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 250);
    const noticeTimer = window.setTimeout(() => setResumeNotice(false), 4000);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(noticeTimer);
    };
  }, [activeBook?.id]);

// Built-in English-Portuguese Dictionary for Instant Word Lookup
const COMMON_DICTIONARY: Record<string, string> = {
  the: 'o, a, os, as',
  a: 'um, uma',
  an: 'um, uma',
  and: 'e',
  or: 'ou',
  but: 'mas, porém',
  in: 'em, dentro de',
  on: 'em, sobre',
  at: 'em, no, na',
  to: 'para, a',
  for: 'para, por',
  with: 'com',
  without: 'sem',
  of: 'de',
  from: 'de, vindo de',
  by: 'por, perto de',
  is: 'é, está',
  are: 'são, estão',
  was: 'era, estava',
  were: 'eram, estavam',
  be: 'ser, estar',
  have: 'ter, possuir',
  has: 'tem, possui',
  had: 'tinha, teve',
  do: 'fazer',
  does: 'faz',
  did: 'fez',
  will: 'vai, irá',
  would: 'iria, gostaria',
  can: 'pode, conseguir',
  could: 'poderia, devia',
  should: 'deveria',
  must: 'deve, obrigatório',
  may: 'pode, talvez',
  might: 'poderia',
  this: 'este, esta, isto',
  that: 'aquele, aquela, isso',
  these: 'estes, estas',
  those: 'aqueles, aquelas',
  i: 'eu',
  you: 'você, vocês',
  he: 'ele',
  she: 'ela',
  it: 'ele, ela (coisa/animal)',
  we: 'nós',
  they: 'eles, elas',
  my: 'meu, minha',
  your: 'seu, sua',
  his: 'dele',
  her: 'dela',
  its: 'dele, dela',
  our: 'nosso, nossa',
  their: 'deles, delas',
  love: 'amor, amar',
  life: 'vida',
  time: 'tempo, hora',
  day: 'dia',
  night: 'noite',
  world: 'mundo',
  work: 'trabalhar, trabalho',
  people: 'pessoas',
  way: 'caminho, jeito',
  good: 'bom, boa',
  great: 'ótimo, grande',
  new: 'novo, nova',
  old: 'velho, antigo',
  first: 'primeiro',
  last: 'último',
  see: 'ver, enxergar',
  know: 'saber, conhecer',
  think: 'pensar, achar',
  make: 'fazer, criar',
  take: 'pegar, levar',
  come: 'vir, chegar',
  go: 'ir',
  give: 'dar, fornecer',
  find: 'encontrar, achar',
  tell: 'contar, dizer',
  say: 'dizer, falar',
  ask: 'perguntar, pedir',
  read: 'ler',
  write: 'escrever',
  listen: 'ouvir, escutar',
  speak: 'falar',
  learn: 'aprender',
  teach: 'ensinar',
  book: 'livro',
  story: 'história',
  song: 'música, canção',
  music: 'música',
  lyric: 'letra da música',
  lyrics: 'letras de música',
  hello: 'olá',
  hi: 'oi',
  yes: 'sim',
  no: 'não',
  please: 'por favor',
  thank: 'agradecer',
  thanks: 'obrigado(a)',
  friend: 'amigo, amiga',
  happy: 'feliz',
  beautiful: 'bonito, lindo',
};

// Word & Sentence interactions (Translating on click with instant pronunciation)
  const handleWordClick = async (e: React.MouseEvent | React.KeyboardEvent, wordRaw: string, markKey?: string) => {
    const wordClean = wordRaw.toLowerCase().replace(/[^a-zA-ZáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ]/g, '');
    if (!wordClean || !activeBook) return;

    if (e.shiftKey) {
      onToggleLearnedWord(activeBook.id, wordClean);
      return;
    }

    if (markKey) setDoubtMark(markKey, true);
    setSelectedDoubtMark(markKey || null);
    // Automatically speak word in English
    speakSelectedWord(wordClean);

    // Get exact viewport position for fixed tooltip
    const targetEl = e.currentTarget as HTMLElement;
    const rect = targetEl.getBoundingClientRect();
    setTransCoords({
      x: rect.left + rect.width / 2,
      y: rect.top - 12,
    });

    setSelectedTranslateWord(wordClean);
    setTranslationText('Traduzindo...');
    startTransTimer(5000);

    // Fast path 1: Built-in dictionary lookup
    const fastMatch = COMMON_DICTIONARY[wordClean] || lookupDictionary(wordClean);
    if (fastMatch) {
      setTranslationText(fastMatch);
      onAddGlossary(wordClean, fastMatch, activeBook.id, activeBook.title);
      return;
    }

    // Universal multi-tiered translate API (Gemini -> Google Translate -> Lingva -> MyMemory -> Dictionary)
    try {
      const translation = await translateText(wordClean);
      if (translation) {
        setTranslationText(translation);
        onAddGlossary(wordClean, translation, activeBook.id, activeBook.title);
        return;
      }
    } catch (err) {
      console.warn('Word translate error', err);
    }

    setTranslationText(fastMatch || wordClean);
  };

  // Story CRUD Modals
  const [modalTextValue, setModalTextValue] = useState('');

  const handleOpenAddStory = () => {
    if (!canManageLibrary) return;
    setEditingBook(null);
    setModalTextValue('');
    setModalCoverUrl('');
    setCoverPreviewError(false);
    setEditorModalOpen(true);
  };

  const handleOpenEditStory = (book: StoryItem) => {
    if (!canManageLibrary) return;
    setEditingBook(book);
    setModalTextValue(book.text || '');
    setModalCoverUrl(book.coverUrl || '');
    setCoverPreviewError(false);
    setEditorModalOpen(true);
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLibrary) return;
    const form = e.target as HTMLFormElement;
    const cat = (form.elements.namedItem('cat') as HTMLInputElement).value.toUpperCase() || 'GERAL';
    const title = (form.elements.namedItem('title') as HTMLInputElement).value;
    const level = (form.elements.namedItem('level') as HTMLSelectElement).value || 'B1';
    const coverUrl = (form.elements.namedItem('coverUrl') as HTMLInputElement)?.value || '';
    const rawText = (form.elements.namedItem('text') as HTMLTextAreaElement).value;
    const text = formatStoryText(rawText, editingBook?.type || activeTab);
    const qs = (form.elements.namedItem('qs') as HTMLTextAreaElement).value;
    const hints = (form.elements.namedItem('hints') as HTMLTextAreaElement).value;

    if (!title || !text) return;

    if (editingBook) {
      onUpdateStory(editingBook.id, { cat, title, level, coverUrl, text, qs, hints });
    } else {
      onAddStory({ type: activeTab, cat, title, level, coverUrl, text, qs, hints });
    }

    setEditorModalOpen(false);
  };

  // TTS Reader logic
  const handlePlayTTS = () => {
    if (!activeBook) return;
    if (ttsPlaying) {
      window.speechSynthesis.cancel();
      setTtsPlaying(false);
      setTtsCurrentParagraph(null);
      return;
    }

    const paragraphs = activeBook.text.split(/\n\s*\n/).filter((p) => p.trim());
    ttsParagraphsRef.current = paragraphs;
    setTtsPlaying(true);
    playParagraph(0);
  };

  const playParagraph = (index: number) => {
    const paragraphs = ttsParagraphsRef.current;
    if (index >= paragraphs.length) {
      setTtsPlaying(false);
      setTtsCurrentParagraph(null);
      return;
    }

    setTtsCurrentParagraph(index);
    window.speechSynthesis.cancel();

    const utter = new SpeechSynthesisUtterance(paragraphs[index]);
    utter.lang = 'en-US';
    utter.rate = ttsRate;
    utter.onend = () => {
      if (ttsPlaying) {
        playParagraph(index + 1);
      }
    };
    utter.onerror = () => {
      setTtsPlaying(false);
      setTtsCurrentParagraph(null);
    };

    ttsUtteranceRef.current = utter;
    window.speechSynthesis.speak(utter);
  };

  const handleRateChange = (rate: number) => {
    setTtsRate(rate);
    if (ttsPlaying && ttsCurrentParagraph !== null) {
      playParagraph(ttsCurrentParagraph);
    }
  };

  // Keyboard shortcut bounds
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!activeBook) return;
      const targetTag = (e.target as HTMLElement).tagName.toLowerCase();
      if (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') return;

      if (e.key === 'Escape') exitReadingMode();
      if (e.key === ' ') {
        e.preventDefault();
        handlePlayTTS();
      }
      if (e.key === 'n' || e.key === 'N') setIsNotesOpen(!isNotesOpen);
      if (e.key === 'q' || e.key === 'Q') setIsQsOpen(!isQsOpen);
      if (e.key === 'g' || e.key === 'G') setIsGlossaryOpen(!isGlossaryOpen);
      if (e.key === 'r' || e.key === 'R') setRulerActive(!rulerActive);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBook, ttsPlaying, ttsCurrentParagraph, isNotesOpen, isQsOpen, isGlossaryOpen, rulerActive]);

  // Handle Reading focus ruler height
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (rulerActive) {
        setRulerY(e.clientY - 20);
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [rulerActive]);

  // Glossary file download builders
  const handleExportGlossary = (format: 'csv' | 'txt') => {
    const entries = Object.values(glossary) as GlossaryEntry[];
    if (entries.length === 0) {
      alert('Seu glossário está vazio.');
      return;
    }

    let content = '';
    let type = '';
    let ext = '';

    if (format === 'csv') {
      content = 'Word,Translation,From Book,Date Added\n' + entries
        .map((e) => `"${e.word}","${e.translation}","${e.bookTitle}","${new Date(e.addedAt).toLocaleDateString()}"`)
        .join('\n');
      type = 'text/csv';
      ext = 'csv';
    } else {
      content = entries
        .map((e) => `${e.word} - ${e.translation} (Livro: ${e.bookTitle})`)
        .join('\n');
      type = 'text/plain';
      ext = 'txt';
    }

    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `glossario-brazilian-in-action.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const speakSelectedWord = (word: string) => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(word);
      utter.lang = 'en-US';
      utter.rate = 0.85;
      window.speechSynthesis.speak(utter);
    }
  };

  // Reader Themes Styling Mapping
  const readerThemesStyles = {
    night: {
      bg: 'bg-white/[0.09] border-white/20 backdrop-blur-2xl text-neutral-50 shadow-[0_8px_40px_rgba(0,0,0,0.3)]',
      titleColor: 'text-amber-400',
      wordHover: 'hover:bg-amber-400/20 hover:text-amber-300',
      learned: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
    },
    sepia: {
      bg: 'bg-[#f4e4c1]/90 border-[#e1ceaa] text-[#3a2f1d] shadow-2xl backdrop-blur-md',
      titleColor: 'text-[#6b4a1f]',
      wordHover: 'hover:bg-[#6b4a1f]/10 hover:text-[#6b4a1f]',
      learned: 'bg-emerald-800/10 text-emerald-800 border border-emerald-800/20',
    },
    cream: {
      bg: 'bg-[#fcf9f2]/90 border-[#ebdcc1] text-[#2b2620] shadow-2xl backdrop-blur-md',
      titleColor: 'text-[#826136]',
      wordHover: 'hover:bg-[#826136]/10 hover:text-[#826136]',
      learned: 'bg-emerald-800/10 text-emerald-800 border border-emerald-800/20',
    },
    paper: {
      bg: 'bg-white/90 border-neutral-200 text-neutral-900 shadow-2xl backdrop-blur-md',
      titleColor: 'text-neutral-800',
      wordHover: 'hover:bg-neutral-100 hover:text-neutral-900',
      learned: 'bg-emerald-500/10 text-emerald-700 border border-emerald-500/20',
    },
  };

  const currentThemeStyle = readerThemesStyles[readerTheme];

  const questionList = activeBook?.qs ? activeBook.qs.split('\n').filter((q) => q.trim()) : [];
  const hintList = activeBook?.hints ? activeBook.hints.split('\n').filter((h) => h.trim()) : [];
  const renderTranslatableText = (text: string, section: 'question' | 'hint', questionIndex: number) => text.split(/(\s+)/).map((word, index) => {
    const cleanWord = word.toLowerCase().replace(/[^a-zA-ZáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ]/g, '');
    if (!cleanWord) return <React.Fragment key={index}>{word}</React.Fragment>;
    const markKey = activeBook ? doubtMarkKey(activeBook.id, section, questionIndex, 0, index, cleanWord) : '';

    return (
      <span
        key={index}
        role="button"
        tabIndex={0}
        onClick={(event) => void handleWordClick(event, word, markKey)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
        className="notranslate cursor-pointer rounded-sm border-b border-dotted border-white/40 px-px text-white/95 transition-colors hover:border-amber-200 hover:text-amber-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-amber-200"
        style={doubtMarkSet.has(markKey) ? doubtMarkStyle(markKey) : undefined}
        translate="no"
        title="Clique para ver a tradução e ouvir a pronúncia"
      >
        {word}
      </span>
    );
  });

  return (
    <div className={`readclub-shell ${activeBook ? 'readclub-shell--reading' : 'readclub-shell--library'} ${heightClass} w-full flex gap-2 overflow-hidden overscroll-none px-2 pb-2 text-white sm:gap-3 sm:px-3 sm:pb-3`}>
      {/* 1. Left Sidebar: Library Selector */}
      {!activeBook && (
        <div className="readclub-library-panel mx-auto box-border flex h-full min-h-0 w-full max-w-7xl flex-col overflow-x-hidden overflow-y-auto rounded-[1.5rem] border border-white/10 p-4 pt-16 shadow-2xl md:p-5">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-8 gap-y-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="readclub-library-mark" aria-hidden="true"><BookOpen size={19} /></span>
                <div className="min-w-0">
                  <p className="readclub-eyebrow">COFFEE &amp; READ</p>
                  <h3 className="readclub-library-title">Biblioteca</h3>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar biblioteca por nível">
                {[{ value: 'all', label: 'Todos os níveis' }, ...availableLevels.map((level) => ({ value: level, label: level })), ...(hasBooksWithoutLevel ? [{ value: 'unassigned', label: 'Sem nível' }] : [])].map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSelectedLevel(value)}
                    aria-pressed={selectedLevel === value}
                    className={`readclub-level-pill min-h-8 rounded-full border px-3 py-1.5 text-[10px] font-semibold tracking-wide transition-all cursor-pointer ${selectedLevel === value ? 'is-selected' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span className="text-xs font-medium text-white/70">{readCount} de {tabBooks.length} lidos <span className="readclub-progress-value">· {readPercent}%</span></span>
              <span className="readclub-library-count" title="Total de histórias">{library.filter((book) => book.type === activeTab).length}</span>
            </div>
          </div>

          <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
            <div className="readclub-search-wrap relative min-w-[12rem] flex-1">
              <Search className="absolute left-3 top-3 text-white/40" size={15} />
              <input
                type="search"
                placeholder="Buscar histórias..."
                aria-label="Buscar histórias"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="readclub-search-input w-full rounded-xl border py-2.5 pl-9 pr-3 text-xs text-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowLibraryFilters((open) => !open)}
              aria-expanded={showLibraryFilters}
              aria-controls="readclub-library-filters"
              className="readclub-filter-toggle inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              <ChevronDown size={14} aria-hidden="true" className={showLibraryFilters ? 'rotate-180' : ''} />
            </button>
            {canManageLibrary && (
              <button
                type="button"
                onClick={handleOpenAddStory}
                className="readclub-add-button inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>Adicionar Novo</span>
              </button>
            )}
          </div>

          <div id="readclub-library-filters" hidden={!showLibraryFilters} className="readclub-progress-card mb-3 shrink-0 rounded-2xl border p-3">
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <div>
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-white/55">Situação de leitura</div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por leitura">
                  {([['all', 'Todos'], ['unread', 'Não lidos'], ['read', 'Lidos']] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setReadFilter(value)}
                      aria-pressed={readFilter === value}
                      className={`readclub-read-filter min-h-8 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${readFilter === value ? 'is-selected' : ''}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Groupings display Accordion */}
          <p className="readclub-list-summary mb-2 flex items-center justify-between gap-2">
            <span>{Object.values(groupedBooks).reduce((total, books) => total + books.length, 0)} histórias</span>
            <span>Explore por categoria</span>
          </p>
          <div role="region" aria-label="Categorias da biblioteca" tabIndex={0} className="readclub-library-list grid min-h-[8rem] flex-1 auto-rows-min grid-cols-1 items-start gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Object.keys(groupedBooks).length === 0 ? (
              <div className="col-span-full py-10 text-center text-xs italic text-white/50">Nenhuma história encontrada com esses filtros.</div>
            ) : (
              Object.keys(groupedBooks).map((category) => {
                const isExpanded = searchQuery.trim().length > 0 ? true : expandedCategories[category] === true;
                const categoryBooks = groupedBooks[category];
                const categoryId = `readclub-category-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

                return (
                  <div key={category} className="readclub-category shrink-0 overflow-hidden rounded-xl border">
                    <button
                      type="button"
                      onClick={() => handleToggleCategory(category)}
                      aria-expanded={isExpanded}
                      aria-controls={categoryId}
                      className="readclub-category__toggle flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold tracking-wide uppercase transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
                    >
                      <BookOpen size={16} aria-hidden="true" className="readclub-category__icon shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{category}</span>
                      <span className="readclub-category__count shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold">
                        {categoryBooks.length}
                      </span>
                      {isExpanded ? <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-white/70" /> : <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-white/70" />}
                    </button>

                    <div id={categoryId} hidden={!isExpanded} className="readclub-category__content flex flex-col gap-1.5 border-t px-2 pb-2.5 pt-2">
                        {categoryBooks.map((b) => (
                          <div
                            key={b.id}
                            className="readclub-book-row group flex items-center justify-between rounded-xl border p-2.5 transition-all"
                          >
                            <div className="flex-1 min-w-0 pr-2">
                              <div className="flex items-center justify-between w-full">
                                <button
                                  onClick={() => enterReadingMode(b, null)}
                                  className={`readclub-book-title min-w-0 flex-1 whitespace-normal break-words text-left text-xs font-medium leading-snug cursor-pointer ${isBookRead(b.id) ? 'is-read' : ''}`}
                                >
                                  <span className="notranslate" translate="no">{b.title}</span>
                                  {b.level && (
                                    <span className="readclub-book-level ml-2 rounded border px-1.5 py-0.5 text-[9px] font-bold">
                                      {b.level}
                                    </span>
                                  )}
                                </button>
                                {isBookRead(b.id) ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setBookRead(b.id, false);
                                    }}
                                    className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-400/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-200 cursor-pointer hover:bg-emerald-400/30"
                                    title="Lido · clique para marcar como não lido"
                                  >
                                    <Check size={9} /> Lido
                                  </button>
                                ) : getBookmark(b.id) !== null ? (
                                  <span className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200" title="Você parou no meio deste texto">
                                    <BookmarkCheck size={9} /> Continuar
                                  </span>
                                ) : null}
                              </div>

                              {/* Sessions nested inside */}
                              <div className="mt-1 flex flex-col gap-0.5">
                                <button
                                  onClick={() => handleOpenNewSession(b)}
                                  className="readclub-session-add text-[9px] font-semibold uppercase tracking-wider cursor-pointer"
                                >
                                  + Sessão
                                </button>
                                {sessions
                                  .filter((s) => s.bookId === b.id)
                                  .map((s) => (
                                    <div
                                      key={s.key}
                                      className="flex justify-between items-center text-[9px] text-white/40 hover:text-white/80 pl-2 mt-0.5 border-l border-white/10 group/sess"
                                    >
                                      <button
                                        onClick={() => enterReadingMode(b, s)}
                                        className="text-left truncate cursor-pointer flex-1"
                                      >
                                        • {s.className}
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (window.confirm('Excluir esta sessão?')) {
                                            onDeleteSession(s.key);
                                          }
                                        }}
                                        className="opacity-0 group-hover/sess:opacity-100 text-red-400 hover:text-red-300 transition-all cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  ))}
                              </div>
                            </div>

                            {canManageLibrary && (
                              <div className="flex items-center gap-1 opacity-0 transition-all group-hover:opacity-100 group-focus-within:opacity-100">
                                <button
                                  onClick={() => handleOpenEditStory(b)}
                                  className="p-1 rounded text-white/40 hover:text-white hover:bg-white/10 cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit size={10} />
                                </button>
                                <button
                                  onClick={() => {
                                    if (window.confirm('Deseja excluir este item?')) {
                                      onDeleteStory(b.id);
                                    }
                                  }}
                                  className="p-1 rounded text-red-400/50 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                  title="Excluir"
                                >
                                  <Trash2 size={10} />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 2. Right Workspace (Reading Room Stage) */}
      <div className={`readclub-workspace min-h-0 flex-1 flex-col relative h-full overflow-hidden ${activeBook ? 'flex' : 'hidden'}`}>
        {activeBook ? (
          <div className="min-h-0 flex-1 flex flex-col h-full relative overflow-hidden">
            {/* Floating Topbar inside reader (No solid background bar, floating pills like Lousa de Horarios) */}
            <div className="readclub-reader-toolbar px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 z-30 flex-shrink-0 pl-24 sm:pl-28 md:pl-6 pointer-events-auto">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => finishReading(false)}
                  className="px-3.5 py-1.5 bg-emerald-500/80 hover:bg-emerald-500 border border-emerald-300/40 backdrop-blur-xl text-white font-extrabold rounded-full text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/30 uppercase tracking-wider shrink-0"
                  title="Concluir leitura e voltar para a biblioteca"
                >
                  <Check size={14} />
                  <span>Done</span>
                </button>
                <div className="flex items-center gap-1.5 max-w-[160px] sm:max-w-sm bg-white/10 p-1 px-3 rounded-full border border-white/20 backdrop-blur-xl shadow-md">
                  <h4 className="text-xs font-semibold uppercase tracking-widest text-amber-400 truncate">
                    <span className="notranslate" translate="no">{activeBook.title}</span>
                  </h4>
                </div>
                <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-amber-100 shadow-sm">
                  {activeBook.level?.trim() || 'Nível não informado'}
                </span>
                {activeSession && (
                  <span className="text-[10px] bg-white/10 border border-white/20 text-white/70 px-2.5 py-1 rounded-full uppercase font-mono hidden md:inline backdrop-blur-xl">
                    Sessão: {activeSession.className}
                  </span>
                )}
              </div>

              {/* Toolbar Actions - Floating Pills */}
              <div className="flex items-center gap-1.5 flex-wrap relative">
                <button
                  type="button"
                  onClick={() => setIsQsOpen((open) => !open)}
                  aria-expanded={isQsOpen}
                  aria-controls="readclub-question-panel"
                  className={`px-2.5 py-1.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-xl ${
                    isQsOpen
                      ? 'bg-amber-400/20 border-amber-300/35 text-amber-100'
                      : 'bg-white/5 border-white/10 text-white/65 hover:bg-white/10 hover:text-white/90'
                  }`}
                  title="Abrir perguntas e dicas (atalho: Q)"
                >
                  <HelpCircle size={13} />
                  <span>Perguntas</span>
                  {questionList.length > 0 && (
                    <span className="text-[9px] text-current/60">{questionList.length}</span>
                  )}
                </button>

                <button
                  onClick={handlePlayTTS}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-xl shadow-md ${
                    ttsPlaying
                      ? 'bg-amber-500 text-black shadow-amber-500/25'
                      : 'bg-white/10 border border-white/20 text-white/85 hover:text-white hover:bg-white/20'
                  }`}
                >
                  <Volume2 size={13} />
                  <span>{ttsPlaying ? 'Parar' : 'Ouvir'}</span>
                </button>

                {ttsPlaying && (
                  <select
                    value={ttsRate}
                    onChange={(e) => handleRateChange(parseFloat(e.target.value))}
                    className="bg-white/10 border border-white/20 rounded-full px-2 py-1 text-xs text-white backdrop-blur-xl"
                  >
                    <option value="0.8">0.8x</option>
                    <option value="1">1.0x</option>
                    <option value="1.25">1.25x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2">2.0x</option>
                  </select>
                )}

                {/* Streamlined Appearance Dropdown Button */}
                <div className="relative">
                  <button
                    onClick={() => setShowReaderSettings(!showReaderSettings)}
                    className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white/85 hover:text-white rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer backdrop-blur-xl shadow-md"
                    title="Personalizar Fonte, Tema e Alinhamento"
                  >
                    <Settings size={13} />
                    <span className="hidden sm:inline">Aparência</span>
                  </button>

                  {/* Appearance Popover Menu */}
                  <AnimatePresence>
                    {showReaderSettings && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute right-0 top-11 w-64 bg-neutral-900/95 border border-white/15 rounded-2xl p-4 shadow-2xl backdrop-blur-2xl z-50 flex flex-col gap-3 text-xs"
                      >
                        <div className="flex justify-between items-center border-b border-white/10 pb-2">
                          <span className="font-bold uppercase tracking-wider text-white/60 text-[10px]">Aparência do Leitor</span>
                          <button
                            onClick={() => setShowReaderSettings(false)}
                            className="text-white/40 hover:text-white cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        {/* Font Family */}
                        <div>
                          <label className="text-[10px] text-white/50 block mb-1 uppercase font-semibold">Fonte</label>
                          <select
                            value={fontFamily}
                            onChange={(e) => setFontFamily(e.target.value as any)}
                            className="w-full bg-neutral-950 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="poppins">Poppins (Sans)</option>
                            <option value="lora">Lora (Serif)</option>
                            <option value="crimson">Crimson Pro (Clássica)</option>
                            <option value="playfair">Playfair (Display)</option>
                            <option value="space">Space Grotesk (Tech)</option>
                            <option value="cursive">Manuscrita (Script)</option>
                            <option value="mono">Monospace (Código)</option>
                          </select>
                        </div>

                        {/* Theme */}
                        <div>
                          <label className="text-[10px] text-white/50 block mb-1 uppercase font-semibold">Tema</label>
                          <select
                            value={readerTheme}
                            onChange={(e) => setReaderTheme(e.target.value as any)}
                            className="w-full bg-neutral-950 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="night">Vidro Escuro</option>
                            <option value="sepia">Sépia</option>
                            <option value="cream">Creme</option>
                            <option value="paper">Papel Claro</option>
                          </select>
                        </div>

                        {/* Alignment & Font Size */}
                        <div className="flex items-center justify-between pt-1">
                          <div>
                            <label className="text-[10px] text-white/50 block mb-1 uppercase font-semibold">Alinhamento</label>
                            <button
                              onClick={() => setAlignMode((prev) => (prev === 'center' ? 'justify' : 'center'))}
                              className="px-2.5 py-1 bg-neutral-950 border border-white/10 rounded-lg text-xs text-white/80 hover:text-white font-mono"
                            >
                              {alignMode === 'center' ? 'Centro' : 'Justificado'}
                            </button>
                          </div>

                          <div>
                            <label className="text-[10px] text-white/50 block mb-1 uppercase font-semibold">Tamanho</label>
                            <div className="flex bg-neutral-950 border border-white/10 rounded-lg p-0.5">
                              <button
                                onClick={() => rcChangeSize(-2)}
                                className="px-2 py-0.5 text-xs font-bold text-white/70 hover:text-white cursor-pointer"
                              >
                                A-
                              </button>
                              <button
                                onClick={() => rcChangeSize(2)}
                                className="px-2 py-0.5 text-xs font-bold text-white/70 hover:text-white cursor-pointer"
                              >
                                A+
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    if (document.fullscreenElement) {
                      document.exitFullscreen?.().catch(() => {});
                      setIsMeetFullscreen(false);
                    } else {
                      document.documentElement.requestFullscreen?.().catch(() => {});
                      setIsMeetFullscreen(true);
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide transition-all flex items-center gap-1.5 cursor-pointer shadow-md backdrop-blur-xl border ${
                    isMeetFullscreen
                      ? 'bg-emerald-500/80 border-emerald-300/40 text-white shadow-emerald-950/30'
                      : 'bg-white/10 border-white/20 hover:bg-white/20 text-blue-200 shadow-md'
                  }`}
                  title="Alternar Tela Cheia"
                >
                  <Maximize2 size={13} />
                  <span>Tela Cheia</span>
                </button>
              </div>
            </div>

            {/* Centered glass sheet: fixed-size box, text scrolls inside and fades out at the edges */}
            <div className="min-h-[7rem] flex-1 overflow-hidden px-4 sm:px-6 pt-3 pb-2 flex justify-center relative z-10">
              <AnimatePresence>
                {resumeNotice && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="pointer-events-none absolute left-1/2 top-10 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-300/40 bg-white/15 px-4 py-1.5 text-xs font-bold text-amber-100 shadow-lg backdrop-blur-xl"
                  >
                    <BookmarkCheck size={13} /> Continuando de onde você parou
                  </motion.div>
                )}
              </AnimatePresence>
              <div
                className={`relative flex h-full max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-3xl border transition-all ${currentThemeStyle.bg}`}
                style={{
                  fontFamily:
                    fontFamily === 'lora'
                      ? "'Lora', Georgia, serif"
                      : fontFamily === 'crimson'
                      ? "'Crimson Pro', Georgia, serif"
                      : fontFamily === 'playfair'
                      ? "'Playfair Display', Georgia, serif"
                      : fontFamily === 'space'
                      ? "'Space Grotesk', sans-serif"
                      : fontFamily === 'cursive'
                      ? "'Caveat', cursive"
                      : fontFamily === 'mono'
                      ? "'JetBrains Mono', monospace"
                      : "'Poppins', sans-serif",
                }}
              >
                <div className="max-h-[35%] shrink-0 overflow-y-auto px-6 pb-2 pt-6 text-center sm:px-10">
                  <h1 className={`text-2xl sm:text-3xl font-extralight tracking-tight uppercase ${currentThemeStyle.titleColor} flex items-center justify-center flex-wrap gap-x-2 gap-y-1`}>
                    <Coffee size={20} aria-hidden="true" className="shrink-0" />
                    {activeBook.title.split(/(\s+)/).map((word, wIdx) => {
                      const cleanWord = word.toLowerCase().replace(/[^a-zA-ZáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ]/g, '');
                      if (!cleanWord) return <React.Fragment key={wIdx}>{word}</React.Fragment>;
                      const markKey = doubtMarkKey(activeBook.id, 'title', 0, 0, wIdx, cleanWord);
                      return (
                        <span
                          key={wIdx}
                          role="button"
                          tabIndex={0}
                          onClick={(e) => void handleWordClick(e, word, markKey)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void handleWordClick(e, word, markKey);
                            }
                          }}
                          className="notranslate inline-block hover:bg-amber-400/20 hover:text-amber-300 rounded px-1 transition-all cursor-pointer"
                          style={doubtMarkSet.has(markKey) ? doubtMarkStyle(markKey) : undefined}
                          translate="no"
                          title="Clique na palavra do título para tradução e pronúncia"
                        >
                          {word}
                        </span>
                      );
                    })}
                  </h1>
                </div>
              <div
                ref={paperRef}
                onScroll={handleReaderScroll}
                className="relative flex min-h-0 flex-1 flex-col overflow-y-auto custom-scrollbar px-8 pb-12 pt-12 leading-normal sm:px-14"
                style={{
                  WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)',
                  maskImage: 'linear-gradient(to bottom, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)',
                  fontSize: `${fontSize}px`,
                }}
              >
                {/* Optional Story Cover Image / Illustration Banner */}
                {activeBook.coverUrl && (
                  <div className="mb-8 rounded-2xl overflow-hidden border border-white/10 shadow-2xl relative max-h-80 group">
                    <img
                      src={activeBook.coverUrl}
                      alt={activeBook.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                  </div>
                )}

                {/* Subtext mapping with customizable alignment */}
                <div className={`flex flex-col gap-1.5 sm:gap-2 text-justify cinematic-copy ${alignMode === 'center' ? 'text-center' : 'text-justify'}`}>
                  {activeBook.text.split(/\n\s*\n/).filter((p) => p.trim()).map((para, pIdx) => {
                    const isTtsHighlight = ttsCurrentParagraph === pIdx;
                    const isBookmarked = getBookmark(activeBook.id) === pIdx;
                    const lines = para.split('\n').filter((l) => l.trim());

                    return (
                      <div
                        key={pIdx}
                        data-para={pIdx}
                        className={`group/para relative transition-all duration-300 px-1 py-0.5 sm:px-1.5 rounded-lg ${
                          isTtsHighlight ? 'bg-amber-400/20 shadow-lg' : isBookmarked ? 'bg-amber-300/10 border-l-2 border-amber-300' : 'hover:bg-white/5'
                        }`}
                      >
                        <div className="leading-normal inline">
                          {lines.map((line, lIdx) => (
                            <React.Fragment key={lIdx}>
                              {lIdx > 0 && <br />}
                              {line.split(/(\s+)/).map((word, wIdx) => {
                                const cleanWord = word.toLowerCase().replace(/[^a-zA-ZáéíóúâêîôûãõçÁÉÍÓÚÂÊÎÔÛÃÕÇ]/g, '');
                                const learnedList = learnedWords[activeBook.id] || [];
                                const isLearned = learnedList.includes(cleanWord);

                                if (!cleanWord) return <React.Fragment key={wIdx}>{word}</React.Fragment>;
                                const markKey = doubtMarkKey(activeBook.id, 'text', pIdx, lIdx, wIdx, cleanWord);

                                return (
                                  <span
                                    key={wIdx}
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => void handleWordClick(e, word, markKey)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        void handleWordClick(e, word, markKey);
                                      }
                                    }}
                                    className={`notranslate inline-block mx-[1px] px-[2px] rounded cursor-pointer transition-all duration-150 ${
                                      isLearned ? currentThemeStyle.learned : currentThemeStyle.wordHover
                                    }`}
                                    style={doubtMarkSet.has(markKey) ? doubtMarkStyle(markKey) : undefined}
                                    translate="no"
                                    title="Clique na palavra: Ver tradução e pronúncia"
                                  >
                                    {word}
                                  </span>
                                );
                              })}
                            </React.Fragment>
                          ))}
                        </div>

                        {onUpdateLearnedWords && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBookmark(activeBook.id, isBookmarked ? null : pIdx);
                            }}
                            className={`ml-1 inline-flex items-center justify-center p-1.5 rounded-lg border transition-all cursor-pointer ${
                              isBookmarked
                                ? 'bg-amber-400/25 border-amber-300/50 text-amber-300 opacity-100'
                                : 'bg-white/5 hover:bg-amber-500/20 text-white/30 hover:text-amber-300 border-white/10 hover:border-amber-500/30 opacity-0 group-hover/para:opacity-100'
                            }`}
                            title={isBookmarked ? 'Remover marcador de página' : 'Marcar: parei aqui'}
                            aria-label={isBookmarked ? 'Remover marcador de página' : 'Marcar: parei aqui'}
                          >
                            <Bookmark size={13} className={isBookmarked ? 'fill-current' : ''} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Done Card */}
                <div className="mt-12 pt-4 text-center flex flex-col items-center justify-center gap-3">
                  <div className="w-12 h-12 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 rounded-2xl flex items-center justify-center shadow-lg">
                    <Check size={24} />
                  </div>
                  <h3 className="text-base font-bold text-white uppercase tracking-wider">
                    Concluiu a leitura deste texto?
                  </h3>
                  <button
                    type="button"
                    onClick={() => finishReading(true)}
                    className="px-6 py-3 bg-emerald-500/80 hover:bg-emerald-500 border border-emerald-300/40 backdrop-blur-xl text-white font-extrabold rounded-2xl text-xs uppercase tracking-widest transition-all cursor-pointer shadow-xl shadow-emerald-950/40 flex items-center gap-2"
                  >
                    <Check size={18} />
                    <span>Done - Concluir & Voltar ao Início</span>
                  </button>
                </div>
              </div>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {isQsOpen && (
                <motion.section
                  id="readclub-question-panel"
                  role="region"
                  aria-label="Perguntas e dicas da história"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.18 }}
                  className="relative z-20 mx-auto mb-2 flex max-h-[18dvh] w-full max-w-3xl shrink-0 flex-col overflow-hidden rounded-2xl border border-white/25 bg-white/[0.09] p-1.5 shadow-xl backdrop-blur-2xl sm:p-2"
                >
                  <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
                    <h3 className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                      <HelpCircle size={15} aria-hidden="true" />
                      <span className="truncate">Pergunta {questionList.length ? `${currentQIdx + 1} / ${questionList.length}` : ''}</span>
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      {questionList.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentQIdx((prev) => Math.max(0, prev - 1));
                              setHintRevealed(false);
                            }}
                            disabled={currentQIdx === 0}
                            aria-label="Pergunta anterior"
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronLeft size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentQIdx((prev) => Math.min(questionList.length - 1, prev + 1));
                              setHintRevealed(false);
                            }}
                            disabled={currentQIdx === questionList.length - 1}
                            aria-label="Próxima pergunta"
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronRight size={15} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsQsOpen(false)}
                        aria-label="Fechar perguntas"
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/75 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  {questionList.length === 0 ? (
                    <p className="text-sm italic text-white/70">Sem perguntas para este item.</p>
                  ) : (
                    <>
                      <div className="min-h-0 flex-1 overflow-y-auto px-0.5">
                        <div className="rounded-xl border border-white/15 bg-black/15 px-2.5 py-1">
                          <p className="text-center text-sm leading-snug text-white/95 sm:text-base">
                            {renderTranslatableText(questionList[currentQIdx], 'question', currentQIdx)}
                          </p>
                        </div>

                        {hintList[currentQIdx] && (
                          <div className="mt-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1">
                            <button
                              type="button"
                              onClick={() => setHintRevealed(!hintRevealed)}
                              aria-expanded={hintRevealed}
                              className="text-left text-[11px] font-bold uppercase tracking-wider text-amber-200 hover:text-amber-100 cursor-pointer"
                            >
                              {hintRevealed ? 'Ocultar dica' : 'Exibir dica'}
                            </button>
                            {hintRevealed && (
                              <p className="mt-0.5 text-center text-xs italic leading-snug text-white/80 sm:text-sm">
                                {renderTranslatableText(hintList[currentQIdx], 'hint', currentQIdx)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                    </>
                  )}
                </motion.section>
              )}
            </AnimatePresence>

            {/* Dynamic visual focusing ruler */}
            {rulerActive && (
              <div
                className="fixed left-0 right-0 h-10 pointer-events-none z-[1200] border-t border-b border-amber-500/25 bg-amber-500/5 mix-blend-screen"
                style={{ top: `${rulerY}px` }}
              />
            )}

            {/* Word Translator Popup Overlay (Auto-closes in 5 seconds) */}
            <AnimatePresence>
              {translationText && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 5 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 5 }}
                  className="fixed z-[200000] bg-neutral-950/95 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] border border-amber-500/50 backdrop-blur-2xl transition-all pointer-events-auto min-w-[190px] max-w-[320px] overflow-hidden flex flex-col gap-1.5"
                  style={{
                    left: `${Math.max(100, Math.min(window.innerWidth - 100, transCoords.x))}px`,
                    top: `${Math.max(80, transCoords.y)}px`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  onMouseEnter={clearTransTimer}
                  onMouseLeave={() => startTransTimer(5000)}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-amber-400 uppercase text-[11px] tracking-wider truncate">
                      <span>{selectedTranslateWord}</span>
                      <button
                        onClick={() => speakSelectedWord(selectedTranslateWord)}
                        className="p-1 text-white/60 hover:text-amber-300 transition-colors cursor-pointer"
                        title="Ouvir Pronúncia em Inglês"
                      >
                        <Volume2 size={13} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono text-white/40 bg-white/5 px-1 py-0.5 rounded">5s</span>
                      <button
                        onClick={() => {
                          clearTransTimer();
                          setSelectedTranslateWord('');
                          setSelectedDoubtMark(null);
                          setTranslationText('');
                        }}
                        className="p-1 hover:bg-white/10 rounded-lg text-white/50 hover:text-white transition-colors cursor-pointer"
                        title="Fechar"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-emerald-300 leading-snug">
                    {translationText}
                  </div>
                  {selectedDoubtMark && (
                    <button
                      type="button"
                      onClick={() => {
                        setDoubtMark(selectedDoubtMark, false);
                        setSelectedDoubtMark(null);
                      }}
                      className="self-start text-[11px] font-semibold text-white/75 underline hover:text-white"
                    >
                      Remover marcação
                    </button>
                  )}

                  {/* 5-Second Animated Dismiss Bar */}
                  <div className="w-full bg-white/10 h-0.5 rounded-full overflow-hidden mt-1">
                    <motion.div
                      key={selectedTranslateWord + translationText}
                      initial={{ width: '100%' }}
                      animate={{ width: '0%' }}
                      transition={{ duration: 5, ease: 'linear' }}
                      className="h-full bg-amber-400"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Side Drawers implementation */}
            <AnimatePresence>
              {isNotesOpen && (
                <motion.div
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  className="fixed right-0 top-0 h-full w-80 bg-neutral-950 border-l border-white/10 p-6 shadow-2xl z-[1500] flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-xs font-bold tracking-widest text-amber-400 uppercase mb-4">
                      Notas do Aluno
                    </h3>
                    <textarea
                      value={activeSession?.notes || ''}
                      onChange={(e) => {
                        if (activeSession) {
                          const updated = { ...activeSession, notes: e.target.value };
                          setActiveSession(updated);
                          onSaveSession(updated);
                        }
                      }}
                      placeholder="Anote dúvidas, correções ou tópicos pendentes aqui..."
                      className="w-full h-80 bg-white/5 border border-white/10 rounded-xl p-4 text-xs font-light leading-relaxed focus:outline-none focus:border-white/20 resize-none"
                    />
                  </div>
                  <button
                    onClick={() => setIsNotesOpen(false)}
                    className="w-full py-2.5 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-xs font-bold tracking-wider uppercase cursor-pointer"
                  >
                    Fechar
                  </button>
                </motion.div>
              )}

              {isGlossaryOpen && (
                <motion.div
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  className="fixed right-0 top-0 h-full w-80 bg-neutral-950 border-l border-white/10 p-6 shadow-2xl z-[1500] flex flex-col justify-between"
                >
                  <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                    <h3 className="text-xs font-bold tracking-widest text-amber-400 uppercase">
                      Glossário de Aula ({Object.keys(glossary).length})
                    </h3>

                    {Object.keys(glossary).length === 0 ? (
                      <p className="text-xs text-white/20 italic text-center py-20">
                        O vocabulário traduzido ficará salvo aqui.
                      </p>
                    ) : (
                      <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
                        {(Object.values(glossary) as GlossaryEntry[]).map((g) => (
                          <div
                            key={g.word}
                            className="p-3 bg-white/[0.02] border border-white/5 rounded-xl flex flex-col gap-1 hover:border-white/10 transition-all"
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-bold text-white">{g.word}</span>
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => speakSelectedWord(g.word)}
                                  className="text-[10px] text-white/40 hover:text-white cursor-pointer"
                                  title="Pronunciar"
                                >
                                  
                                </button>
                                <button
                                  onClick={() => onRemoveGlossary(g.word)}
                                  className="text-xs text-red-400/60 hover:text-red-400 cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                            {g.translation && (
                              <span className="text-xs text-amber-200/80 italic font-light">
                                — {g.translation}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions footer */}
                  <div className="flex flex-col gap-2 mt-4">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleExportGlossary('csv')}
                        className="flex-1 py-2 rounded-lg bg-white/5 text-[9px] font-bold uppercase tracking-wider text-white/70 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download size={10} />
                        CSV
                      </button>
                      <button
                        onClick={() => handleExportGlossary('txt')}
                        className="flex-1 py-2 rounded-lg bg-white/5 text-[9px] font-bold uppercase tracking-wider text-white/70 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download size={10} />
                        TXT
                      </button>
                    </div>
                    <button
                      onClick={onClearGlossary}
                      className="w-full py-2 bg-red-600/10 hover:bg-red-600/20 text-red-400 rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash size={10} />
                      Limpar Tudo
                    </button>
                    <button
                      onClick={() => setIsGlossaryOpen(false)}
                      className="w-full py-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-bold tracking-wider uppercase cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : null}
      </div>

      {/* Editor Modal for Story/Music creation & updates */}
      {editorModalOpen && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/85 backdrop-blur-md px-4">
          <form
            onSubmit={handleSaveBook}
            className="bg-neutral-900 border border-white/10 rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col gap-4"
          >
            <h3 className="text-sm font-bold tracking-widest uppercase text-center" style={{ color: accentColor }}>
              {editingBook ? 'Editar Material' : 'Adicionar Novo Material'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest">
                  Categoria
                </label>
                <input
                  type="text"
                  name="cat"
                  defaultValue={editingBook?.cat || ''}
                  required
                  placeholder="Travel Stories"
                  className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-white/30 text-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest">Título</label>
                <input
                  type="text"
                  name="title"
                  defaultValue={editingBook?.title || ''}
                  required
                  placeholder="Trip to NYC"
                  className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-white/30 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Nível</label>
                <select
                  name="level"
                  defaultValue={editingBook?.level || 'B1'}
                  className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="A1">A1 - Iniciante</option>
                  <option value="A2">A2 - Básico</option>
                  <option value="B1">B1 - Intermediário</option>
                  <option value="B2">B2 - Intermediário Superior</option>
                  <option value="C1">C1 - Avançado</option>
                  <option value="C2">C2 - Proficiente</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">URL da imagem de capa (opcional)</label>
                <input
                  type="url"
                  name="coverUrl"
                  value={modalCoverUrl}
                  onChange={(e) => {
                    setModalCoverUrl(e.target.value);
                    setCoverPreviewError(false);
                  }}
                  placeholder="https://images.unsplash.com/..."
                  className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-white/30 text-white"
                />
              </div>
            </div>

            {modalCoverUrl && (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                {coverPreviewError ? (
                  <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg border border-amber-300/15 bg-white/5 text-[9px] text-white/35">
                    Prévia indisponível
                  </div>
                ) : (
                  <img
                    src={modalCoverUrl}
                    alt="Prévia da capa da história"
                    onError={() => setCoverPreviewError(true)}
                    className="h-14 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Prévia da capa</p>
                  <p className="mt-1 truncate text-[10px] text-white/35">{modalCoverUrl}</p>
                  {coverPreviewError && (
                    <p className="mt-1 text-[10px] text-amber-200/70">Confira se o endereço aponta para uma imagem acessível.</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Texto / Letra</label>
              <textarea
              name="text"
              value={modalTextValue}
              onChange={(e) => setModalTextValue(e.target.value)}
              onBlur={() => setModalTextValue((text) => formatStoryText(text, editingBook?.type || activeTab))}
              required
                rows={6}
                placeholder="Insira o texto completo aqui..."
                className="bg-white/5 border border-white/10 rounded-lg p-3 text-xs focus:outline-none focus:border-white/30 text-white resize-none leading-relaxed font-sans"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest">Perguntas (Uma por linha)</label>
                <textarea
                  name="qs"
                  defaultValue={editingBook?.qs || ''}
                  rows={3}
                  placeholder="What is the story about?..."
                  className="bg-white/5 border border-white/10 rounded-lg p-3 text-xs focus:outline-none focus:border-white/30 text-white resize-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-white/40 uppercase tracking-widest">Dicas (Uma por linha)</label>
                <textarea
                  name="hints"
                  defaultValue={editingBook?.hints || ''}
                  rows={3}
                  placeholder="Look at the first paragraph..."
                  className="bg-white/5 border border-white/10 rounded-lg p-3 text-xs focus:outline-none focus:border-white/30 text-white resize-none"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-2">
              <button
                type="button"
                onClick={() => setEditorModalOpen(false)}
                className="flex-1 py-3 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-lg text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
                style={{ backgroundColor: accentColor }}
              >
                Salvar Material
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Reading Session creation modal */}
      {newSessionModalOpen && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/85 backdrop-blur-md px-4">
          <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-sm font-bold tracking-widest uppercase text-center mb-4" style={{ color: accentColor }}>
              Nova Sessão de Leitura
            </h3>
            <p className="text-xs text-white/50 text-center mb-6">
              Identifique o estudante ou a turma para carregar notas e marcações de palavras específicas:
            </p>
            <input
              type="text"
              placeholder="Nome do Aluno ou Turma"
              value={newSessionName}
              onChange={(e) => setNewSessionName(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2.5 text-xs text-white focus:outline-none focus:border-white/30 mb-6"
            />
            <div className="flex gap-3">
              <button
                onClick={() => setNewSessionModalOpen(false)}
                className="flex-1 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleStartSession}
                className="flex-1 py-2.5 rounded-lg text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
                style={{ backgroundColor: accentColor }}
              >
                Iniciar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts informational overlay modal */}
      {shortcutsModalOpen && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/90 backdrop-blur-sm">
          <div className="bg-neutral-950 border border-white/10 rounded-2xl p-8 max-w-md w-full shadow-2xl flex flex-col gap-6">
            <h3 className="text-sm font-bold tracking-widest text-center uppercase" style={{ color: accentColor }}>
              Atalhos do Teclado - Coffee & Read
            </h3>

            <div className="flex flex-col gap-3 font-sans">
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Aumentar/Diminuir Fonte</span>
                <span className="flex gap-1"><kbd className="bg-white/10 px-2 py-0.5 rounded text-[11px]">A+</kbd> <kbd className="bg-white/10 px-2 py-0.5 rounded text-[11px]">A-</kbd></span>
              </div>
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Ouvir / Pausar TTS</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">Espaço</kbd>
              </div>
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Alternar Notas Rápidas</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">N</kbd>
              </div>
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Alternar Questionários</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">Q</kbd>
              </div>
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Abrir Glossário</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">G</kbd>
              </div>
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs text-white/70">Alternar Régua de Foco</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">R</kbd>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-white/70">Fechar Sala / Leitor</span>
                <kbd className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] font-semibold">Esc</kbd>
              </div>
            </div>

            <button
              onClick={() => setShortcutsModalOpen(false)}
              className="w-full py-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-bold tracking-wider uppercase cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}


    </div>
  );
};
