// ========================================================
// PHASES.JS – konfiguracja faz gry (dane, zero logiki)
// Żeby dodać/zmienić fazę, edytujesz tylko ten plik.
// ========================================================

// Nazwy faz w jednym miejscu – unikamy literówek w stringach rozsianych po kodzie.
// Noc jest jedną fazą, ale składa się z TUR: role budzą się po kolei (patrz TURY niżej),
// a Host rozlicza wszystkie ruchy dopiero na końcu ostatniej tury.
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
// narracja - zdanie, które mówi głos narratora (telefon Hosta) na początku fazy
// Uwaga: dla nocy czasSekundy jest tylko zapasowym czasem, gdy w grze nie ma żadnej tury nocnej;
// normalnie noc trwa tyle, ile wszystkie jej tury razem
export const FAZY_GRY = {
    [FAZA.NOC]: {
        tytul: "NOC — Miasto śpi",
        komunikat: "Role budzą się po kolei. Poczekaj na swoją turę, a pozostali czekają do rana...",
        czasSekundy: 60,
        nastepna: FAZA.DZIEN_DYSKUSJA,
        rozliczenie: "noc",
        narracja: "Noc. Miasto zasypia."
    },
    [FAZA.DZIEN_DYSKUSJA]: {
        tytul: "DZIEŃ — Dyskusja Miasta",
        komunikat: "Miasto się budzi! Macie 5 minut na dyskusję.",
        czasSekundy: 300,
        nastepna: FAZA.DZIEN_GLOSOWANIE,
        rozliczenie: null,
        narracja: "Miasto budzi się. Zaczyna się dyskusja."
    },
    [FAZA.DZIEN_GLOSOWANIE]: {
        tytul: "DZIEŃ — Głosowanie Obywateli",
        komunikat: "Czas na sąd! Wybierzcie osobę, która opuści miasto.",
        czasSekundy: 60,
        nastepna: FAZA.NOC,
        rozliczenie: "glosowanie",
        narracja: "Czas na głosowanie. Wskażcie, kto ma opuścić miasto."
    }
};

// --- TURY NOCNE: w jakiej kolejności budzą się role --- //
// Klucz tury jest dowolnym tekstem; rola wskazuje swoją turę polem tura w roles.js (np. tura: "lekarz").
// Pola:
//   nazwa            - nazwa tury (dla Ciebie)
//   kolejnosc        - numer porządkowy: tury idą od najmniejszego (10, 20, 30...); zostawiaj odstępy na nowe
//   czasSekundy      - STAŁY czas tury; trwa tyle samo, nawet gdy rola już zagrała albo jej właściciel nie żyje
//                      (krótsza tura zdradzałaby, kto ma rolę lub że już nie żyje)
//   tylkoPierwszaNoc - true = tura odbywa się tylko w nocy nr 1 (np. Casanova wybierający kochankę)
//   budzenie/usypianie - co mówi głos narratora (telefon Hosta), gdy tura się zaczyna i kończy
// Tury, których roli nie ma w grze, są POMIJANE automatycznie. Tury ról, które zginęły, trwają dalej (jako pusta tura).
// Przykład tury dla nowej roli (odkomentuj i dopisz polem tura: "kochanek" w roli):
//   kochanek: { nazwa: "Casanova", kolejnosc: 10, czasSekundy: 25, tylkoPierwszaNoc: true,
//               budzenie: "Casanova, obudź się. Wybierz swoją kochankę.", usypianie: "Casanova zasypia." },
export const TURY = {
    mafia: {
        nazwa: "Mafia", kolejnosc: 20, czasSekundy: 30, tylkoPierwszaNoc: false,
        budzenie: "Mafia, obudź się. Wybierzcie ofiarę.", usypianie: "Mafia zasypia."
    },
    lekarz: {
        nazwa: "Lekarz", kolejnosc: 30, czasSekundy: 20, tylkoPierwszaNoc: false,
        budzenie: "Lekarz, obudź się. Wybierz, kogo uratować.", usypianie: "Lekarz zasypia."
    },
    detektyw: {
        nazwa: "Detektyw", kolejnosc: 40, czasSekundy: 20, tylkoPierwszaNoc: false,
        budzenie: "Detektyw, obudź się. Wybierz, kogo chcesz sprawdzić.", usypianie: "Detektyw zasypia."
    },
};
