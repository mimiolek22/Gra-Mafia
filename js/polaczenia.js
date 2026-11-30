// ========================================================
// POLACZENIA.JS – decyzje o rozłączonych graczach (czyste funkcje: bez DOM i bez Firebase).
// Rozłączony gracz ma w bazie: polaczony: false oraz rozlaczony_od (czas serwera, w ms).
// ========================================================
import { STAN } from "./state.js";
import { USTAWIENIA } from "./config.js";

// Czy temu graczowi minął czas na powrót do gry?
export function czyMinalCzasNaPowrot(gracz, teraz) {
    if (!gracz || gracz.polaczony !== false || !gracz.rozlaczony_od) return false;
    return (teraz - gracz.rozlaczony_od) >= USTAWIENIA.czasNaPowrotSek * 1000;
}

// Lista żywych graczy (poza Hostem), którzy byli rozłączeni dłużej niż czas na powrót - ci mają zostać martwi.
// Hosta pomijamy: gdy jego czas minie, zamykamy cały pokój (patrz czyHostOdszedl)
export function znajdzRozlaczonychDoWyrzucenia(gracze, teraz) {
    return Object.keys(gracze || {}).filter((nick) =>
        !gracze[nick].czy_jest_hostem &&
        gracze[nick].stan === STAN.ZYWY &&
        czyMinalCzasNaPowrot(gracze[nick], teraz)
    );
}

// Czy Host jest rozłączony dłużej niż czas na powrót? Wtedy pokój jest zamykany - tak samo jak wcześniej,
// gdy Host wychodził z gry (ale teraz z zapasem czasu na chwilową utratę internetu)
export function czyHostOdszedl(gracze, teraz) {
    return Object.keys(gracze || {}).some((nick) =>
        gracze[nick].czy_jest_hostem && czyMinalCzasNaPowrot(gracze[nick], teraz)
    );
}
