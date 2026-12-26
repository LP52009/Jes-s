import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Globe2,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  BIBLE_BOOKS,
  formatReferenceLabel,
  getBookById,
  parseBibleReference,
} from "../data/bibleBooks";
import { useTTSPlayer } from "../hooks/useTTSPlayer";
import type {
  BibleCompareItem,
  BibleSearchHit,
  BibleTranslationsCatalog,
  BibleVerseItem,
  ReadingSettings,
} from "../types";

interface BibleViewProps {
  settings: ReadingSettings;
  onSaveVerseToReflections: (
    title: string,
    content: string,
    reference: string
  ) => void;
  onAskInChat: (prompt: string) => void;
}

const BIBLE_VERSION_STORAGE_KEY = "factos_bible_version_v1";
const DEFAULT_SPANISH_COMPARE = [
  "RV1960",
  "NTBT",
  "NTV",
  "LBLA",
  "ONBV",
  "PDT",
  "BTX3",
  "R09",
  "SSE1569",
];
const QUICK_SEARCH_TERMS = ["amor", "fe", "paz", "perdón", "esperanza", "luz"];

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function renderHighlightedText(text: string, query: string) {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return text;

  const normalizedText = normalizeForMatch(text);
  const terms = Array.from(
    new Set(
      cleanQuery
        .split(/\s+/)
        .map((t) => normalizeForMatch(t).replace(/[^a-z0-9]/g, ""))
        .filter((t) => t.length >= 2)
    )
  );
  if (terms.length === 0) return text;

  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    let idx = 0;
    while (idx < normalizedText.length) {
      const found = normalizedText.indexOf(term, idx);
      if (found === -1) break;
      ranges.push([found, found + term.length]);
      idx = found + term.length;
    }
  }
  if (ranges.length === 0) return text;

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && start <= prev[1]) {
      prev[1] = Math.max(prev[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  const parts: Array<{ content: string; highlight: boolean }> = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      parts.push({ content: text.slice(cursor, start), highlight: false });
    }
    parts.push({ content: text.slice(start, end), highlight: true });
    cursor = end;
  }
  if (cursor < text.length) {
    parts.push({ content: text.slice(cursor), highlight: false });
  }

  return parts.map((part, idx) =>
    part.highlight ? (
      <mark
        key={idx}
        className="bg-gold-soft text-ink rounded px-0.5 font-medium"
      >
        {part.content}
      </mark>
    ) : (
      <span key={idx}>{part.content}</span>
    )
  );
}

function loadSavedVersion(): string {
  try {
    const saved = window.localStorage.getItem(BIBLE_VERSION_STORAGE_KEY);
    if (saved && /^[A-Za-z0-9_-]{1,20}$/.test(saved)) {
      return saved === "RVR1960" ? "RV1960" : saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "RV1960";
}

export function BibleView({
  settings,
  onSaveVerseToReflections,
  onAskInChat,
}: BibleViewProps) {
  const tts = useTTSPlayer();
  const verseRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const [catalog, setCatalog] = useState<BibleTranslationsCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedVersion, setSelectedVersion] = useState<string>(() =>
    loadSavedVersion()
  );
  const [selectedBookId, setSelectedBookId] = useState<number>(43); // Juan
  const [selectedChapter, setSelectedChapter] = useState<number>(3);
  const [highlightedRange, setHighlightedRange] = useState<{
    start: number;
    end: number;
  } | null>({ start: 16, end: 16 });
  const [activeVerseNum, setActiveVerseNum] = useState<number | null>(null);

  const [verses, setVerses] = useState<BibleVerseItem[]>([]);
  const [chapterVersionName, setChapterVersionName] =
    useState<string>("Reina-Valera 1960");
  const [chapterLoading, setChapterLoading] = useState(true);
  const [chapterError, setChapterError] = useState<string | null>(null);

  // Unified search state (references + keywords)
  const [searchInput, setSearchInput] = useState("");
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(
    null
  );
  const [searchResults, setSearchResults] = useState<BibleSearchHit[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchResolvedVia, setSearchResolvedVia] = useState<string | null>(
    null
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Modals
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [versionFilter, setVersionFilter] = useState("");
  const [languageTab, setLanguageTab] = useState<string>("Español");

  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [bookModalTestament, setBookModalTestament] = useState<"AT" | "NT">(
    "NT"
  );
  const [pickerBookId, setPickerBookId] = useState<number | null>(null);

  // Compare modal
  const [compareTarget, setCompareTarget] = useState<{
    book: number;
    chapter: number;
    verseStart: number;
    verseEnd: number;
  } | null>(null);
  const [compareVersions, setCompareVersions] = useState<string[]>([
    ...DEFAULT_SPANISH_COMPARE,
  ]);
  const [compareItems, setCompareItems] = useState<BibleCompareItem[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparePickerOpen, setComparePickerOpen] = useState(false);
  const [comparePickerFilter, setComparePickerFilter] = useState("");

  // Micro-feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const currentBook = getBookById(selectedBookId) ?? BIBLE_BOOKS[42];

  // Fetch full translation catalog on mount
  useEffect(() => {
    let active = true;
    const run = async () => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const res = await fetch("/api/bible/translations");
        const data = (await res.json()) as BibleTranslationsCatalog & {
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.groups)) {
          throw new Error(data.error || "No se pudo cargar el catálogo.");
        }
        if (active) setCatalog(data);
      } catch (err: unknown) {
        if (active) {
          setCatalogError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar las versiones bíblicas."
          );
        }
      } finally {
        if (active) setCatalogLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  // Persist chosen version
  useEffect(() => {
    try {
      window.localStorage.setItem(BIBLE_VERSION_STORAGE_KEY, selectedVersion);
    } catch {
      // Ignore storage errors
    }
  }, [selectedVersion]);

  // Fetch chapter whenever version/book/chapter changes
  const fetchChapter = useCallback(
    async (version: string, book: number, chapter: number) => {
      setChapterLoading(true);
      setChapterError(null);
      try {
        const params = new URLSearchParams({
          translation: version,
          book: String(book),
          chapter: String(chapter),
        });
        const res = await fetch(`/api/bible/chapter?${params.toString()}`);
        const data = (await res.json()) as {
          translationName?: string;
          verses?: BibleVerseItem[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.verses)) {
          throw new Error(data.error || "No se pudo cargar el capítulo.");
        }
        setVerses(data.verses);
        if (data.translationName) {
          setChapterVersionName(data.translationName);
        }
      } catch (err: unknown) {
        setChapterError(
          err instanceof Error
            ? err.message
            : "Error al cargar el capítulo bíblico."
        );
        setVerses([]);
      } finally {
        setChapterLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchChapter(selectedVersion, selectedBookId, selectedChapter);
    tts.stop();
    setActiveVerseNum(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVersion, selectedBookId, selectedChapter, fetchChapter]);

  // Auto-scroll highlighted verse when chapter loads
  useEffect(() => {
    if (!highlightedRange || chapterLoading || activeSearchQuery) return;
    const node = verseRefs.current[highlightedRange.start];
    if (node) {
      window.setTimeout(() => {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    }
  }, [highlightedRange, chapterLoading, activeSearchQuery]);

  // Run keyword search
  const runKeywordSearch = useCallback(
    async (query: string, version: string) => {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        setSearchError("Escribe al menos 2 caracteres para buscar.");
        return;
      }
      setSearchLoading(true);
      setSearchError(null);
      setActiveSearchQuery(trimmed);
      try {
        const params = new URLSearchParams({
          translation: version,
          q: trimmed,
          limit: "40",
        });
        const res = await fetch(`/api/bible/search?${params.toString()}`);
        const data = (await res.json()) as {
          results?: BibleSearchHit[];
          total?: number;
          resolvedVia?: string;
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.results)) {
          throw new Error(data.error || "No se pudo realizar la búsqueda.");
        }
        setSearchResults(data.results);
        setSearchTotal(
          typeof data.total === "number" ? data.total : data.results.length
        );
        setSearchResolvedVia(data.resolvedVia ?? null);
      } catch (err: unknown) {
        setSearchError(
          err instanceof Error ? err.message : "Error en la búsqueda bíblica."
        );
        setSearchResults([]);
        setSearchTotal(0);
        setSearchResolvedVia(null);
      } finally {
        setSearchLoading(false);
      }
    },
    []
  );

  // Re-run keyword search if version changes while in search mode
  const prevVersionRef = useRef(selectedVersion);
  useEffect(() => {
    if (prevVersionRef.current !== selectedVersion) {
      prevVersionRef.current = selectedVersion;
      if (activeSearchQuery) {
        void runKeywordSearch(activeSearchQuery, selectedVersion);
      }
    }
  }, [selectedVersion, activeSearchQuery, runKeywordSearch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) {
      setActiveSearchQuery(null);
      setSearchError(null);
      return;
    }

    const parsed = parseBibleReference(raw);
    if (parsed) {
      setActiveSearchQuery(null);
      setSearchError(null);
      setSelectedBookId(parsed.book.id);
      setSelectedChapter(parsed.chapter);
      if (parsed.verseStart !== undefined) {
        setHighlightedRange({
          start: parsed.verseStart,
          end: parsed.verseEnd ?? parsed.verseStart,
        });
        setActiveVerseNum(parsed.verseStart);
      } else {
        setHighlightedRange(null);
        setActiveVerseNum(null);
      }
      return;
    }

    void runKeywordSearch(raw, selectedVersion);
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setActiveSearchQuery(null);
    setSearchResults([]);
    setSearchTotal(0);
    setSearchResolvedVia(null);
    setSearchError(null);
  };

  // Fetch compare items
  const loadCompare = useCallback(
    async (
      target: {
        book: number;
        chapter: number;
        verseStart: number;
        verseEnd: number;
      },
      versionsList: string[]
    ) => {
      setCompareLoading(true);
      setCompareError(null);
      try {
        const res = await fetch("/api/bible/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            translations: versionsList,
            book: target.book,
            chapter: target.chapter,
            verseStart: target.verseStart,
            verseEnd: target.verseEnd,
          }),
        });
        const data = (await res.json()) as {
          items?: BibleCompareItem[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.items)) {
          throw new Error(data.error || "No se pudieron comparar versiones.");
        }
        setCompareItems(data.items);
      } catch (err: unknown) {
        setCompareError(
          err instanceof Error
            ? err.message
            : "Error al comparar versiones bíblicas."
        );
      } finally {
        setCompareLoading(false);
      }
    },
    []
  );

  const openCompareModal = (
    book: number,
    chapter: number,
    verseStart: number,
    verseEnd = verseStart
  ) => {
    const target = { book, chapter, verseStart, verseEnd };
    const initialList = Array.from(
      new Set([selectedVersion, ...DEFAULT_SPANISH_COMPARE])
    ).slice(0, 10);
    setCompareTarget(target);
    setCompareVersions(initialList);
    setComparePickerOpen(false);
    setComparePickerFilter("");
    void loadCompare(target, initialList);
  };

  const handleAddCompareVersion = (shortName: string) => {
    if (!compareTarget) return;
    if (compareVersions.includes(shortName)) {
      setComparePickerOpen(false);
      return;
    }
    const next = [...compareVersions, shortName].slice(0, 20);
    setCompareVersions(next);
    setComparePickerOpen(false);
    setComparePickerFilter("");
    void loadCompare(compareTarget, next);
  };

  const handleRemoveCompareVersion = (shortName: string) => {
    if (compareVersions.length <= 1) return;
    const next = compareVersions.filter((v) => v !== shortName);
    setCompareVersions(next);
    setCompareItems((prev) =>
      prev.filter((item) => item.translation !== shortName)
    );
  };

  // Prev / Next chapter navigation
  const handlePrevChapter = () => {
    setHighlightedRange(null);
    if (selectedChapter > 1) {
      setSelectedChapter((prev) => prev - 1);
      return;
    }
    if (selectedBookId > 1) {
      const prevBook = getBookById(selectedBookId - 1);
      if (prevBook) {
        setSelectedBookId(prevBook.id);
        setSelectedChapter(prevBook.chapters);
      }
    }
  };

  const handleNextChapter = () => {
    setHighlightedRange(null);
    if (selectedChapter < currentBook.chapters) {
      setSelectedChapter((prev) => prev + 1);
      return;
    }
    if (selectedBookId < 66) {
      setSelectedBookId((prev) => prev + 1);
      setSelectedChapter(1);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveVerse = (
    key: string,
    book: number,
    chapter: number,
    verse: number,
    text: string,
    versionCode = selectedVersion
  ) => {
    const ref = formatReferenceLabel(book, chapter, verse);
    onSaveVerseToReflections(
      `${ref} (${versionCode})`,
      `"${text}"`,
      `${ref} · ${versionCode}`
    );
    setSavedKey(key);
    window.setTimeout(() => setSavedKey(null), 2000);
  };

  const handleReadChapter = () => {
    const fullText = `${currentBook.name}, capítulo ${selectedChapter}. ${verses
      .map((v) => v.text)
      .join(" ")}`;
    void tts.speak(`chapter-${selectedBookId}-${selectedChapter}`, fullText, {
      voice: "device",
    });
  };

  const allFlatTranslations = useMemo(() => {
    if (!catalog) return [];
    return catalog.groups.flatMap((g) =>
      g.translations.map((t) => ({
        ...t,
        languageGroup: g.displayName,
        language: g.language,
      }))
    );
  }, [catalog]);

  const filteredModalGroups = useMemo(() => {
    if (!catalog) return [];
    const q = normalizeForMatch(versionFilter.trim());

    if (q) {
      return catalog.groups
        .map((group) => {
          const langMatches =
            normalizeForMatch(group.displayName).includes(q) ||
            normalizeForMatch(group.language).includes(q);
          const matches = langMatches
            ? group.translations
            : group.translations.filter(
                (t) =>
                  normalizeForMatch(t.shortName).includes(q) ||
                  normalizeForMatch(t.fullName).includes(q)
              );
          return { ...group, translations: matches };
        })
        .filter((g) => g.translations.length > 0);
    }

    if (languageTab === "Todos") {
      return catalog.groups;
    }

    return catalog.groups.filter((g) => g.displayName === languageTab);
  }, [catalog, versionFilter, languageTab]);

  const comparePickerResults = useMemo(() => {
    const q = normalizeForMatch(comparePickerFilter.trim());
    const available = allFlatTranslations.filter(
      (t) => !compareVersions.includes(t.shortName)
    );
    if (!q) return available.slice(0, 30);
    return available
      .filter(
        (t) =>
          normalizeForMatch(t.shortName).includes(q) ||
          normalizeForMatch(t.fullName).includes(q) ||
          normalizeForMatch(t.languageGroup).includes(q)
      )
      .slice(0, 30);
  }, [allFlatTranslations, compareVersions, comparePickerFilter]);

  const filteredBooks = useMemo(
    () => BIBLE_BOOKS.filter((b) => b.testament === bookModalTestament),
    [bookModalTestament]
  );

  const verseSizeClass = settings.largeReadingFont
    ? "text-[19px] sm:text-[21px] leading-[1.85]"
    : "text-[16px] sm:text-[17.5px] leading-[1.8]";

  const isReadingChapter =
    tts.activeId === `chapter-${selectedBookId}-${selectedChapter}` &&
    (tts.isLoading || tts.isSpeaking);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      {/* Header + title */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-deep">
            Escrituras
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight mt-0.5">
            Biblia y Versiones
          </h1>
          <p className="text-sm text-umber mt-1">
            {catalog
              ? `${catalog.totalTranslations} versiones activas en ${catalog.totalLanguages} idiomas`
              : "Busca por cita bíblica, palabra o explora por libro y capítulo."}
          </p>
        </div>

        {/* Version switcher trigger */}
        <button
          type="button"
          onClick={() => {
            setVersionFilter("");
            setIsVersionModalOpen(true);
          }}
          className="self-start sm:self-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-ivory border border-gold-line hover:bg-gold-soft/60 flex items-center gap-2.5 text-left transition-colors"
        >
          <Globe2 className="w-4 h-4 text-gold-deep shrink-0" />
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-ink leading-tight">
              {selectedVersion}
            </span>
            <span className="block text-[11px] text-umber truncate max-w-[180px]">
              {chapterVersionName}
            </span>
          </div>
          <ChevronDown className="w-4 h-4 text-stone shrink-0 ml-1" />
        </button>
      </div>

      {/* Search bar + Book/Chapter selector */}
      <div className="rounded-2xl bg-ivory border border-limestone p-3 sm:p-4 mb-5 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-stone absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Ej: Juan 3:16, Salmos 23 o busca 'amor'..."
              aria-label="Buscar versículo o palabra en la Biblia"
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl bg-alabaster border border-inputline focus:border-gold focus:outline-none text-sm text-ink placeholder:text-stone transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-stone hover:text-ink hover:bg-parchment"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-gold text-accent-ink hover:bg-gold-deep text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Buscar
          </button>
        </form>

        {/* Quick controls row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevChapter}
              disabled={selectedBookId === 1 && selectedChapter === 1}
              aria-label="Capítulo anterior"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-limestone bg-alabaster text-ink hover:bg-parchment disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBookModalTestament(currentBook.testament);
                setPickerBookId(null);
                setIsBookModalOpen(true);
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-limestone bg-alabaster hover:bg-parchment flex items-center gap-2 text-sm font-semibold text-ink transition-colors"
            >
              <BookOpen className="w-4 h-4 text-gold-deep" />
              <span>
                {currentBook.name} {selectedChapter}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-stone" />
            </button>

            <button
              type="button"
              onClick={handleNextChapter}
              disabled={
                selectedBookId === 66 && selectedChapter === currentBook.chapters
              }
              aria-label="Capítulo siguiente"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-limestone bg-alabaster text-ink hover:bg-parchment disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeSearchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="min-h-[38px] px-3 rounded-xl border border-limestone bg-alabaster text-xs font-medium text-umber hover:text-ink hover:bg-parchment transition-colors"
              >
                Volver al capítulo
              </button>
            )}
            {!activeSearchQuery && verses.length > 0 && (
              <button
                type="button"
                onClick={handleReadChapter}
                className={`min-h-[38px] px-3 rounded-xl border flex items-center gap-1.5 text-xs font-medium transition-colors ${
                  isReadingChapter
                    ? "bg-gold-soft border-gold-line text-ink"
                    : "bg-alabaster border-limestone text-umber hover:text-ink hover:bg-parchment"
                }`}
              >
                {isReadingChapter ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-gold-deep" />
                    <span>Detener lectura</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-gold-deep" />
                    <span>Escuchar capítulo</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area: Search Results vs Chapter Reader */}
      {activeSearchQuery ? (
        <div className="rounded-2xl bg-ivory border border-limestone p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-hairline">
            <div>
              <h2 className="font-serif text-xl font-semibold text-ink">
                Resultados para “{activeSearchQuery}”
              </h2>
              <p className="text-xs text-stone mt-0.5">
                {searchLoading
                  ? `Buscando en ${selectedVersion}...`
                  : `${searchTotal} coincidencias en ${chapterVersionName} (${selectedVersion})${
                      searchResolvedVia
                        ? ` · índice ${searchResolvedVia}`
                        : ""
                    }`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setVersionFilter("");
                setIsVersionModalOpen(true);
              }}
              className="text-xs font-semibold text-gold-deep hover:underline"
            >
              Buscar en otra versión
            </button>
          </div>

          {searchLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-umber">
              <Loader2 className="w-6 h-6 animate-spin text-gold" />
              <p className="text-sm">Buscando versículos...</p>
            </div>
          ) : searchError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-danger-text">{searchError}</p>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-umber">
                No se encontraron versículos con “{activeSearchQuery}” en{" "}
                <strong>{selectedVersion}</strong>.
              </p>
              <p className="text-xs text-stone">
                Prueba otra palabra, una cita directa (ej. Salmos 23) o cambia de
                versión.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {QUICK_SEARCH_TERMS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setSearchInput(term);
                      void runKeywordSearch(term, selectedVersion);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-parchment border border-limestone text-xs font-medium text-ink hover:border-gold-line transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-hairline">
              {searchResults.map((hit) => {
                const refLabel = formatReferenceLabel(
                  hit.book,
                  hit.chapter,
                  hit.verse
                );
                const key = `s-${selectedVersion}-${hit.book}-${hit.chapter}-${hit.verse}`;
                const speakId = `speak-${key}`;
                const isSpeakingHit =
                  tts.activeId === speakId && (tts.isLoading || tts.isSpeaking);
                return (
                  <article key={key} className="py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSearchQuery(null);
                          setSelectedBookId(hit.book);
                          setSelectedChapter(hit.chapter);
                          setHighlightedRange({
                            start: hit.verse,
                            end: hit.verse,
                          });
                          setActiveVerseNum(hit.verse);
                        }}
                        className="font-serif text-base font-semibold text-gold-deep hover:underline text-left"
                      >
                        {refLabel}
                      </button>
                      <span className="text-[11px] font-medium text-stone uppercase">
                        {selectedVersion}
                      </span>
                    </div>

                    <p className="font-serif text-[16px] leading-relaxed text-prose">
                      {renderHighlightedText(hit.text, activeSearchQuery)}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          openCompareModal(hit.book, hit.chapter, hit.verse)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-alabaster border border-limestone hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      >
                        <Columns2 className="w-3.5 h-3.5 text-gold-deep" />
                        Comparar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void tts.speak(speakId, `${refLabel}. ${hit.text}`, {
                            voice: "device",
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-alabaster border border-limestone hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      >
                        {isSpeakingHit ? (
                          <VolumeX className="w-3.5 h-3.5 text-gold-deep" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-gold-deep" />
                        )}
                        {isSpeakingHit ? "Detener" : "Escuchar"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            key,
                            `"${hit.text}" — ${refLabel} (${selectedVersion})`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-alabaster border border-limestone hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      >
                        {copiedKey === key ? (
                          <Check className="w-3.5 h-3.5 text-gold-deep" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-umber" />
                        )}
                        {copiedKey === key ? "Copiado" : "Copiar"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveVerse(
                            key,
                            hit.book,
                            hit.chapter,
                            hit.verse,
                            hit.text
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-alabaster border border-limestone hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      >
                        {savedKey === key ? (
                          <Check className="w-3.5 h-3.5 text-gold-deep" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5 text-umber" />
                        )}
                        {savedKey === key ? "Guardado" : "Guardar"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAskInChat(
                            `Explícame el significado y el contexto histórico de ${refLabel} (${selectedVersion}): "${hit.text}"`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-alabaster border border-limestone hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-umber" />
                        Chat
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-ivory border border-limestone p-5 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 mb-5 border-b border-hairline">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                {currentBook.name} {selectedChapter}
              </h2>
              <p className="text-xs text-stone mt-1">
                {chapterVersionName} · {selectedVersion}
              </p>
            </div>
            <p className="text-xs text-umber">
              Toca un versículo para comparar o guardar
            </p>
          </div>

          {chapterLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-umber">
              <Loader2 className="w-6 h-6 animate-spin text-gold" />
              <p className="text-sm">
                Cargando {currentBook.name} {selectedChapter} ({selectedVersion})...
              </p>
            </div>
          ) : chapterError ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-danger-text">{chapterError}</p>
              <button
                type="button"
                onClick={() =>
                  void fetchChapter(
                    selectedVersion,
                    selectedBookId,
                    selectedChapter
                  )
                }
                className="px-4 py-2 rounded-xl bg-parchment border border-limestone text-sm font-medium text-ink hover:border-gold-line transition-colors"
              >
                Reintentar
              </button>
            </div>
          ) : verses.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-ink">
                Este libro o capítulo no está incluido en {selectedVersion}.
              </p>
              <p className="text-xs text-stone">
                Algunas traducciones contienen únicamente el Nuevo Testamento.
                Prueba cambiar de versión.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {verses.map((v) => {
                const isHighlighted =
                  highlightedRange !== null &&
                  v.verse >= highlightedRange.start &&
                  v.verse <= highlightedRange.end;
                const isSelected = activeVerseNum === v.verse;
                const key = `v-${selectedVersion}-${selectedBookId}-${selectedChapter}-${v.verse}`;
                const refLabel = formatReferenceLabel(
                  selectedBookId,
                  selectedChapter,
                  v.verse
                );
                const speakId = `speak-${key}`;
                const isSpeakingVerse =
                  tts.activeId === speakId && (tts.isLoading || tts.isSpeaking);

                return (
                  <div
                    key={v.verse}
                    ref={(el) => {
                      verseRefs.current[v.verse] = el;
                    }}
                    className={`rounded-xl px-3 py-2 -mx-3 transition-colors ${
                      isSelected
                        ? "bg-gold-soft/75 border border-gold-line"
                        : isHighlighted
                        ? "bg-gold-soft/55 border border-transparent"
                        : "hover:bg-parchment/60 border border-transparent"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setActiveVerseNum((prev) =>
                          prev === v.verse ? null : v.verse
                        )
                      }
                      className="w-full text-left font-serif text-prose"
                    >
                      <span className="inline-block min-w-[20px] mr-1.5 text-[11px] font-sans font-semibold text-gold-deep align-top pt-1.5 select-none">
                        {v.verse}
                      </span>
                      <span className={verseSizeClass}>{v.text}</span>
                    </button>

                    {isSelected && (
                      <div className="mt-2.5 pt-2.5 border-t border-gold-line/60 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openCompareModal(
                              selectedBookId,
                              selectedChapter,
                              v.verse
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-ivory border border-gold-line text-xs font-semibold text-ink hover:bg-parchment flex items-center gap-1.5 transition-colors"
                        >
                          <Columns2 className="w-3.5 h-3.5 text-gold-deep" />
                          Comparar versiones
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void tts.speak(speakId, `${refLabel}. ${v.text}`, {
                              voice: "device",
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-ivory border border-limestone text-xs font-medium text-ink hover:bg-parchment flex items-center gap-1.5 transition-colors"
                        >
                          {isSpeakingVerse ? (
                            <VolumeX className="w-3.5 h-3.5 text-gold-deep" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-gold-deep" />
                          )}
                          {isSpeakingVerse ? "Detener" : "Escuchar"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              key,
                              `"${v.text}" — ${refLabel} (${selectedVersion})`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-ivory border border-limestone text-xs font-medium text-ink hover:bg-parchment flex items-center gap-1.5 transition-colors"
                        >
                          {copiedKey === key ? (
                            <Check className="w-3.5 h-3.5 text-gold-deep" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-umber" />
                          )}
                          {copiedKey === key ? "Copiado" : "Copiar"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveVerse(
                              key,
                              selectedBookId,
                              selectedChapter,
                              v.verse,
                              v.text
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-ivory border border-limestone text-xs font-medium text-ink hover:bg-parchment flex items-center gap-1.5 transition-colors"
                        >
                          {savedKey === key ? (
                            <Check className="w-3.5 h-3.5 text-gold-deep" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5 text-umber" />
                          )}
                          {savedKey === key ? "Guardado" : "Guardar"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAskInChat(
                              `Explícame el contexto histórico y el mensaje de ${refLabel} (${selectedVersion}): "${v.text}"`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-ivory border border-limestone text-xs font-medium text-ink hover:bg-parchment flex items-center gap-1.5 transition-colors"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-umber" />
                          Preguntar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom chapter navigation */}
          {!chapterLoading && verses.length > 0 && (
            <div className="mt-8 pt-5 border-t border-hairline flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePrevChapter}
                disabled={selectedBookId === 1 && selectedChapter === 1}
                className="min-h-[42px] px-3.5 rounded-xl border border-limestone bg-alabaster text-sm font-medium text-ink hover:bg-parchment disabled:opacity-40 flex items-center gap-1.5 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>
              <span className="text-xs text-stone">
                {currentBook.shortName} {selectedChapter} /{" "}
                {currentBook.chapters}
              </span>
              <button
                type="button"
                onClick={handleNextChapter}
                disabled={
                  selectedBookId === 66 &&
                  selectedChapter === currentBook.chapters
                }
                className="min-h-[42px] px-3.5 rounded-xl border border-limestone bg-alabaster text-sm font-medium text-ink hover:bg-parchment disabled:opacity-40 flex items-center gap-1.5 transition-colors"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ---------------- Version Picker Modal ---------------- */}
      {isVersionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Seleccionar versión bíblica"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setIsVersionModalOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="relative w-full sm:max-w-xl max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-alabaster border border-limestone shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-limestone flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-semibold text-ink">
                  Elegir versión bíblica
                </h3>
                <p className="text-xs text-stone mt-0.5">
                  {catalog
                    ? `${catalog.totalTranslations} traducciones en ${catalog.totalLanguages} idiomas`
                    : "Cargando catálogo..."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsVersionModalOpen(false)}
                aria-label="Cerrar selector de versiones"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-umber hover:bg-parchment hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 pb-3 space-y-3 border-b border-hairline">
              <div className="relative">
                <Search className="w-4 h-4 text-stone absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={versionFilter}
                  onChange={(e) => setVersionFilter(e.target.value)}
                  placeholder="Filtrar por código, nombre o idioma (ej: NTV, KJV, portugués)..."
                  className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-ivory border border-inputline focus:border-gold focus:outline-none text-sm text-ink placeholder:text-stone"
                />
              </div>

              {!versionFilter.trim() && catalog && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {["Español", "English", "Português", "Todos"].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setLanguageTab(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                        languageTab === tab
                          ? "bg-gold text-accent-ink border-gold"
                          : "bg-ivory text-umber border-limestone hover:text-ink"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {catalogLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-umber">
                  <Loader2 className="w-6 h-6 animate-spin text-gold" />
                  <p className="text-sm">Cargando todas las versiones...</p>
                </div>
              ) : catalogError ? (
                <p className="text-sm text-danger-text text-center py-6">
                  {catalogError}
                </p>
              ) : filteredModalGroups.length === 0 ? (
                <p className="text-sm text-umber text-center py-8">
                  No se encontraron versiones para “{versionFilter}”.
                </p>
              ) : (
                filteredModalGroups.map((group) => (
                  <div key={group.language}>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone mb-2">
                      {group.displayName} ({group.translations.length})
                    </p>
                    <div className="space-y-1.5">
                      {group.translations.map((tr) => {
                        const active = tr.shortName === selectedVersion;
                        return (
                          <button
                            key={tr.shortName}
                            type="button"
                            onClick={() => {
                              setSelectedVersion(tr.shortName);
                              setChapterVersionName(tr.fullName);
                              setIsVersionModalOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                              active
                                ? "bg-gold-soft/80 border-gold-line text-ink"
                                : "bg-ivory border-limestone hover:border-gold-line text-ink"
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="block text-sm font-semibold text-ink">
                                {tr.shortName}
                              </span>
                              <span className="block text-xs text-umber truncate">
                                {tr.fullName}
                              </span>
                            </div>
                            {active && (
                              <Check className="w-4 h-4 text-gold-deep shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Book & Chapter Modal ---------------- */}
      {isBookModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Seleccionar libro y capítulo"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setIsBookModalOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="relative w-full sm:max-w-lg max-h-[86vh] rounded-t-3xl sm:rounded-2xl bg-alabaster border border-limestone shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-limestone flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {pickerBookId !== null && (
                  <button
                    type="button"
                    onClick={() => setPickerBookId(null)}
                    aria-label="Volver a libros"
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-parchment text-ink"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <h3 className="font-serif text-xl font-semibold text-ink">
                  {pickerBookId !== null
                    ? `${getBookById(pickerBookId)?.name ?? ""} — Capítulo`
                    : "Elegir libro"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBookModalOpen(false)}
                aria-label="Cerrar selector de libro"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-umber hover:bg-parchment hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pickerBookId === null ? (
              <>
                <div className="px-4 sm:px-5 pt-4 flex gap-2">
                  {(["AT", "NT"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setBookModalTestament(t)}
                      className={`flex-1 min-h-[40px] rounded-xl text-sm font-semibold border transition-colors ${
                        bookModalTestament === t
                          ? "bg-gold text-accent-ink border-gold"
                          : "bg-ivory text-umber border-limestone hover:text-ink"
                      }`}
                    >
                      {t === "AT"
                        ? "Antiguo Testamento (39)"
                        : "Nuevo Testamento (27)"}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {filteredBooks.map((book) => {
                    const active = book.id === selectedBookId;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => {
                          if (book.chapters === 1) {
                            setSelectedBookId(book.id);
                            setSelectedChapter(1);
                            setHighlightedRange(null);
                            setActiveSearchQuery(null);
                            setIsBookModalOpen(false);
                          } else {
                            setPickerBookId(book.id);
                          }
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                          active
                            ? "bg-gold-soft border-gold-line text-ink font-semibold"
                            : "bg-ivory border-limestone text-ink hover:border-gold-line"
                        }`}
                      >
                        <span className="block truncate">{book.name}</span>
                        <span className="block text-[11px] text-stone">
                          {book.chapters}{" "}
                          {book.chapters === 1 ? "cap." : "caps."}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-5 sm:grid-cols-6 gap-2">
                {Array.from(
                  { length: getBookById(pickerBookId)?.chapters ?? 1 },
                  (_, idx) => idx + 1
                ).map((ch) => {
                  const active =
                    pickerBookId === selectedBookId && ch === selectedChapter;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setSelectedBookId(pickerBookId);
                        setSelectedChapter(ch);
                        setHighlightedRange(null);
                        setActiveSearchQuery(null);
                        setIsBookModalOpen(false);
                      }}
                      className={`min-h-[44px] rounded-xl border text-sm font-semibold transition-colors ${
                        active
                          ? "bg-gold text-accent-ink border-gold"
                          : "bg-ivory border-limestone text-ink hover:border-gold-line"
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- Compare Versions Modal ---------------- */}
      {compareTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Comparar versículo en diferentes versiones"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setCompareTarget(null)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="relative w-full sm:max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-2xl bg-alabaster border border-limestone shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-limestone flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-deep">
                  Comparación paralela
                </p>
                <h3 className="font-serif text-xl font-semibold text-ink">
                  {formatReferenceLabel(
                    compareTarget.book,
                    compareTarget.chapter,
                    compareTarget.verseStart,
                    compareTarget.verseEnd
                  )}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCompareTarget(null)}
                aria-label="Cerrar comparación"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-umber hover:bg-parchment hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-umber">
                Mostrando {compareVersions.length} versiones
              </span>
              <button
                type="button"
                onClick={() => setComparePickerOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-gold-soft border border-gold-line text-xs font-semibold text-ink flex items-center gap-1 hover:bg-gold-soft/80 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-gold-deep" />
                Agregar otra versión
              </button>
            </div>

            {comparePickerOpen && (
              <div className="px-4 sm:px-5 py-3 bg-parchment/60 border-b border-limestone space-y-2">
                <input
                  type="text"
                  value={comparePickerFilter}
                  onChange={(e) => setComparePickerFilter(e.target.value)}
                  placeholder="Buscar versión (ej: KJV, ARA, LSG, VULG, Greek)..."
                  className="w-full min-h-[38px] px-3 rounded-lg bg-ivory border border-inputline focus:border-gold focus:outline-none text-xs text-ink"
                />
                <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {comparePickerResults.map((tr) => (
                    <button
                      key={tr.shortName}
                      type="button"
                      onClick={() => handleAddCompareVersion(tr.shortName)}
                      className="px-2.5 py-2 rounded-lg bg-ivory border border-limestone hover:border-gold-line text-left transition-colors"
                    >
                      <span className="block text-xs font-semibold text-ink">
                        {tr.shortName}{" "}
                        <span className="font-normal text-stone">
                          · {tr.languageGroup}
                        </span>
                      </span>
                      <span className="block text-[11px] text-umber truncate">
                        {tr.fullName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {compareLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-umber">
                  <Loader2 className="w-6 h-6 animate-spin text-gold" />
                  <p className="text-sm">Comparando traducciones...</p>
                </div>
              ) : compareError ? (
                <p className="text-sm text-danger-text text-center py-6">
                  {compareError}
                </p>
              ) : (
                compareItems.map((item) => {
                  const combinedText = item.verses
                    .map((v) =>
                      item.verses.length > 1 ? `${v.verse} ${v.text}` : v.text
                    )
                    .join(" ");
                  const refLabel = formatReferenceLabel(
                    compareTarget.book,
                    compareTarget.chapter,
                    compareTarget.verseStart,
                    compareTarget.verseEnd
                  );
                  const copyId = `cmp-${item.translation}`;
                  return (
                    <div
                      key={item.translation}
                      className="rounded-xl bg-ivory border border-limestone p-3.5 sm:p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {item.translation}{" "}
                            <span className="text-xs font-normal text-stone">
                              · {item.languageGroup}
                            </span>
                          </p>
                          <p className="text-[11px] text-umber truncate">
                            {item.fullName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.available && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  copyId,
                                  `"${combinedText}" — ${refLabel} (${item.translation})`
                                )
                              }
                              aria-label={`Copiar ${item.translation}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg border border-limestone text-umber hover:text-ink hover:bg-parchment"
                            >
                              {copiedKey === copyId ? (
                                <Check className="w-3.5 h-3.5 text-gold-deep" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {compareVersions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveCompareVersion(item.translation)
                              }
                              aria-label={`Quitar ${item.translation}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg border border-limestone text-stone hover:text-ink hover:bg-parchment"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {item.available ? (
                        <p className="font-serif text-[15.5px] leading-relaxed text-prose">
                          {combinedText}
                        </p>
                      ) : (
                        <p className="text-xs text-stone italic">
                          No disponible en esta versión.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
