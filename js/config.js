// ========================================================
// CONFIG.JS – ustawienia gry w jednym miejscu (czasy i limity). Tu zmieniasz liczby bez szukania ich w kodzie.
// ========================================================
export const USTAWIENIA = {
    // Jak długo (w ms) detektyw widzi wynik swojego śledztwa. Potem blok znika i jego ekran wygląda jak innych graczy
    czasWynikuSledztwaMs: 15000,

    // Ile sekund rozłączony gracz ma na powrót do gry (chwilowa utrata internetu, wygaszony ekran).
    // Po tym czasie jego przeglądarka (albo przeglądarka któregokolwiek innego gracza) sama oznacza go jako martwego
    // - zostaje na liście z 💀. Jeśli tyle czasu nie ma Hosta, pokój zostaje zamknięty (jak wcześniej, gdy Host wychodził).
    // Ustaw 0, żeby rozłączony gracz był uznawany za martwego od razu (przy najbliższym sprawdzeniu).
    czasNaPowrotSek: 60,

    // Co ile ms każda przeglądarka sprawdza, czy komuś minął czas na powrót
    sprawdzanieRozlaczonychMs: 5000,

    // Sygnał życia: w trakcie gry każda przeglądarka co coMs zapisuje w bazie swój czas. Dzięki temu inni widzą,
    // że gracz zniknął, nawet gdy serwer jeszcze nie zauważył utraty połączenia (po wyłączeniu internetu serwer
    // potrafi to zauważyć dopiero po kilku minutach albo wcale). Brak sygnału przez uznajZaRozlaczonegoSek
    // = gracz dostaje 📵, a po czasNaPowrotSek jest martwy.
    puls: { coMs: 10000, uznajZaRozlaczonegoSek: 25 },

    // Po ilu minutach pokój, w którym nikt nie jest połączony, jest uznawany za porzucony i sam się kasuje
    // (sprzątanie robi każda przeglądarka przy otwarciu strony i przy tworzeniu pokoju)
    czasPorzuconegoPokojuMin: 5,

    // Klucz reCAPTCHA v3 dla App Check (opcjonalna ochrona: baza przyjmie zapytania tylko ze strony, którą zatwierdzisz).
    // Zostaw "" , jeśli jeszcze nie skonfigurowałeś App Check w konsoli Firebase (patrz INSTRUKCJA_BEZPIECZENSTWA.md)
    appCheckSiteKey: "",

    // Limity nicku: min/max liczba znaków (emoji i litery z akcentami liczą się jako jeden znak)
    // oraz maksymalny rozmiar w bajtach (chroni przed nickami zbudowanymi z dziesiątek niewidocznych znaczków)
    nick: { min: 1, max: 16, maxBajtow: 64 },
};
