// ========================================================
// MAIN.JS – punkt startowy gry. Tylko łączy resztę plików:
// podpina przyciski, reaguje na zmiany pokoju w bazie i woła odpowiednie moduły.
// Sam nie rysuje (ui.js), nie zna bazy (firebase.js) i nie liczy głosów (votes.js / host.js).
// ========================================================
import { state } from "./state.js";
import { FAZY_GRY } from "./phases.js";
import { utworzPokoj, dolaczDoPokoju, nasluchujPokoju, oddajGlos, zapiszWybor } from "./firebase.js";
import { rozpocznijGre, zmienFaze } from "./host.js";
import {
    pokazEkran, ustawStatusLogowania, resetLogowania, pokazLobby, renderLobby, renderGra,
    uruchomZegar, zatrzymajZegar, podepnijAkcjeGlosu
} from "./ui.js";

const el = (id) => document.getElementById(id);

//---TU FRAGMENT GDZIE PRZECHODZIMY DO LOBBY CZYLI UKRYWAMY LOGOWANIE--//
function showLobby(roomCode) {
    pokazLobby(roomCode, state.isHost);

    // Jeden nasłuch na cały pokój (lista graczy, start gry, głosy, fazy - wszystko jest w danych pokoju).
    // Zapamiętujemy funkcję odpinającą, żeby po wyjściu z pokoju nie zostały "stare" nasłuchy.
    state.wylaczNasluch = nasluchujPokoju(roomCode, naZmianePokoju);
}

// --- WSZYSTKO CO SIĘ DZIEJE, GDY ZMIENI SIĘ COKOLWIEK W POKOJU --- //
// room = obiekt pokoju z bazy albo null (pokój usunięty)
function naZmianePokoju(room) {
    if (!room) { // Pokój usunięty (Host wyszedł)
        if (!state.isHost) {// Zwykły gracz wraca do menu:
            alert("Host opuscil gre! Pokoj zostal zamkniety.");
            wrocDoMenu("Pokój został zamknięty przez Hosta.");
        }
        return;
    }

    // Pokój istnieje — zapamiętujemy jego stan i sprawdzamy czy Host kliknął "Rozpocznij Gre"
    state.room = room;

    const myRoleString = room.gracze?.[state.myNick]?.rola;
    const czyGram = myRoleString && myRoleString !== "nieprzypisana"; // czy dostaliśmy rolę (bierzemy udział w grze)

    // Koniec gry: zatrzymujemy zegar i pokazujemy podsumowanie (kto wygrał, role wszystkich)
    if (czyGram && room.stan_gry === "koniec") {
        zatrzymajZegar();
        pokazEkran("gameScreen");
        renderGra(room, state);
        return;
    }

    if (czyGram && room.stan_gry === "w_trakcie") {
        // Przełączamy widok z Lobby na Ekran Gry i rysujemy rozgrywkę
        pokazEkran("gameScreen");
        renderGra(room, state);
        synchronizujZegar(room);
        return;
    }

    // W każdym innym przypadku jesteśmy jeszcze w lobby – odświeżamy listę graczy
    renderLobby(room);
}

// --- ZEGAR: startuje tylko wtedy, gdy zaczęła się NOWA faza --- //
// Poprawka: wcześniej zegar był restartowany przy każdym głosie w bazie, a flaga
// trwaZmianaFazy zerowana za każdym razem – co mogło dwa razy przełączyć fazę.
function synchronizujZegar(room) {
    const daneFazy = FAZY_GRY[room.aktualna_faza];
    if (!daneFazy) return;

    // Ta sama faza co wcześniej = zegar już chodzi, nic nie robimy
    if (room.koniec_fazy === state.ostatniKoniecFazy) return;

    state.ostatniKoniecFazy = room.koniec_fazy;
    state.trwaZmianaFazy = false;

    uruchomZegar(room.koniec_fazy, () => {
        // Tylko Host wysyła do bazy sygnał przejścia do kolejnej fazy
        if (state.isHost && !state.trwaZmianaFazy) {
            state.trwaZmianaFazy = true;
            zmienFaze(state.roomCode, daneFazy.nastepna);
        }
    });
}

// --- POWRÓT DO EKRANU LOGOWANIA (sprzątanie po wyjściu z pokoju) --- //
function wrocDoMenu(komunikat) {
    if (state.wylaczNasluch) state.wylaczNasluch(); // odpinamy nasłuch pokoju
    state.wylaczNasluch = null;
    state.room = null;
    state.ostatniKoniecFazy = null;
    state.trwaZmianaFazy = false;

    zatrzymajZegar();
    resetLogowania(komunikat); // pokazuje login (ukrywa też ekran gry, jeśli gra była w toku)
}

//---STWORZ NOWY POKOJ---//
el("btnCreate").addEventListener("click", () => { //znajdz przycisk i czekaj na uzycie, gdy uzyty to wykonaj{ }
    const nick = el("nickInput").value.trim(); //znajduje nik i ucina spaceje trimem
    if (nick === "") {//by był nick
        alert("Musisz podac swoj nick!");
        return;
    }
    state.myNick = nick;
    state.isHost = true;

    utworzPokoj(nick).then((roomCode) => { //then oczekiwanie na odpowiedz z bazy danych gdy zapis sie uda to wykonaj
        state.roomCode = roomCode;
        showLobby(roomCode); // funkcja uruhamiajca lobby (jako host)
    }).catch((error) => {
        ustawStatusLogowania("Blad polaczenia z baza!");
    });
});

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
el("btnJoin").addEventListener("click", () => {
    const nick = el("nickInput").value.trim();
    const roomCode = el("roomCodeInput").value.trim();
    if (nick === "" || roomCode === "") {
        alert("Musisz podac swoj nick i kod pokoju!");
        return;
    }
    state.myNick = nick;
    state.isHost = false;

    dolaczDoPokoju(nick, roomCode).then((znaleziono) => {
        if (znaleziono) {//jesli istnieje to jestesmy w pokoju
            state.roomCode = roomCode;
            showLobby(roomCode); // zwykły gracz uruchamia widok lobby
        } else {//jesli nie istnieje
            ustawStatusLogowania("Taki pokoj nie istnieje!");
        }
    }).catch((error) => {
        ustawStatusLogowania("Blad odczytu z bazy!");
    });
});

// --- LOGIKA PRZYCISKU "ROZPOCZNIJ GRE" (HOST) --- //
el("btnStartGame").addEventListener("click", () => {
    // Kod pokoju bierzemy ze stanu (nie z napisu na ekranie)
    rozpocznijGre(state.roomCode).then((blad) => {
        if (blad) alert(blad);
    });
});

// --- PRZYCISK POMIJANIA FAZY PRZEZ HOSTA --- //
el("btnSkipPhase").addEventListener("click", () => {
    const aktualnaFaza = state.room?.aktualna_faza;
    if (!state.isHost || !FAZY_GRY[aktualnaFaza]) return;

    zmienFaze(state.roomCode, FAZY_GRY[aktualnaFaza].nastepna);
});

// --- GŁOSOWANIE (przyciski rysuje ui.js przy graczu, a tu zapisujemy wynik kliknięć w bazie) --- //
// Zabezpieczenie: zatwierdzony głos jest ostateczny, więc po jego oddaniu nic już nie zmieniamy
const juzGlosowalem = () => Boolean(state.room?.glosy?.[state.myNick]);

podepnijAkcjeGlosu({
    // "Głosuj"/"Wyeliminuj": zapisujemy wstępny wybór (inni uprawnieni widzą go jako niepotwierdzony)
    naWybor: (celNick) => {
        if (juzGlosowalem()) return;
        zapiszWybor(state.roomCode, state.myNick, celNick);
    },
    // "Zatwierdź": wstępny wybór staje się ostatecznym głosem (fajeczka)
    naZatwierdzenie: (celNick) => {
        if (juzGlosowalem()) return;
        oddajGlos(state.roomCode, state.myNick, celNick);
    },
    // "Anuluj": kasujemy wstępny wybór
    naAnulowanie: () => {
        if (juzGlosowalem()) return;
        zapiszWybor(state.roomCode, state.myNick, null);
    },
});

// --- PRZYCISK "WRÓĆ DO MENU" (pokazuje się na końcu gry) --- //
el("btnBackToMenu").addEventListener("click", () => {
    wrocDoMenu("Gra zakończona. Stwórz nowy pokój albo dołącz do innego.");
});
