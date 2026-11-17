//KLASA BAZOWA//ROLE// 
export class Rola {
    constructor(nazwa, druzyna, opis) {
        this.nazwa = nazwa;       // np. "Lekarz"
        this.druzyna = druzyna;   // np. "miasto", "mafia"
        this.opis = opis;         // Wiadomoœæ powitalna i opis roli dla gracza
    }
    // 1. Czy gracz o tej roli ma prawo oddaæ g³os w obecnej fazie?
    czyMozeGlosowac(faza, czyZywy) {
        if (!czyZywy) return false; // Martwi nie g³osuj¹
        return faza === "dzien_glosowanie";
    }

    // 2. Czy dany cel na liœcie jest poprawny do zag³osowania?
    czyMozeGlosowacNa(faza, mojNick, celNick, czyCelZywy) {
        if (!czyCelZywy) return false;       // Nie g³osujemy na martwych
        if (mojNick === celNick) return false; // Blokada g³osowania na samego siebie
        return this.czyMozeGlosowac(faza, true);
    }

    // 3. Tekst wyœwietlany na przycisku obok gracza
    tekstPrzyciskuGlosu(faza) {
        return "G³osuj";
    }

    // 4. Czy gracz widzi na bie¿¹co, kto na kogo g³osuje w tej fazie?
    czyWidziGlosy(faza) {
        return faza === "dzien_glosowanie"; // W dzieñ g³osy s¹ jawne dla wszystkich
    }
}
//KLASY POCHODNE//ROLE SPECJALNE//
export class RolaMafii extends Rola {
    constructor(nazwa, opis) {
        // Ka¿da rola dziedzicz¹ca po RolaMafii automatycznie trafia do dru¿yny "mafia"
        super(nazwa, "mafia", opis);
    }
    // Mafia g³osuje zarówno w dzieñ (jak ka¿dy), jak i w nocy na eliminacjê
    czyMozeGlosowac(faza, czyZywy) {
        if (!czyZywy) return false;
        if (faza === "noc_mafia") return true;
        return super.czyMozeGlosowac(faza, czyZywy);
    }

    tekstPrzyciskuGlosu(faza) {
        if (faza === "noc_mafia") return "Wyeliminuj";
        return super.tekstPrzyciskuGlosu(faza);
    }

    // W nocy Mafia widzi g³osy swoich wspólników, w dzieñ widzi jawne g³osy miasta
    czyWidziGlosy(faza) {
        if (faza === "noc_mafia") return true;
        return super.czyWidziGlosy(faza);
    }
}
export class RolaSpecjalna extends Rola {
    constructor(nazwa, opis) {
        // Ka¿da rola specjalna miasta automatycznie trafia do dru¿yny "miasto"
        super(nazwa, "miasto", opis);
    }
}
//KLASY POCHODNE//KONKRETNE ROLÊ//
export class Obywatel extends Rola {
    constructor() {
        super("Obywatel", "miasto", "W nocy œpisz, a w dzieñ szukasz mafii!");
    }
}
export class Mafia extends RolaMafii {
    constructor() {
        super("Mafia", "Co noc wybierasz jedn¹ osobê do eliminacji.");
    }
}
// --- REJESTR RÓL - s³ownik ³¹cz¹cy tekst z bazy z Klas¹//// Jak dodasz now¹ rolê, dopisujesz j¹ tylko tutaj
export const RejestrRol = {
    "mafia": Mafia,
    "obywatel": Obywatel,
};

// --- S£OWNIK PUL RÓL DLA KONKRETNEJ LICZBY GRACZY --- //
export const PULE_ROL = {
    // Pula testowa 
    3: ["mafia", "obywatel", "obywatel"],

    // Docelowe pule gry 
    /*8: ["mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel"],
    9: ["mafia", "mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel"],
    10: ["mafia", "mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel", "obywatel"]*/
    
};

// --- FUNKCJA POBIERAJ¥CA PULÊ Z KONFIGURACJI --- //
export function pobierzTalieRol(liczbaGraczy) {
    // 1. Sprawdzamy, czy w s³owniku istnieje pula dla dok³adnej liczby graczy
    if (!PULE_ROL[liczbaGraczy]) {
        return null; // Zwracamy null, jeœli dla tej liczby osób nie ma jeszcze uk³adu
    }

    // 2. Tworzymy kopiê tablicy, aby tasowanie nie zepsu³o orygina³u w konfiguracji
    const talia = [...PULE_ROL[liczbaGraczy]];

    // 3. Zabezpieczenie: jeœli wpiszesz w puli tylko role specjalne (np. 4 role dla 8 graczy),
    // pêtla automatycznie dope³ni resztê miejsc zwyk³ymi Obywatelami
    while (talia.length < liczbaGraczy) {
        talia.push("obywatel");
    }

    return talia;
}