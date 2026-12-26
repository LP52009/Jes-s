export type Testament = "AT" | "NT";

export interface BibleBook {
  id: number;
  name: string;
  shortName: string;
  chapters: number;
  testament: Testament;
  aliases: string[];
}

export const BIBLE_BOOKS: BibleBook[] = [
  { id: 1, name: "Génesis", shortName: "Gn", chapters: 50, testament: "AT", aliases: ["gen", "gn", "genesis"] },
  { id: 2, name: "Éxodo", shortName: "Éx", chapters: 40, testament: "AT", aliases: ["ex", "exo", "exod", "exodo"] },
  { id: 3, name: "Levítico", shortName: "Lv", chapters: 27, testament: "AT", aliases: ["lv", "lev", "levitico"] },
  { id: 4, name: "Números", shortName: "Nm", chapters: 36, testament: "AT", aliases: ["nm", "num", "numeros"] },
  { id: 5, name: "Deuteronomio", shortName: "Dt", chapters: 34, testament: "AT", aliases: ["dt", "deut", "deu", "deuteronomio"] },
  { id: 6, name: "Josué", shortName: "Jos", chapters: 24, testament: "AT", aliases: ["jos", "josh", "josue"] },
  { id: 7, name: "Jueces", shortName: "Jue", chapters: 21, testament: "AT", aliases: ["jue", "jc", "judg", "jueces"] },
  { id: 8, name: "Rut", shortName: "Rt", chapters: 4, testament: "AT", aliases: ["rt", "rut", "ruth"] },
  { id: 9, name: "1 Samuel", shortName: "1 S", chapters: 31, testament: "AT", aliases: ["1s", "1sa", "1sam", "1samuel", "isamuel", "1 sm"] },
  { id: 10, name: "2 Samuel", shortName: "2 S", chapters: 24, testament: "AT", aliases: ["2s", "2sa", "2sam", "2samuel", "iisamuel", "2 sm"] },
  { id: 11, name: "1 Reyes", shortName: "1 R", chapters: 22, testament: "AT", aliases: ["1r", "1re", "1rey", "1reyes", "1kgs", "1kings", "ireyes"] },
  { id: 12, name: "2 Reyes", shortName: "2 R", chapters: 25, testament: "AT", aliases: ["2r", "2re", "2rey", "2reyes", "2kgs", "2kings", "iireyes"] },
  { id: 13, name: "1 Crónicas", shortName: "1 Cr", chapters: 29, testament: "AT", aliases: ["1cr", "1cro", "1cron", "1cronicas", "1chr", "icronicas"] },
  { id: 14, name: "2 Crónicas", shortName: "2 Cr", chapters: 36, testament: "AT", aliases: ["2cr", "2cro", "2cron", "2cronicas", "2chr", "iicronicas"] },
  { id: 15, name: "Esdras", shortName: "Esd", chapters: 10, testament: "AT", aliases: ["esd", "ezra", "esdras"] },
  { id: 16, name: "Nehemías", shortName: "Neh", chapters: 13, testament: "AT", aliases: ["neh", "ne", "nehemias"] },
  { id: 17, name: "Ester", shortName: "Est", chapters: 10, testament: "AT", aliases: ["est", "es", "ester", "esther"] },
  { id: 18, name: "Job", shortName: "Job", chapters: 42, testament: "AT", aliases: ["job", "jb"] },
  { id: 19, name: "Salmos", shortName: "Sal", chapters: 150, testament: "AT", aliases: ["sal", "salm", "salmo", "salmos", "ps", "psa", "psalm", "psalms"] },
  { id: 20, name: "Proverbios", shortName: "Pr", chapters: 31, testament: "AT", aliases: ["pr", "prov", "pro", "proverbio", "proverbios"] },
  { id: 21, name: "Eclesiastés", shortName: "Ec", chapters: 12, testament: "AT", aliases: ["ec", "ecl", "ecles", "eclesiastes", "eccl"] },
  { id: 22, name: "Cantares", shortName: "Cnt", chapters: 8, testament: "AT", aliases: ["cnt", "cant", "cantares", "cantar", "cantardeloscantares", "song"] },
  { id: 23, name: "Isaías", shortName: "Is", chapters: 66, testament: "AT", aliases: ["is", "isa", "isaias"] },
  { id: 24, name: "Jeremías", shortName: "Jer", chapters: 52, testament: "AT", aliases: ["jer", "jr", "jeremias"] },
  { id: 25, name: "Lamentaciones", shortName: "Lm", chapters: 5, testament: "AT", aliases: ["lm", "lam", "lamentaciones"] },
  { id: 26, name: "Ezequiel", shortName: "Ez", chapters: 48, testament: "AT", aliases: ["ez", "eze", "ezq", "ezeq", "ezequiel", "ezek"] },
  { id: 27, name: "Daniel", shortName: "Dn", chapters: 12, testament: "AT", aliases: ["dn", "dan", "daniel"] },
  { id: 28, name: "Oseas", shortName: "Os", chapters: 14, testament: "AT", aliases: ["os", "ose", "oseas", "hos", "hosea"] },
  { id: 29, name: "Joel", shortName: "Jl", chapters: 3, testament: "AT", aliases: ["jl", "joe", "joel"] },
  { id: 30, name: "Amós", shortName: "Am", chapters: 9, testament: "AT", aliases: ["am", "amo", "amos"] },
  { id: 31, name: "Abdías", shortName: "Abd", chapters: 1, testament: "AT", aliases: ["abd", "obad", "abdias", "obadias"] },
  { id: 32, name: "Jonás", shortName: "Jon", chapters: 4, testament: "AT", aliases: ["jon", "jonah", "jonas"] },
  { id: 33, name: "Miqueas", shortName: "Miq", chapters: 7, testament: "AT", aliases: ["miq", "mi", "mic", "miqueas", "micah"] },
  { id: 34, name: "Nahúm", shortName: "Nah", chapters: 3, testament: "AT", aliases: ["nah", "na", "nahum"] },
  { id: 35, name: "Habacuc", shortName: "Hab", chapters: 3, testament: "AT", aliases: ["hab", "habacuc", "habakkuk"] },
  { id: 36, name: "Sofonías", shortName: "Sof", chapters: 3, testament: "AT", aliases: ["sof", "zeph", "sofonias"] },
  { id: 37, name: "Hageo", shortName: "Hag", chapters: 2, testament: "AT", aliases: ["hag", "hg", "hageo"] },
  { id: 38, name: "Zacarías", shortName: "Zac", chapters: 14, testament: "AT", aliases: ["zac", "zech", "zacarias"] },
  { id: 39, name: "Malaquías", shortName: "Mal", chapters: 4, testament: "AT", aliases: ["mal", "ml", "malaquias"] },
  { id: 40, name: "Mateo", shortName: "Mt", chapters: 28, testament: "NT", aliases: ["mt", "mat", "matt", "mateo", "matthew"] },
  { id: 41, name: "Marcos", shortName: "Mr", chapters: 16, testament: "NT", aliases: ["mr", "mc", "mar", "mk", "mark", "marcos"] },
  { id: 42, name: "Lucas", shortName: "Lc", chapters: 24, testament: "NT", aliases: ["lc", "luc", "lk", "luke", "lucas"] },
  { id: 43, name: "Juan", shortName: "Jn", chapters: 21, testament: "NT", aliases: ["jn", "jua", "john", "juan"] },
  { id: 44, name: "Hechos", shortName: "Hch", chapters: 28, testament: "NT", aliases: ["hch", "hech", "hec", "acts", "hechos"] },
  { id: 45, name: "Romanos", shortName: "Ro", chapters: 16, testament: "NT", aliases: ["ro", "rom", "rm", "romanos", "romans"] },
  { id: 46, name: "1 Corintios", shortName: "1 Co", chapters: 16, testament: "NT", aliases: ["1co", "1cor", "1corintios", "icorintios"] },
  { id: 47, name: "2 Corintios", shortName: "2 Co", chapters: 13, testament: "NT", aliases: ["2co", "2cor", "2corintios", "iicorintios"] },
  { id: 48, name: "Gálatas", shortName: "Gá", chapters: 6, testament: "NT", aliases: ["ga", "gal", "galatas", "galatians"] },
  { id: 49, name: "Efesios", shortName: "Ef", chapters: 6, testament: "NT", aliases: ["ef", "efe", "efesios", "eph", "ephesians"] },
  { id: 50, name: "Filipenses", shortName: "Fil", chapters: 4, testament: "NT", aliases: ["fil", "flp", "phil", "filipenses"] },
  { id: 51, name: "Colosenses", shortName: "Col", chapters: 4, testament: "NT", aliases: ["col", "colosenses"] },
  { id: 52, name: "1 Tesalonicenses", shortName: "1 Ts", chapters: 5, testament: "NT", aliases: ["1ts", "1tes", "1thess", "1tesalonicenses", "1th"] },
  { id: 53, name: "2 Tesalonicenses", shortName: "2 Ts", chapters: 3, testament: "NT", aliases: ["2ts", "2tes", "2thess", "2tesalonicenses", "2th"] },
  { id: 54, name: "1 Timoteo", shortName: "1 Ti", chapters: 6, testament: "NT", aliases: ["1ti", "1tim", "1timoteo"] },
  { id: 55, name: "2 Timoteo", shortName: "2 Ti", chapters: 4, testament: "NT", aliases: ["2ti", "2tim", "2timoteo"] },
  { id: 56, name: "Tito", shortName: "Tit", chapters: 3, testament: "NT", aliases: ["tit", "ti", "tito", "titus"] },
  { id: 57, name: "Filemón", shortName: "Flm", chapters: 1, testament: "NT", aliases: ["flm", "filem", "phlm", "filemon"] },
  { id: 58, name: "Hebreos", shortName: "Heb", chapters: 13, testament: "NT", aliases: ["heb", "he", "hebreos", "hebrews"] },
  { id: 59, name: "Santiago", shortName: "Stg", chapters: 5, testament: "NT", aliases: ["stg", "sant", "jas", "james", "santiago"] },
  { id: 60, name: "1 Pedro", shortName: "1 P", chapters: 5, testament: "NT", aliases: ["1p", "1pe", "1ped", "1pet", "1pedro"] },
  { id: 61, name: "2 Pedro", shortName: "2 P", chapters: 3, testament: "NT", aliases: ["2p", "2pe", "2ped", "2pet", "2pedro"] },
  { id: 62, name: "1 Juan", shortName: "1 Jn", chapters: 5, testament: "NT", aliases: ["1jn", "1jua", "1john", "1juan"] },
  { id: 63, name: "2 Juan", shortName: "2 Jn", chapters: 1, testament: "NT", aliases: ["2jn", "2jua", "2john", "2juan"] },
  { id: 64, name: "3 Juan", shortName: "3 Jn", chapters: 1, testament: "NT", aliases: ["3jn", "3jua", "3john", "3juan"] },
  { id: 65, name: "Judas", shortName: "Jud", chapters: 1, testament: "NT", aliases: ["jud", "jude", "judas"] },
  { id: 66, name: "Apocalipsis", shortName: "Ap", chapters: 22, testament: "NT", aliases: ["ap", "apoc", "apocalipsis", "rev", "revelation"] },
];

export const BIBLE_BOOKS_BY_ID: Record<number, BibleBook> = Object.fromEntries(
  BIBLE_BOOKS.map((book) => [book.id, book])
);

export function getBookById(id: number): BibleBook | undefined {
  return BIBLE_BOOKS_BY_ID[id];
}

function normalizeBookToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const BOOK_LOOKUP: Map<string, BibleBook> = (() => {
  const map = new Map<string, BibleBook>();
  for (const book of BIBLE_BOOKS) {
    map.set(normalizeBookToken(book.name), book);
    map.set(normalizeBookToken(book.shortName), book);
    for (const alias of book.aliases) {
      map.set(normalizeBookToken(alias), book);
    }
  }
  return map;
})();

export interface ParsedBibleReference {
  book: BibleBook;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
}

export function parseBibleReference(rawInput: string): ParsedBibleReference | null {
  const cleaned = rawInput.trim().replace(/[–—]/g, "-").replace(/\s+/g, " ");
  if (!cleaned) return null;

  // Match: [optional number prefix + book name] + chapter + [optional :verse or :verse-verse]
  const match = cleaned.match(
    /^([1-3]?\s?[A-Za-zÁÉÍÓÚáéíóúÑñÜü.]+(?:\s+de\s+los\s+[A-Za-z]+)?)\s+(\d{1,3})(?:\s*[:.,]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?$/
  );

  if (!match) {
    return null;
  }

  const [, rawBook, rawChapter, rawVerseStart, rawVerseEnd] = match;
  const book = BOOK_LOOKUP.get(normalizeBookToken(rawBook));
  if (!book) return null;

  const firstNum = Number.parseInt(rawChapter, 10);
  if (!Number.isFinite(firstNum) || firstNum < 1) return null;

  // Single-chapter books: "Judas 24" means chapter 1, verse 24
  if (book.chapters === 1 && !rawVerseStart && firstNum > 1) {
    return {
      book,
      chapter: 1,
      verseStart: firstNum,
      verseEnd: firstNum,
    };
  }

  if (firstNum > book.chapters) return null;

  const verseStart = rawVerseStart ? Number.parseInt(rawVerseStart, 10) : undefined;
  let verseEnd = rawVerseEnd ? Number.parseInt(rawVerseEnd, 10) : verseStart;

  if (verseStart !== undefined && verseStart < 1) return null;
  if (verseEnd !== undefined && verseStart !== undefined && verseEnd < verseStart) {
    verseEnd = verseStart;
  }

  return {
    book,
    chapter: firstNum,
    verseStart,
    verseEnd,
  };
}

export function formatReferenceLabel(
  bookId: number,
  chapter: number,
  verseStart?: number,
  verseEnd?: number
): string {
  const bookName = getBookById(bookId)?.name ?? `Libro ${bookId}`;
  if (verseStart === undefined) {
    return `${bookName} ${chapter}`;
  }
  if (verseEnd !== undefined && verseEnd > verseStart) {
    return `${bookName} ${chapter}:${verseStart}-${verseEnd}`;
  }
  return `${bookName} ${chapter}:${verseStart}`;
}
