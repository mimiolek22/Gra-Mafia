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

// Szablon bazowy (dawna klasa Rola): w dzień głosują wszyscy, głosy są jawne, w nocy rola śpi
const ROLA_BAZOWA = {
    glosuje: [FAZA.DZIEN_GLOSOWANIE],
    widziGlosy: [FAZA.DZIEN_GLOSOWANIE], // W dzień głosy są jawne dla wszystkich
    przyciski: {},
    akcjaNocna: null,
    nocNieNaSiebie: false,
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
};

// --- REJESTR RÓL - słownik łączący tekst z bazy z rolą//// Jak dodasz nową rolę, dopisujesz ją tylko tutaj
export const RejestrRol = {
    "mafia": {
        ...ROLA_MAFII,
        nazwa: "Mafia",
        opis: "Co noc wybierasz jedną osobę do eliminacji.",
    },
    "obywatel": {
        ...ROLA_MIASTA,
        nazwa: "Obywatel",
        opis: "W nocy śpisz, a w dzień szukasz mafii!",
    },
    // Lekarz w nocy wybiera osobę (może też siebie), którą chroni przed zabiciem.
    // Nie widzi cudzych wyborów w nocy (widziGlosy zostaje takie jak u Obywatela - tylko dzień)
    "lekarz": {
        ...ROLA_MIASTA,
        nazwa: "Lekarz",
        opis: "Co noc wybierasz jedną osobę (także siebie), którą ochronisz przed zabiciem przez mafię.",
        glosuje: [FAZA.NOC, ...ROLA_MIASTA.glosuje],
        przyciski: { [FAZA.NOC]: "Ulecz" },
        akcjaNocna: "lecz",
    },
    // Detektyw w nocy wybiera osobę do sprawdzenia (nie siebie); wynik dostaje rano, tylko on go widzi
    "detektyw": {
        ...ROLA_MIASTA,
        nazwa: "Detektyw",
        opis: "Co noc sprawdzasz jedną osobę - rano dowiesz się, czy należy do mafii.",
        glosuje: [FAZA.NOC, ...ROLA_MIASTA.glosuje],
        przyciski: { [FAZA.NOC]: "Sprawdź" },
        akcjaNocna: "sprawdz",
        nocNieNaSiebie: true,
    },
};

// Zamienia tekst z bazy (np. "mafia") na obiekt roli; nieznana rola = zwykły Obywatel
export function pobierzRole(klucz) {
    return RejestrRol[klucz] || RejestrRol["obywatel"];
}

// --- ZACHOWANIE ROLI W GŁOSOWANIU (dawne metody klasy Rola) --- //

// 1. Czy gracz o tej roli ma prawo oddać głos w obecnej fazie?
export function czyMozeGlosowac(rola, faza, czyZywy) {
    if (!czyZywy) return false; // Martwi nie głosują
    return rola.glosuje.includes(faza);
}

// 2. Czy dany cel na liście jest poprawny do zagłosowania?
export function czyMozeGlosowacNa(rola, faza, mojNick, celNick, czyCelZywy) {
    if (!czyCelZywy) return false;       // Nie głosujemy na martwych
    // Niektóre role w nocy nie mogą wybrać siebie (np. detektyw)
    if (faza === FAZA.NOC && rola.nocNieNaSiebie && mojNick === celNick) return false;
    return czyMozeGlosowac(rola, faza, true);
}

// 3. Tekst wyświetlany na przycisku obok gracza
export function tekstPrzyciskuGlosu(rola, faza) {
    return rola.przyciski[faza] || "Głosuj";
}

// 4. Czy gracz widzi na bieżąco, kto na kogo głosuje w tej fazie?
export function czyWidziGlosy(rola, faza) {
    return rola.widziGlosy.includes(faza);
}

// 5. Czy widz może zobaczyć wybór KONKRETNEGO gracza? W dzień - każdy każdego,
// a w nocy tylko ci, którzy wykonują tę samą akcję (mafia widzi mafię, ale nie widzi np. wyboru lekarza)
export function czyWidziGlosGracza(rolaPatrzacego, rolaGlosujacego, faza) {
    if (!czyWidziGlosy(rolaPatrzacego, faza)) return false;
    if (faza === FAZA.NOC) return rolaPatrzacego.akcjaNocna === rolaGlosujacego.akcjaNocna;
    return true;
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
