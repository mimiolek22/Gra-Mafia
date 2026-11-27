// ========================================================
// PHASES.JS – konfiguracja faz gry (dane, zero logiki)
// Żeby dodać/zmienić fazę, edytujesz tylko ten plik.
// ========================================================

// Nazwy faz w jednym miejscu – unikamy literówek w stringach rozsianych po kodzie.
// Wartości są takie same jak dotychczas zapisywane w bazie ("aktualna_faza").
export const FAZA = {
    NOC_MAFIA: "noc_mafia",
    NOC_SPECJALNE: "noc_specjalne",
    DZIEN_DYSKUSJA: "dzien_dyskusja",
    DZIEN_GLOSOWANIE: "dzien_glosowanie",
};

// --- KONFIGURACJA FAZ GRY  --- //
// tytul/komunikat - teksty na ekranie, czasSekundy - długość fazy,
// nastepna - która faza jest po tej, czyGlosowanie - czy na końcu fazy podliczamy głosy
export const FAZY_GRY = {
    [FAZA.NOC_MAFIA]: {
        tytul: "NOC — Głosowanie Mafii",
        komunikat: "Miasto śpi. Mafia budzi się i wybiera cel do eliminacji...",
        czasSekundy: 60,
        nastepna: FAZA.NOC_SPECJALNE,
        czyGlosowanie: true
    },
    [FAZA.NOC_SPECJALNE]: {
        tytul: "NOC — Ruch Ról Specjalnych",
        komunikat: "Mafia zasypia. Budzą się role specjalne...",
        czasSekundy: 60,
        nastepna: FAZA.DZIEN_DYSKUSJA,
        czyGlosowanie: false
    },
    [FAZA.DZIEN_DYSKUSJA]: {
        tytul: "DZIEŃ — Dyskusja Miasta",
        komunikat: "Miasto się budzi! Macie 5 minut na dyskusję.",
        czasSekundy: 300,
        nastepna: FAZA.DZIEN_GLOSOWANIE,
        czyGlosowanie: false
    },
    [FAZA.DZIEN_GLOSOWANIE]: {
        tytul: "DZIEŃ — Głosowanie Obywateli",
        komunikat: "Czas na sąd! Wybierzcie osobę, która opuści miasto.",
        czasSekundy: 60,
        nastepna: FAZA.NOC_MAFIA,
        czyGlosowanie: true
    }
};
