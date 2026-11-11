//KLASA BAZOWA//ROLE// 
export class Rola {
    constructor(nazwa, druzyna, opis) {
        this.nazwa = nazwa;       // np. "Lekarz"
        this.druzyna = druzyna;   // np. "miasto", "mafia"
        this.opis = opis;         // Wiadomoœæ powitalna i instrukcja dla gracza
    }

    wykonajAkcjeNocna() {// Domyœlna akcja nocna (nadpisywana przez konkretne role)
        return null;
    }
}

//KONKRETNE ROLE//
export class Obywatel extends Rola {
    constructor() {
        // Wywo³ujemy konstruktor rodzica z konkretnymi danymi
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
export class Detektyw extends Rola {
    constructor() {
        super("Detektyw", "miasto", "Co noc mo¿esz sprawdziæ podejrzana osobê i dowiedzieæ siê czy jest z mafii");
    }
}
export class Terrorysta extends Rola {
    constructor() {
        super("Terrorysta", "miasto", "Gdy obywatele wwyzuca cie podczas glosowania mozesz wybrac osobe, ktora odpadnie z toba!");
    }
}
export class B³azen extends Rola {
    constructor() {
        super("B³azen", "freeluncer", "Twoim zadaniem jest  zostac wyglosowanym na obradach miasta. Wtedy wygrywasz gre!");
    }
}
// --- REJESTR RÓL - s³ownik ³¹cz¹cy tekst z bazy z Klas¹//// Jak dodasz now¹ rolê, dopisujesz j¹ tylko tutaj
export const RejestrRol = {
    "mafia": Mafia,
    "lekarz": Lekarz,
    "obywatel": Obywatel,
    "detektyw": Detektyw,
    "terrorysta": Terrorysta,
    "b³azen": B³azen,
};

// --- KONFIGURACJA ODBLOKOWYWANIA RÓL SPECJALNYCH --- //
const ROLE_SPECJALNE = [
    { rola: "lekarz", minGraczy: 8 },
    { rola: "detektyw", minGraczy: 8 },
    { rola: "terrorysta", minGraczy: 8 },
    { rola: "b³azen", minGraczy: 9 }, 
];

// --- DYNAMICZNY GENERATOR TALII RÓL --- //
export function pobierzTalieRol(liczbaGraczy) {
    const talia = [];
    const liczbaMafii = Math.floor((liczbaGraczy + 1) / 3); //liczba Mafii ze wzoru: 3n-1, 3n, 3n+1
    for (let i = 0; i < liczbaMafii; i++) {
        talia.push("mafia");
    }
    ROLE_SPECJALNE.forEach(wpis => { //automatyczne dodawanie ról specjalnych spe³niaj¹cych próg graczy
        if (liczbaGraczy >= wpis.minGraczy) {
            talia.push(wpis.rola);
        }
    });
    while (talia.length < liczbaGraczy) {//uzupe³nienie reszty miejsc niewinnymi Obywatelami
        talia.push("obywatel");
    }
    return talia;
}