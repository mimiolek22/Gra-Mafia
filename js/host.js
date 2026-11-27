// ========================================================
// HOST.JS – logika, którą wykonuje tylko Host (start gry, przełączanie faz, rozliczanie głosowania)
// Nie dotyka DOM – o wyświetlaniu komunikatów decyduje main.js.
// ========================================================
import { FAZA, FAZY_GRY } from "./phases.js";
import { przydzielRole, dostepneLiczbyGraczy } from "./roles.js";
import { wylonOfiare } from "./votes.js";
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

        // Odpalamy pierwszą fazę (Noc - Mafia)
        const pierwszaFaza = FAZY_GRY[FAZA.NOC_MAFIA];
        zapiszStartGry(roomCode, rolyGraczy, FAZA.NOC_MAFIA, Date.now() + (pierwszaFaza.czasSekundy * 1000));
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

    // Jeśli kończy się faza głosowania (noc_mafia lub dzien_glosowanie), podliczamy wyniki
    if (konczacaSieFaza && konczacaSieFaza.czyGlosowanie) {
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

    zapiszZmianeFazy(roomCode, kluczNowejFazy, Date.now() + (daneNowejFazy.czasSekundy * 1000), wynik);
}
