// --- KLASA BAZOWA (Rodzic wszystkich ról) --- //
export class Rola {
    constructor(nazwa, druzyna, opis) {
        this.nazwa = nazwa;       // np. "Lekarz"
        this.druzyna = druzyna;   // np. "miasto", "mafia"
        this.opis = opis;         // Wiadomoœæ powitalna i instrukcja dla gracza
    }

    // Domyœlna akcja nocna (nadpisywana przez konkretne role)
    wykonajAkcjeNocna() {
        return null;
    }
}

// --- KONKRETNE ROLE (Dzieci dziedzicz¹ce po Roli) --- //
export class Obywatel extends Rola {
    constructor() {
        // Wywo³ujemy konstruktor rodzica (super) z konkretnymi danymi
        super("Obywatel", "miasto", "W nocy œpisz, a w dzieñ szukasz mafii!");
    }
}

export class Mafia extends Rola {
    constructor() {
        super("Mafia", "mafia", "Co noc wybierasz jedn¹ osobê do eliminacji.");
    }
}

export class Lekarz extends Rola {
    constructor() {
        super("Lekarz", "miasto", "Co noc mo¿esz uratowaæ jedn¹ osobê przed œmierci¹.");
    }
}

// --- REJESTR RÓL (S³ownik ³¹cz¹cy tekst z bazy z Klas¹) --- //
export const RejestrRol = {
    "mafia": Mafia,
    "lekarz": Lekarz,
    "obywatel": Obywatel
    // Jak dodasz now¹ rolê, dopisujesz j¹ tylko tutaj, np:
    // "detektyw": Detektyw
};