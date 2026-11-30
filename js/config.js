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

    // Po ilu minutach pokój, w którym nikt nie jest połączony, jest uznawany za porzucony i sam się kasuje
    // (sprzątanie robi każda przeglądarka przy otwarciu strony i przy tworzeniu pokoju)
    czasPorzuconegoPokojuMin: 5,

    // Limity nicku: min/max liczba znaków (emoji i litery z akcentami liczą się jako jeden znak)
    // oraz maksymalny rozmiar w bajtach (chroni przed nickami zbudowanymi z dziesiątek niewidocznych znaczków)
    nick: { min: 1, max: 16, maxBajtow: 64 },
};
