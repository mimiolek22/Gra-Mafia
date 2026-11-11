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

// --- KONFIGURACJA ODBLOKOWYWANIA RÓL SPECJALNYCH --- //
const ROLE_SPECJALNE = [
    { rola: "lekarz", minGraczy: 4 }
    // Tutaj w przysz³oœci dopisujesz kolejne role, np.:
    // { rola: "detektyw", minGraczy: 5 }
];

// --- DYNAMICZNY GENERATOR TALII RÓL --- //
export function pobierzTalieRol(liczbaGraczy) {
    const talia = [];

    // 1. Liczba Mafii z Twojego wzoru: 3n-1, 3n, 3n+1
    const liczbaMafii = Math.floor((liczbaGraczy + 1) / 3);
    for (let i = 0; i < liczbaMafii; i++) {
        talia.push("mafia");
    }

    // 2. Automatyczne dodawanie ról specjalnych spe³niaj¹cych próg graczy
    ROLE_SPECJALNE.forEach(wpis => {
        if (liczbaGraczy >= wpis.minGraczy) {
            talia.push(wpis.rola);
        }
    });

    // 3. Uzupe³nienie reszty miejsc niewinnymi Obywatelami
    while (talia.length < liczbaGraczy) {
        talia.push("obywatel");
    }

    return talia;
}