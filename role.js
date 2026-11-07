//KLASA BAZOWA//ROLE// 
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

//KONKRETNE ROLE//
export class Obywatel extends Rola {
    constructor() {
        // Wywo³ujemy konstruktor rodzica (super) z konkretnymi danymi
        super("Obywatel", "miasto", "W nocy spisz, a w dzien szukasz mafii!");
    }
}

export class Mafia extends Rola {
    constructor() {
        super("Mafia", "mafia", "Co noc wybierasz jedn¹ osobe do eliminacji.");
    }
}

export class Lekarz extends Rola {
    constructor() {
        super("Lekarz", "miasto", "Co noc mo¿esz uratowac jedna osobe przed smiercia.");
    }
}

// --- REJESTR RÓL - s³ownik ³¹cz¹cy tekst z bazy z Klas¹//
export const RejestrRol = {
    "mafia": Mafia,
    "lekarz": Lekarz,
    "obywatel": Obywatel
    // Jak dodasz now¹ rolê, dopisujesz j¹ tylko tutaj, np:
    // "detektyw": Detektyw
};