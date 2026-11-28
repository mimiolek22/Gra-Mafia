// ========================================================
// HOST.JS – logika, którą wykonuje tylko Host (start gry, przełączanie faz, rozliczanie głosowania)
// Nie dotyka DOM – o wyświetlaniu komunikatów decyduje main.js.
// ========================================================
import { FAZA, FAZY_GRY } from "./phases.js";
import { przydzielRole, dostepneLiczbyGraczy } from "./roles.js";
import { wylonOfiare } from "./votes.js";
import { rozliczNoc } from "./night.js";
import { sprawdzZwyciezce } from "./win.js";
import { pobierzGraczy, zapiszStartGry, zapiszZmianeFazy, zapiszKoniecGry } from "./firebase.js";
import { state, STAN } from "./state.js";

// --- LOGIKA STARTU GRY (HOST) --- //
// Zwraca Promise: tekst błędu (do pokazania graczowi) albo null, gdy wszystko poszło dobrze
export function rozpocznijGre(roomCode) {
    // Pobieramy jednorazowo z bazy listę graczy z tego pokoju
    return pobierzGraczy(roomCode).then((gracze) => {
        // Sprawdzamy czy folder z graczami istnieje w bazie
        if (!gracze) return null;

        const playerNicks = Object.keys(gracze);

        // Losujemy role z puli przypisanej do obecnej liczby graczy
        const rolyGraczy = przydzielRole(playerNicks);

        // Jeśli dla tej liczby graczy nie ma zdefiniowanej puli w roles.js -> blokujemy start
        if (!rolyGraczy) {
            return `Brak puli rol dla ${playerNicks.length} graczy! Obslugiwana liczba graczy: ${dostepneLiczbyGraczy()}.`;
        }

        // Odpalamy pierwszą fazę (Noc)
        const pierwszaFaza = FAZY_GRY[FAZA.NOC];
        zapiszStartGry(roomCode, rolyGraczy, FAZA.NOC, Date.now() + (pierwszaFaza.czasSekundy * 1000));
        return null;
    });
}

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ I ROZLICZAJĄCA GŁOSOWANIE (Tylko Host) --- //
export function zmienFaze(roomCode, kluczNowejFazy) {
    const daneNowejFazy = FAZY_GRY[kluczNowejFazy];
    const room = state.room;
    if (!daneNowejFazy || !room) return;

    const konczacaSieFaza = FAZY_GRY[room.aktualna_faza];
    let wynik = null;
    let ofiara = null;
    let sledztwa = null;

    if (konczacaSieFaza && konczacaSieFaza.rozliczenie === "noc") {
        // Koniec nocy: rozliczamy zabójstwo mafii, leczenie lekarza i śledztwa detektywa naraz.
        // Komunikat jest taki sam, gdy mafia chybiła i gdy lekarz uratował ofiarę - nie zdradza, co się stało
        const noc = rozliczNoc(room.glosy, room.gracze);
        ofiara = noc.ofiara;
        sledztwa = noc.sledztwa;

        wynik = ofiara
            ? { ofiara, komunikat: `Tej nocy zginął: ${ofiara}!` }
            : { ofiara: null, komunikat: "Tej nocy nikt nie zginął." };

    } else if (konczacaSieFaza && konczacaSieFaza.rozliczenie === "glosowanie") {
        // Koniec głosowania miasta: podliczamy głosy
        ofiara = wylonOfiare(room.glosy, room.gracze);

        wynik = ofiara
            ? { ofiara, komunikat: `Wyeliminowano: ${ofiara}!` }
            : { ofiara: null, komunikat: "Nikt nie odpadl (remis lub brak glosow)." };
    }

    // --- SPRAWDZAMY KONIEC GRY --- //
    // Liczymy graczy tak, jakby ofiara już nie żyła (w bazie jeszcze tego nie zapisaliśmy)
    const graczePo = { ...room.gracze };
    if (ofiara && graczePo[ofiara]) {
        graczePo[ofiara] = { ...graczePo[ofiara], stan: STAN.MARTWY };
    }

    const zwyciezca = sprawdzZwyciezce(graczePo);
    if (zwyciezca) {
        zapiszKoniecGry(roomCode, ofiara, wynik ? wynik.komunikat : (room.ostatni_wynik || ""), zwyciezca);
        return;
    }

    zapiszZmianeFazy(roomCode, kluczNowejFazy, Date.now() + (daneNowejFazy.czasSekundy * 1000), wynik, sledztwa);
}
