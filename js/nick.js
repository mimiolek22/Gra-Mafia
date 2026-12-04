// ========================================================
// NICK.JS – sprawdzanie nicków i kodów pokoju (czyste funkcje, bez DOM i bez Firebase).
// Nick może zawierać prawie wszystko: litery z dowolnego alfabetu (np. arabskie, chińskie), emoji, cudzysłowy, nawiasy.
// Odrzucamy tylko to, co naprawdę psuje grę: znaki zabronione w kluczach Firebase, znaki sterujące i niewidoczne
// (nick "pusty" na oko albo odwracający kierunek tekstu) oraz nazwy, które w JavaScripcie są wbudowanymi właściwościami.
// Wyświetlamy nicki wyłącznie przez innerText, więc nawet znaki typu < > " ' są bezpieczne.
// ========================================================
import { USTAWIENIA } from "./config.js";

// Tych znaków Firebase nie przyjmuje w kluczach (a nick jest kluczem w bazie), a "/" mógłby wejść w cudzą część bazy
const ZABRONIONE_W_BAZIE = /[.$#[\]/\\]/;

// Znaki sterujące i niewidoczne: sterujące (Cc), błędne (Cs), prywatne (Co), miękki łącznik, spacje zerowej szerokości,
// znaczniki kierunku tekstu (mogą odwrócić napis), "puste" litery (np. Hangul filler, pusty znak Braille'a).
// Zostawiamy ZWJ/ZWNJ (U+200D/200C) - są potrzebne do złożonych emoji i do pisma perskiego/arabskiego
const NIEWIDOCZNE = /[\p{Cc}\p{Cs}\p{Co}\u00AD\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200E\u200F\u2028\u2029\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]/u;

// Nick musi zawierać przynajmniej jedną widoczną rzecz: literę, cyfrę albo symbol (emoji to symbole)
const MA_WIDOCZNY_ZNAK = /[\p{L}\p{N}\p{S}]/u;

// Nazwy, które w JavaScript są wbudowanymi właściwościami obiektów - jako nick mogłyby rozwalić liczenie głosów
const ZAREZERWOWANE = [
    "__proto__", "__definegetter__", "__definesetter__", "__lookupgetter__", "__lookupsetter__",
    "constructor", "prototype", "hasownproperty", "isprototypeof",
    "propertyisenumerable", "tolocalestring", "tostring", "valueof",
];

// Liczba "znaków widzianych przez człowieka" (emoji z kilku kodów to jeden znak)
function policzZnaki(tekst) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
        return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(tekst)].length;
    }
    return Array.from(tekst).length;
}

// Zwraca { ok: true, nick: "oczyszczony nick" } albo { ok: false, blad: "tekst dla gracza" }
export function sprawdzNick(surowy) {
    // Porządkujemy: ujednolicamy znaki z akcentami, obcinamy spacje z brzegów i skracamy podwójne spacje w środku
    const nick = String(surowy ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
    const { min, max, maxBajtow } = USTAWIENIA.nick;

    if (nick === "") return { ok: false, blad: "Musisz podac swoj nick!" };

    if (ZABRONIONE_W_BAZIE.test(nick)) {
        return { ok: false, blad: "Nick nie moze zawierac znakow: . $ # [ ] / \\" };
    }
    if (NIEWIDOCZNE.test(nick)) {
        return { ok: false, blad: "Nick zawiera niedozwolone znaki (sterujace albo niewidoczne)!" };
    }

    const liczbaZnakow = policzZnaki(nick);
    if (liczbaZnakow < min || liczbaZnakow > max) {
        return { ok: false, blad: `Nick musi miec od ${min} do ${max} znakow!` };
    }
    if (new TextEncoder().encode(nick).length > maxBajtow) {
        return { ok: false, blad: "Nick jest za dlugi (za duzo znakow specjalnych)!" };
    }
    if (!MA_WIDOCZNY_ZNAK.test(nick)) {
        return { ok: false, blad: "Nick musi zawierac litere, cyfre albo symbol (np. emoji)!" };
    }
    // Same cyfry 0-9 jako nick (np. "1", "2", "3") Firebase potrafi zamienić na tablicę, co rozwaliłoby listę graczy
    if (/^[0-9]+$/.test(nick)) {
        return { ok: false, blad: "Nick nie moze skladac sie wylacznie z cyfr!" };
    }
    if (ZAREZERWOWANE.includes(nick.toLowerCase())) {
        return { ok: false, blad: "Ten nick jest zarezerwowany - wybierz inny!" };
    }
    return { ok: true, nick };
}

// Kod pokoju to dokładnie 4 cyfry (inaczej ktoś mógłby wpisać fragment ścieżki w bazie, np. "1234/gracze")
export function sprawdzKodPokoju(surowy) {
    const kod = String(surowy ?? "").trim();
    if (!/^\d{4}$/.test(kod)) return { ok: false, blad: "Kod pokoju to 4 cyfry!" };
    return { ok: true, kod };
}

// Hasło dostępu do gry: musi pasować do tego, co wpisałeś w liście hasla/ w konsoli Firebase. Używamy go jako części
// ścieżki w bazie, więc obowiązują te same zakazane znaki co w nickach (. $ # [ ] / \\) oraz brak znaków sterujących
export function sprawdzHaslo(surowe) {
    const haslo = String(surowe ?? "").trim();
    if (haslo === "") return { ok: false, blad: "Podaj haslo dostepu do gry!" };
    if (haslo.length > 64) return { ok: false, blad: "Haslo jest za dlugie (maks. 64 znaki)!" };
    if (ZABRONIONE_W_BAZIE.test(haslo) || /[\u0000-\u001F\u007F]/.test(haslo)) {
        return { ok: false, blad: "Haslo nie moze zawierac znakow: . $ # [ ] / \\ ani znakow sterujacych!" };
    }
    return { ok: true, haslo };
}
