// ========================================================
// PHASES.JS – konfiguracja faz gry (dane, zero logiki)
// Żeby dodać/zmienić fazę, edytujesz tylko ten plik.
// ========================================================

// Nazwy faz w jednym miejscu – unikamy literówek w stringach rozsianych po kodzie.
// Noc jest teraz JEDNA wspólna: mafia, lekarz i detektyw wykonują ruchy jednocześnie,
// a Host rozlicza je wszystkie dopiero na końcu nocy.
export const FAZA = {
    NOC: "noc",
    DZIEN_DYSKUSJA: "dzien_dyskusja",
    DZIEN_GLOSOWANIE: "dzien_glosowanie",
};

// --- KONFIGURACJA FAZ GRY  --- //
// tytul/komunikat - teksty na ekranie, czasSekundy - długość fazy, nastepna - która faza jest po tej,
// rozliczenie - co Host robi z głosami na końcu fazy:
//   "noc"        - rozlicza ruchy nocne (zabójstwo mafii, leczenie lekarza, śledztwo detektywa)
//   "glosowanie" - zwykłe głosowanie miasta (wygrywa większość, remis = nikt nie odpada)
//   null         - nic nie rozlicza
export const FAZY_GRY = {
    [FAZA.NOC]: {
        tytul: "NOC — Miasto śpi",
        komunikat: "Mafia wybiera ofiarę, a Lekarz i Detektyw wykonują swoje ruchy. Pozostali czekają do rana...",
        czasSekundy: 60,
        nastepna: FAZA.DZIEN_DYSKUSJA,
        rozliczenie: "noc"
    },
    [FAZA.DZIEN_DYSKUSJA]: {
        tytul: "DZIEŃ — Dyskusja Miasta",
        komunikat: "Miasto się budzi! Macie 5 minut na dyskusję.",
        czasSekundy: 300,
        nastepna: FAZA.DZIEN_GLOSOWANIE,
        rozliczenie: null
    },
    [FAZA.DZIEN_GLOSOWANIE]: {
        tytul: "DZIEŃ — Głosowanie Obywateli",
        komunikat: "Czas na sąd! Wybierzcie osobę, która opuści miasto.",
        czasSekundy: 60,
        nastepna: FAZA.NOC,
        rozliczenie: "glosowanie"
    }
};
