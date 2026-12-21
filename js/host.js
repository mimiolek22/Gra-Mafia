// ========================================================
// HOST.JS – logika gry po stronie Hosta (start gry, przełączanie faz, rozliczanie głosowania i nocy, powrót do lobby,
// pilnowanie rozłączonych graczy). Nie dotyka DOM – o wyświetlaniu komunikatów decyduje main.js.
// Host liczy grę na PEŁNYM widoku (state.pelny), w którym są role wszystkich i ruchy nocne - pozostali gracze
// takich danych w ogóle nie dostają (patrz dane.js i reguły bazy).
// ========================================================
import { FAZA, FAZY_GRY } from "./phases.js";
import { przydzielRole, dostepneLiczbyGraczy } from "./roles.js";
import { zbudujHarmonogramNocy, nastepnaTura, czasTurySek, turaRoli } from "./tury.js";
import { wylonOfiare } from "./votes.js";
import { rozliczNoc } from "./night.js";
import { sprawdzZwyciezce } from "./win.js";
import { znajdzRozlaczonychDoWyrzucenia, czyHostOdszedl } from "./polaczenia.js";
import {
    pobierzGraczy, zapiszStartGry, zapiszZmianeFazy, zapiszTure, zapiszKoniecGry, zapiszSmierciRozlaczonych,
    dopiszKomunikat, zapiszPowrotDoLobby, usunPokoj
} from "./firebase.js";
import { state, STAN } from "./state.js";

// Odrzucony zapis (np. reguły bazy odmówiły) trafia do konsoli, zamiast znikać po cichu
const bladZapisu = (e) => console.warn("Zapis Hosta odrzucony:", e?.message || e);

// Przygotowuje noc: harmonogram tur dla danego numeru nocy, pierwszą turę i czas jej trwania w sekundach.
// Tury ról, których nie ma w grze, są pominięte; gdy nie ma żadnej tury, noc trwa tyle, co zapasowy czas fazy
function przygotujNoc(rolyGraczy, numerNocy) {
    const tury = zbudujHarmonogramNocy(rolyGraczy, numerNocy);
    const tura = tury[0] || null;
    const czasSek = tura ? czasTurySek(tura) : FAZY_GRY[FAZA.NOC].czasSekundy;
    return { nocNr: numerNocy, tury, tura, czasSek };
}

// { nick: rola } dla wszystkich graczy, którzy rolę mają (ujawniane na końcu gry)
function rolyWszystkich(gracze) {
    const wynik = {};
    for (const nick in gracze) {
        if (gracze[nick].rola) wynik[nick] = gracze[nick].rola;
    }
    return wynik;
}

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

        // Role zapisujemy prywatnie pod numerem każdego gracza (uid) - czyta je tylko on i Host
        const uidyGraczy = {};
        playerNicks.forEach((nick) => { uidyGraczy[nick] = gracze[nick].uid; });

        // Odpalamy pierwszą fazę (Noc) i jej pierwszą turę. Czas liczymy według zegara serwera,
        // żeby wszyscy mieli ten sam koniec tury
        const noc = przygotujNoc(rolyGraczy, 1);
        const turyGraczy = {};
        playerNicks.forEach((nick) => { turyGraczy[nick] = turaRoli(rolyGraczy[nick]); });

        return zapiszStartGry(roomCode, rolyGraczy, uidyGraczy, FAZA.NOC, state.czasSerwera() + (noc.czasSek * 1000), { ...noc, turyGraczy })
            .then(() => null);
    });
}

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ I ROZLICZAJĄCA GŁOSOWANIE (Tylko Host) --- //
export function zmienFaze(roomCode, kluczNowejFazy) {
    // Bez połączenia nie zapisujemy nic: zapisy czekałyby w kolejce i mogłyby wylądować w bazie dopiero
    // w następnej fazie
    if (!state.online) return;

    const daneNowejFazy = FAZY_GRY[kluczNowejFazy];
    const room = state.pelny;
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
        zapiszKoniecGry(roomCode, ofiara ? [ofiara] : [], wynik ? wynik.komunikat : (room.ostatni_wynik || ""), zwyciezca, rolyWszystkich(room.gracze)).catch(bladZapisu);
        return;
    }

    // Zaczyna się noc: nowy numer nocy, harmonogram tur z ról w grze (także martwych) i czas pierwszej tury
    let noc = null;
    let czasSek = daneNowejFazy.czasSekundy;
    if (kluczNowejFazy === FAZA.NOC) {
        const rolyGraczy = {};
        for (const nick in room.gracze) rolyGraczy[nick] = room.gracze[nick].rola;
        const przygotowana = przygotujNoc(rolyGraczy, (room.noc_nr || 0) + 1);
        noc = { nocNr: przygotowana.nocNr, tury: przygotowana.tury, tura: przygotowana.tura };
        czasSek = przygotowana.czasSek;
    }

    zapiszZmianeFazy(roomCode, kluczNowejFazy, state.czasSerwera() + (czasSek * 1000), wynik, sledztwa, noc).catch(bladZapisu);
}

// --- NASTĘPNY KROK (koniec tury albo fazy) --- //
// Wołane, gdy minie czas albo Host kliknie "Pomiń". W nocy przechodzi do następnej tury; po ostatniej turze
// (albo w dzień) przechodzi do następnej fazy, a przy tym rozlicza ruchy lub głosy
export function nastepnyKrok(roomCode) {
    if (!state.online) return;

    const room = state.pelny;
    if (!room) return;

    if (room.aktualna_faza === FAZA.NOC && room.tura) {
        const nastepna = nastepnaTura(room.tury || [], room.tura);
        if (nastepna) {
            zapiszTure(roomCode, nastepna, state.czasSerwera() + (czasTurySek(nastepna) * 1000)).catch(bladZapisu);
            return;
        }
    }

    const daneFazy = FAZY_GRY[room.aktualna_faza];
    if (daneFazy) zmienFaze(roomCode, daneFazy.nastepna);
}

// --- POWRÓT DO LOBBY PO ZAKOŃCZENIU GRY (Host) --- //
// Cały pokój wraca do stanu "jakby gracze dopiero dołączyli" - kody wpisywać ponownie nie trzeba
export function wrocDoLobby(roomCode) {
    const room = state.room;
    if (!state.online || !room || room.stan_gry !== "koniec") return;

    zapiszPowrotDoLobby(roomCode, room.gracze).catch(bladZapisu);
}

// --- ROZŁĄCZENI GRACZE (wołane co kilka sekund z main.js przez Hosta) --- //
// Gracz bez znaku życia dłużej niż czasNaPowrotSek (config.js) zostaje na liście, ale jako martwy - nikt nie musi
// tego zatwierdzać, robi to przeglądarka Hosta sama. (Tylko Host zna role, więc tylko on może ocenić, czy odejście
// gracza kończy grę, np. gdy odszedł ostatni mafioso.)
export function rozliczRozlaczonych(roomCode) {
    const room = state.pelny;
    if (!state.isHost || !state.online || !room || state.room?.stan_gry !== "w_trakcie") return;

    const wyrzuceni = znajdzRozlaczonychDoWyrzucenia(room.gracze, state.czasSerwera());
    if (wyrzuceni.length === 0) return;

    const graczePo = { ...room.gracze };
    wyrzuceni.forEach((nick) => {
        graczePo[nick] = { ...graczePo[nick], stan: STAN.MARTWY };
    });

    const zwyciezca = sprawdzZwyciezce(graczePo);
    if (zwyciezca) {
        zapiszKoniecGry(roomCode, wyrzuceni, null, zwyciezca, rolyWszystkich(room.gracze)).catch(bladZapisu);
    } else {
        zapiszSmierciRozlaczonych(roomCode, wyrzuceni).catch(bladZapisu);
    }

    // Komunikat "X opuścił grę." dopisujemy do tego, co już jest na ekranie (nic nie znika)
    wyrzuceni.forEach((nick) => dopiszKomunikat(roomCode, `${nick} opuścił grę.`).catch(bladZapisu));
}

// --- HOST ODSZEDŁ NA DŁUŻEJ (wołane co kilka sekund przez każdego gracza, który nie jest Hostem) --- //
// Tak jak wcześniej, gdy Host wychodził, pokój jest zamykany (wszyscy dostają komunikat i wracają do menu).
// Różnica: Host ma czasNaPowrotSek na powrót po chwilowej utracie internetu lub wygaszeniu ekranu.
// Reguły bazy same sprawdzają, czy Host rzeczywiście milczy od ponad ok. minuty - bez tego zapis zostanie odrzucony.
export function zamknijPokojJesliHostOdszedl(roomCode) {
    const room = state.room;
    if (!state.online || !room) return;

    if (czyHostOdszedl(room.gracze, state.czasSerwera())) {
        usunPokoj(roomCode).catch(() => {});
    }
}
