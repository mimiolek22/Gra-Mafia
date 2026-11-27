// ========================================================
// HOST.JS – logika, którą wykonuje tylko Host (start gry, przełączanie faz, rozliczanie głosowania)
// Nie dotyka DOM – o wyświetlaniu komunikatów decyduje main.js.
// ========================================================
import { FAZA, FAZY_GRY } from "./phases.js";
import { przydzielRole, dostepneLiczbyGraczy } from "./roles.js";
import { wylonOfiare } from "./votes.js";
import { pobierzGraczy, zapiszStartGry, zapiszZmianeFazy } from "./firebase.js";
import { state } from "./state.js";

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
    if (!daneNowejFazy) return;

    const room = state.room;
    const konczacaSieFaza = room && FAZY_GRY[room.aktualna_faza];
    let wynik = null;

    // Jeśli kończy się faza głosowania (noc_mafia lub dzien_glosowanie), podliczamy wyniki
    if (konczacaSieFaza && konczacaSieFaza.czyGlosowanie) {
        const ofiara = wylonOfiare(room.glosy, room.gracze);

        wynik = ofiara
            ? { ofiara, komunikat: `Wyeliminowano: ${ofiara}!` }
            : { ofiara: null, komunikat: "Nikt nie odpadl (remis lub brak glosow)." };
    }

    zapiszZmianeFazy(roomCode, kluczNowejFazy, Date.now() + (daneNowejFazy.czasSekundy * 1000), wynik);
}
