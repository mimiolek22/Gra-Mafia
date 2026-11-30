// ========================================================
// HOST.JS – logika gry po stronie Hosta (start gry, przełączanie faz, rozliczanie głosowania, powrót do lobby)
// oraz pilnowanie rozłączonych graczy (to robi przeglądarka KAŻDEGO połączonego gracza, nie tylko Hosta).
// Nie dotyka DOM – o wyświetlaniu komunikatów decyduje main.js.
// ========================================================
import { FAZA, FAZY_GRY } from "./phases.js";
import { przydzielRole, dostepneLiczbyGraczy } from "./roles.js";
import { wylonOfiare } from "./votes.js";
import { rozliczNoc } from "./night.js";
import { sprawdzZwyciezce } from "./win.js";
import { znajdzRozlaczonychDoWyrzucenia, czyHostOdszedl } from "./polaczenia.js";
import {
    pobierzGraczy, zapiszStartGry, zapiszZmianeFazy, zapiszKoniecGry, zapiszSmierciRozlaczonych,
    dopiszKomunikat, zapiszPowrotDoLobby, usunPokoj
} from "./firebase.js";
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

        // Odpalamy pierwszą fazę (Noc). Czas liczymy według zegara serwera, żeby wszyscy mieli ten sam koniec fazy
        const pierwszaFaza = FAZY_GRY[FAZA.NOC];
        zapiszStartGry(roomCode, rolyGraczy, FAZA.NOC, state.czasSerwera() + (pierwszaFaza.czasSekundy * 1000));
        return null;
    });
}

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ I ROZLICZAJĄCA GŁOSOWANIE (Tylko Host) --- //
export function zmienFaze(roomCode, kluczNowejFazy) {
    // Bez połączenia nie zapisujemy nic: zapisy czekałyby w kolejce i mogłyby wylądować w bazie dopiero
    // w następnej fazie
    if (!state.online) return;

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
        zapiszKoniecGry(roomCode, ofiara ? [ofiara] : [], wynik ? wynik.komunikat : (room.ostatni_wynik || ""), zwyciezca);
        return;
    }

    zapiszZmianeFazy(roomCode, kluczNowejFazy, state.czasSerwera() + (daneNowejFazy.czasSekundy * 1000), wynik, sledztwa);
}

// --- POWRÓT DO LOBBY PO ZAKOŃCZENIU GRY (Host) --- //
// Cały pokój wraca do stanu "jakby gracze dopiero dołączyli" - kody wpisywać ponownie nie trzeba
export function wrocDoLobby(roomCode) {
    const room = state.room;
    if (!state.online || !room || room.stan_gry !== "koniec") return;

    zapiszPowrotDoLobby(roomCode, room.gracze);
}

// --- ROZŁĄCZENI GRACZE (wołane co kilka sekund z main.js przez KAŻDEGO połączonego gracza) --- //
// Gracz rozłączony dłużej niż czasNaPowrotSek (config.js) zostaje na liście, ale jako martwy - nikt nie musi tego
// zatwierdzać. Zapisy są takie same bez względu na to, kto je wykona, więc kilka przeglądarek naraz nie przeszkadza.
// Po odejściu gracza sprawdzamy też, czy gra się nie skończyła (np. odszedł ostatni mafioso).
export function rozliczRozlaczonych(roomCode) {
    const room = state.room;
    if (!state.online || !room || room.stan_gry !== "w_trakcie") return;

    const wyrzuceni = znajdzRozlaczonychDoWyrzucenia(room.gracze, state.czasSerwera());
    if (wyrzuceni.length === 0) return;

    const graczePo = { ...room.gracze };
    wyrzuceni.forEach((nick) => {
        graczePo[nick] = { ...graczePo[nick], stan: STAN.MARTWY };
    });

    const zwyciezca = sprawdzZwyciezce(graczePo);
    if (zwyciezca) {
        zapiszKoniecGry(roomCode, wyrzuceni, null, zwyciezca);
    } else {
        zapiszSmierciRozlaczonych(roomCode, wyrzuceni);
    }

    // Komunikat "X opuścił grę." dopisujemy do tego, co już jest na ekranie (nic nie znika)
    wyrzuceni.forEach((nick) => dopiszKomunikat(roomCode, `${nick} opuścił grę.`));
}

// --- HOST ODSZEDŁ NA DŁUŻEJ (wołane co kilka sekund przez każdego połączonego gracza) --- //
// Tak jak wcześniej, gdy Host wychodził, pokój jest zamykany (wszyscy dostają komunikat i wracają do menu).
// Różnica: Host ma czasNaPowrotSek na powrót po chwilowej utracie internetu lub wygaszeniu ekranu.
export function zamknijPokojJesliHostOdszedl(roomCode) {
    const room = state.room;
    if (!state.online || !room) return;
    if (room.stan_gry !== "w_trakcie" && room.stan_gry !== "koniec") return;

    if (czyHostOdszedl(room.gracze, state.czasSerwera())) {
        usunPokoj(roomCode);
    }
}
