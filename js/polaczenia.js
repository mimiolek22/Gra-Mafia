// ========================================================
// POLACZENIA.JS – decyzje o rozłączonych graczach (czyste funkcje: bez DOM i bez Firebase).
// Skąd wiemy, że gracz zniknął? Z dwóch źródeł:
//   puls          - czas (serwera, w ms) ostatniego sygnału życia, który jego przeglądarka zapisuje co kilka sekund
//   polaczony / rozlaczony_od - serwer sam zaznacza rozłączenie, gdy zauważy zerwane połączenie
// Sygnał życia jest ważniejszy, bo serwer po wyłączeniu internetu potrafi nie zauważyć rozłączenia przez kilka minut.
// ========================================================
import { STAN } from "./state.js";
import { USTAWIENIA } from "./config.js";

// Ile ms minęło od ostatniego znaku życia gracza. null = nie wiemy (np. gra dopiero ruszyła albo gracz jest w lobby)
export function brakSygnaluMs(gracz, teraz) {
    if (!gracz) return null;
    if (gracz.puls) return teraz - gracz.puls;
    if (gracz.polaczony === false && gracz.rozlaczony_od) return teraz - gracz.rozlaczony_od;
    return null;
}

// Czy pokazać przy graczu 📵 (rozłączony)?
// - Serwer zaznaczył rozłączenie (polaczony: false) -> 📵 od razu. Wyjątek: gracz dał znak życia PÓŹNIEJ niż
//   zaznaczono rozłączenie, czyli już wrócił (flaga za moment sama się odświeży).
// - Serwer nic nie zaznaczył, ale sygnał życia zniknął na dłużej niż uznajZaRozlaczonegoSek -> 📵.
export function czyRozlaczony(gracz, teraz) {
    const prog = USTAWIENIA.puls.uznajZaRozlaczonegoSek * 1000;

    if (gracz.polaczony === false) {
        if (gracz.puls && gracz.rozlaczony_od) return gracz.puls <= gracz.rozlaczony_od;
        if (gracz.puls) return (teraz - gracz.puls) >= prog;
        return true;
    }

    const brak = brakSygnaluMs(gracz, teraz);
    return brak !== null && brak >= prog;
}

// Czy temu graczowi minął czas na powrót do gry (czasNaPowrotSek z config.js)?
export function czyMinalCzasNaPowrot(gracz, teraz) {
    const brak = brakSygnaluMs(gracz, teraz);
    return brak !== null && brak >= USTAWIENIA.czasNaPowrotSek * 1000;
}

// Lista żywych graczy (poza Hostem), którzy nie dali znaku życia dłużej niż czas na powrót - ci mają zostać martwi.
// Hosta pomijamy: gdy jego czas minie, zamykamy cały pokój (patrz czyHostOdszedl)
export function znajdzRozlaczonychDoWyrzucenia(gracze, teraz) {
    return Object.keys(gracze || {}).filter((nick) =>
        !gracze[nick].czy_jest_hostem &&
        gracze[nick].stan === STAN.ZYWY &&
        czyMinalCzasNaPowrot(gracze[nick], teraz)
    );
}

// Czy Host jest nieobecny dłużej niż czas na powrót? Wtedy pokój jest zamykany - tak samo jak wcześniej,
// gdy Host wychodził z gry (ale teraz z zapasem czasu na chwilową utratę internetu)
export function czyHostOdszedl(gracze, teraz) {
    return Object.keys(gracze || {}).some((nick) =>
        gracze[nick].czy_jest_hostem && czyMinalCzasNaPowrot(gracze[nick], teraz)
    );
}
