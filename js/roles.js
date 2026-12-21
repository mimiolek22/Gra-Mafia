// ========================================================
// ROLES.JS – role (jako dane), pule ról dla liczby graczy i losowanie ról
// Rola to zwykły obiekt z danymi, a nie klasa. Nowa rola = jeden wpis w RejestrRol + wpis w puli.
// ========================================================
import { FAZA } from "./phases.js";

//---SZABLONY RÓL---// zastępują dawne klasy: Rola, RolaMafii i RolaSpecjalna
// Pola roli:
//   nazwa          - np. "Lekarz"
//   druzyna        - np. "miasto", "mafia"
//   opis           - Wiadomość powitalna i opis roli dla gracza
//   glosuje        - w których fazach gracz o tej roli ma prawo oddać głos (w nocy: wykonać ruch)
//   widziGlosy     - w których fazach gracz widzi na bieżąco, kto na kogo głosuje
//   przyciski      - własny tekst przycisku w danej fazie (domyślnie "Głosuj")
//   akcjaNocna     - co rola robi w nocy: "zabij" (mafia), "lecz" (lekarz), "sprawdz" (detektyw) albo null (śpi)
//   nocNieNaSiebie - true = w nocy nie może wybrać samej siebie (np. detektyw)
//   tura           - klucz tury nocnej, w której rola się budzi (patrz TURY w phases.js) albo null (rola śpi całą noc)
//   umiejetnosc    - pełny opis działania roli (okna "Zasady i role" oraz "Umiejętność"); opis = krótkie powitanie w ramce roli
//   cel            - (opcjonalnie) własny cel roli; domyślnie cel jej drużyny (patrz DRUZYNY)

// Szablon bazowy (dawna klasa Rola): w dzień głosują wszyscy, głosy są jawne, w nocy rola śpi
const ROLA_BAZOWA = {
    glosuje: [FAZA.DZIEN_GLOSOWANIE],
    widziGlosy: [FAZA.DZIEN_GLOSOWANIE], // W dzień głosy są jawne dla wszystkich
    przyciski: {},
    akcjaNocna: null,
    nocNieNaSiebie: false,
    tura: null,
};

// Szablon roli miasta (dawna RolaSpecjalna) - każda rola miasta automatycznie trafia do drużyny "miasto"
const ROLA_MIASTA = {
    ...ROLA_BAZOWA,
    druzyna: "miasto",
};

// Szablon roli mafii (dawna RolaMafii) - każda rola mafii automatycznie trafia do drużyny "mafia"
// Mafia głosuje zarówno w dzień (jak każdy), jak i w nocy na eliminację,
// a w nocy widzi głosy swoich wspólników, w dzień widzi jawne głosy miasta
const ROLA_MAFII = {
    ...ROLA_BAZOWA,
    druzyna: "mafia",
    glosuje: [FAZA.NOC, ...ROLA_BAZOWA.glosuje],
    widziGlosy: [FAZA.NOC, ...ROLA_BAZOWA.widziGlosy],
    przyciski: { [FAZA.NOC]: "Wyeliminuj" },
    akcjaNocna: "zabij",
    tura: "mafia",
};

// --- DRUŻYNY: nazwa i domyślny cel (pokazywane w oknach "Zasady i role" oraz "Umiejętność") --- //
// Kolejność kluczy = kolejność grup w oknie "Zasady i role"
export const DRUZYNY = {
    miasto: { nazwa: "Miasto", cel: "Wyeliminować wszystkich mafiozów." },
    mafia: { nazwa: "Mafia", cel: "Doprowadzić do tego, by mafiozów było tyle samo lub więcej niż pozostałych żywych graczy." },
};

// --- REJESTR RÓL - słownik łączący tekst z bazy z rolą//// Jak dodasz nową rolę, dopisujesz ją tylko tutaj
export const RejestrRol = {
    "mafia": {
        ...ROLA_MAFII,
        nazwa: "Mafia",
        opis: "Co noc wybierasz jedną osobę do eliminacji.",
        umiejetnosc: "Co noc razem z pozostałymi mafiozami wybierasz jedną osobę do eliminacji. Decyduje większość zatwierdzonych głosów mafii (przy remisie nikt nie ginie), a w nocy widzisz wybory swoich wspólników. Lekarz może uratować wybraną ofiarę. W dzień udajesz zwykłego mieszkańca i głosujesz razem z miastem.",
    },
    "obywatel": {
        ...ROLA_MIASTA,
        nazwa: "Obywatel",
        opis: "W nocy śpisz, a w dzień szukasz mafii!",
        umiejetnosc: "Brak umiejętności specjalnej. W nocy śpisz, a w dzień dyskutujesz z innymi i głosujesz, kto ma opuścić miasto. Twoją bronią jest uważne słuchanie i trafne podejrzenia.",
    },
    // Lekarz w nocy wybiera osobę (może też siebie), którą chroni przed zabiciem.
    // Nie widzi cudzych wyborów w nocy (widziGlosy zostaje takie jak u Obywatela - tylko dzień)
    "lekarz": {
        ...ROLA_MIASTA,
        nazwa: "Lekarz",
        opis: "Co noc wybierasz jedną osobę (także siebie), którą ochronisz przed zabiciem przez mafię.",
        umiejetnosc: "Co noc wybierasz jedną osobę (także siebie), którą chronisz przed zabiciem przez mafię. Jeśli mafia wybrała właśnie ją, tej nocy nikt nie ginie. Nie dowiesz się, czy ochrona była potrzebna, a rano wszyscy widzą taki sam komunikat jak wtedy, gdy mafia chybiła.",
        glosuje: [FAZA.NOC, ...ROLA_MIASTA.glosuje],
        przyciski: { [FAZA.NOC]: "Ulecz" },
        akcjaNocna: "lecz",
        tura: "lekarz",
    },
    // Detektyw w nocy wybiera osobę do sprawdzenia (nie siebie); wynik dostaje rano, tylko on go widzi
    "detektyw": {
        ...ROLA_MIASTA,
        nazwa: "Detektyw",
        opis: "Co noc sprawdzasz jedną osobę - rano dowiesz się, czy należy do mafii.",
        umiejetnosc: "Co noc sprawdzasz jedną osobę (nie siebie). Rano dowiadujesz się, czy należy do mafii. Wynik widzisz tylko przez krótką chwilę (ok. 15 sekund), więc go zapamiętaj - nikt inny go nie widzi.",
        glosuje: [FAZA.NOC, ...ROLA_MIASTA.glosuje],
        przyciski: { [FAZA.NOC]: "Sprawdź" },
        akcjaNocna: "sprawdz",
        tura: "detektyw",
        nocNieNaSiebie: true,
    },
};

// Zamienia tekst z bazy (np. "mafia") na obiekt roli; nieznana rola = zwykły Obywatel
export function pobierzRole(klucz) {
    return RejestrRol[klucz] || RejestrRol["obywatel"];
}

// --- ZACHOWANIE ROLI W GŁOSOWANIU (dawne metody klasy Rola) --- //

// 1. Czy gracz o tej roli ma prawo oddać głos w obecnej fazie?
// tura - klucz aktualnej tury nocnej (gdy noc ma tury): w nocy rola może wykonać ruch tylko w SWOJEJ turze
export function czyMozeGlosowac(rola, faza, czyZywy, tura) {
    if (!czyZywy) return false; // Martwi nie głosują
    if (!rola.glosuje.includes(faza)) return false;
    if (faza === FAZA.NOC && tura && rola.tura !== tura) return false;
    return true;
}

// 2. Czy dany cel na liście jest poprawny do zagłosowania?
export function czyMozeGlosowacNa(rola, faza, mojNick, celNick, czyCelZywy, tura) {
    if (!czyCelZywy) return false;       // Nie głosujemy na martwych
    // Niektóre role w nocy nie mogą wybrać siebie (np. detektyw)
    if (faza === FAZA.NOC && rola.nocNieNaSiebie && mojNick === celNick) return false;
    return czyMozeGlosowac(rola, faza, true, tura);
}

// 3. Tekst wyświetlany na przycisku obok gracza
export function tekstPrzyciskuGlosu(rola, faza) {
    return rola.przyciski[faza] || "Głosuj";
}

// 4. Czy gracz widzi na bieżąco, kto na kogo głosuje w tej fazie?
export function czyWidziGlosy(rola, faza) {
    return rola.widziGlosy.includes(faza);
}

// --- SŁOWNIK PUL RÓL DLA KONKRETNEJ LICZBY GRACZY --- //
// W puli wpisujesz tylko role specjalne - reszta miejsc zostanie automatycznie dopełniona Obywatelami
export const PULE_ROL = {
    // Pula testowa 
    3: ["mafia", "obywatel", "obywatel"],

    // Pule z Lekarzem i Detektywem (brakujące miejsca = Obywatele)
    4: ["mafia", "lekarz"],
    5: ["mafia", "lekarz", "detektyw"],
    6: ["mafia", "lekarz", "detektyw"],
    7: ["mafia", "mafia", "lekarz", "detektyw"],

    // Docelowe pule gry 
    /*8: ["mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel"],
    9: ["mafia", "mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel"],
    10: ["mafia", "mafia", "mafia", "lekarz", "detektyw", "blazen", "obywatel", "obywatel", "obywatel", "obywatel"]*/

};

// Lista obsługiwanych liczb graczy, np. "3, 4, 5" (do komunikatu o błędzie)
export function dostepneLiczbyGraczy() {
    return Object.keys(PULE_ROL).join(", ");
}

// --- FUNKCJA POBIERAJĄCA PULĘ Z KONFIGURACJI --- //
export function pobierzTalieRol(liczbaGraczy) {
    // 1. Sprawdzamy, czy w słowniku istnieje pula dla dokładnej liczby graczy
    if (!PULE_ROL[liczbaGraczy]) {
        return null; // Zwracamy null, jeśli dla tej liczby osób nie ma jeszcze układu
    }

    // 2. Tworzymy kopię tablicy, aby tasowanie nie zepsuło oryginału w konfiguracji
    const talia = [...PULE_ROL[liczbaGraczy]];

    // 3. Zabezpieczenie: jeśli wpiszesz w puli tylko role specjalne (np. 4 role dla 8 graczy),
    // pętla automatycznie dopełni resztę miejsc zwykłymi Obywatelami
    while (talia.length < liczbaGraczy) {
        talia.push("obywatel");
    }

    return talia;
}

// --- LOSOWANIE RÓL (przeniesione ze script.js) --- //
// Dostaje listę nicków, zwraca obiekt { nick: "rola" } albo null, jeśli brak puli dla takiej liczby graczy
export function przydzielRole(nicki) {
    const taliaRol = pobierzTalieRol(nicki.length);
    if (!taliaRol) return null;

    // Mieszanie ról (Algorytm Fisher-Yates)
    for (let i = taliaRol.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [taliaRol[i], taliaRol[j]] = [taliaRol[j], taliaRol[i]];
    }

    // Przydzielanie wymieszanych ról graczom po kolei
    const rolyGraczy = {};
    nicki.forEach((nick, index) => {
        rolyGraczy[nick] = taliaRol[index];
    });
    return rolyGraczy;
}

// --- OPISY RÓL DLA OKIEN "ZASADY I ROLE" ORAZ "UMIEJĘTNOŚĆ" --- //

// Opis jednej roli: { nazwa, frakcja, cel, umiejetnosc }
export function opisRoli(klucz) {
    const rola = pobierzRole(klucz);
    const druzyna = DRUZYNY[rola.druzyna] || { nazwa: rola.druzyna, cel: "" };
    return {
        nazwa: rola.nazwa,
        frakcja: druzyna.nazwa,
        cel: rola.cel || druzyna.cel,
        umiejetnosc: rola.umiejetnosc || rola.opis,
    };
}

// Wszystkie role z opisami: [{ klucz, druzyna, nazwa, frakcja, cel, umiejetnosc }] (kolejność jak w rejestrze)
export function wszystkieRole() {
    return Object.keys(RejestrRol).map((klucz) => ({ klucz, druzyna: RejestrRol[klucz].druzyna, ...opisRoli(klucz) }));
}

// Liczby graczy, dla których jest zdefiniowany skład ról (rosnąco), np. [3, 4, 5, 6, 7]
export function dostepneLiczbyGraczyLista() {
    return Object.keys(PULE_ROL).map(Number).sort((a, b) => a - b);
}

// Skład ról dla danej liczby graczy: [{ klucz, nazwa, ilosc }] albo null, gdy brak puli dla takiej liczby
export function skladRol(liczbaGraczy) {
    const talia = pobierzTalieRol(liczbaGraczy);
    if (!talia) return null;

    const ilosci = {};
    talia.forEach((klucz) => { ilosci[klucz] = (ilosci[klucz] || 0) + 1; });
    return Object.keys(ilosci).map((klucz) => ({ klucz, nazwa: pobierzRole(klucz).nazwa, ilosc: ilosci[klucz] }));
}
