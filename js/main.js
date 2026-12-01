// ========================================================
// MAIN.JS – punkt startowy gry. Tylko łączy resztę plików:
// podpina przyciski, reaguje na zmiany pokoju w bazie i woła odpowiednie moduły.
// Sam nie rysuje (ui.js), nie zna bazy (firebase.js) i nie liczy głosów (votes.js / host.js).
// ========================================================
import { state } from "./state.js";
import { USTAWIENIA } from "./config.js";
import { czyRozlaczony } from "./polaczenia.js";
import { FAZY_GRY } from "./phases.js";
import { sprawdzNick, sprawdzKodPokoju } from "./nick.js";
import { zapiszSesje, wczytajSesje, wyczyscSesje } from "./sesja.js";
import {
    utworzPokoj, dolaczDoPokoju, wrocDoPokoju, opuscPokoj, usunPorzuconePokoje,
    nasluchujPokoju, nasluchujPolaczenia, czasSerwera,
    ustawObecnoscLobby, ustawObecnoscWGrze, wyslijPuls, oddajGlos, zapiszWybor
} from "./firebase.js";
import {
    rozpocznijGre, zmienFaze, wrocDoLobby, rozliczRozlaczonych, zamknijPokojJesliHostOdszedl
} from "./host.js";
import {
    pokazEkran, ustawStatusLogowania, resetLogowania, pokazLobby, renderLobby, renderGra,
    uruchomZegar, zatrzymajZegar, podepnijAkcjeGlosu, pokazBanerOffline
} from "./ui.js";

const el = (id) => document.getElementById(id);

// Od teraz cały kod liczy czas według zegara serwera (a nie zegara telefonu, który bywa przestawiony)
state.czasSerwera = czasSerwera;

//---TU FRAGMENT GDZIE PRZECHODZIMY DO LOBBY CZYLI UKRYWAMY LOGOWANIE--//
function showLobby(roomCode) {
    zapiszSesje(roomCode, state.myNick); // zapamiętujemy pokój w tej karcie (powrót po odświeżeniu strony)
    state.ekran = "lobby";
    pokazLobby(roomCode, state.isHost);

    // Jeden nasłuch na cały pokój (lista graczy, start gry, głosy, fazy - wszystko jest w danych pokoju).
    // Zapamiętujemy funkcję odpinającą, żeby po wyjściu z pokoju nie zostały "stare" nasłuchy.
    state.wylaczNasluch = nasluchujPokoju(roomCode, naZmianePokoju);
}

// Powrót z gry do lobby (Host kliknął "Wróć do lobby"): pokazujemy lobby i znów ustawiamy zachowanie "jak w lobby"
function przejdzDoLobby() {
    zatrzymajZegar();
    state.ekran = "lobby";
    state.obecnoscWGrze = false;
    state.ostatniKoniecFazy = null;
    state.trwaZmianaFazy = false;

    pokazLobby(state.roomCode, state.isHost);
    ustawObecnoscLobby(state.roomCode, state.myNick, state.isHost).catch(() => {});
}

// Czy dostaliśmy już rolę (czyli bierzemy udział w rozpoczętej grze)
function czyGramy(room) {
    const rola = room.gracze?.[state.myNick]?.rola;
    return Boolean(rola) && rola !== "nieprzypisana";
}

// --- WSZYSTKO CO SIĘ DZIEJE, GDY ZMIENI SIĘ COKOLWIEK W POKOJU --- //
// room = obiekt pokoju z bazy albo null (pokój usunięty)
function naZmianePokoju(room) {
    if (!room) { // Pokój usunięty (Host wyszedł albo był nieobecny za długo)
        alert(state.isHost
            ? "Pokoj zostal zamkniety (utracono polaczenie)."
            : "Host opuscil gre! Pokoj zostal zamkniety.");
        wrocDoMenu("Pokój został zamknięty.");
        return;
    }

    const ja = room.gracze?.[state.myNick];
    if (!ja) { // Nie ma nas na liście (np. w lobby serwer usunął nas po utracie połączenia)
        alert("Nie ma Cie juz na liscie graczy tego pokoju (utracone polaczenie?). Dolacz ponownie.");
        wrocDoMenu("Zostałeś usunięty z pokoju.");
        return;
    }

    // Pokój istnieje — zapamiętujemy jego stan i sprawdzamy czy Host kliknął "Rozpocznij Gre"
    state.room = room;
    state.isHost = Boolean(ja.czy_jest_hostem);

    // Koniec gry: zatrzymujemy zegar i pokazujemy podsumowanie (kto wygrał, role wszystkich)
    if (czyGramy(room) && room.stan_gry === "koniec") {
        zgloszObecnoscWGrze(room);
        zatrzymajZegar();
        state.ekran = "gra";
        pokazEkran("gameScreen");
        renderGra(room, state);
        return;
    }

    if (czyGramy(room) && room.stan_gry === "w_trakcie") {
        zgloszObecnoscWGrze(room);

        // Przełączamy widok z Lobby na Ekran Gry i rysujemy rozgrywkę
        state.ekran = "gra";
        pokazEkran("gameScreen");
        renderGra(room, state);
        synchronizujZegar(room);
        return;
    }

    // W każdym innym przypadku jesteśmy w lobby. Jeśli przed chwilą widzieliśmy grę (Host wrócił do lobby),
    // przełączamy widok z powrotem na lobby. Potem odświeżamy listę graczy
    if (state.ekran !== "lobby") przejdzDoLobby();
    renderLobby(room);
}

// --- OBECNOŚĆ W TRAKCIE GRY --- //
// Od startu gry rozłączenie nie wyrzuca nas z listy, tylko oznacza jako "rozłączony" (patrz firebase.js).
// Rejestrujemy to przy pierwszym wejściu do gry i po każdym odzyskaniu połączenia.
let obecnoscWToku = false;

function zgloszObecnoscWGrze(room) {
    if (!state.online || obecnoscWToku) return;

    const serwerUwazaZeJestesmyOffline = room.gracze?.[state.myNick]?.polaczony === false;
    if (state.obecnoscWGrze && !serwerUwazaZeJestesmyOffline) return;

    state.obecnoscWGrze = true;
    obecnoscWToku = true;
    ustawObecnoscWGrze(state.roomCode, state.myNick)
        .catch(() => { state.obecnoscWGrze = false; }) // spróbujemy przy następnej zmianie
        .finally(() => { obecnoscWToku = false; });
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
        // Tylko Host (z działającym połączeniem) wysyła do bazy sygnał przejścia do kolejnej fazy.
        // Po powrocie połączenia zegar jest synchronizowany jeszcze raz (patrz niżej)
        if (state.isHost && state.online && !state.trwaZmianaFazy) {
            state.trwaZmianaFazy = true;
            zmienFaze(state.roomCode, daneFazy.nastepna);
        }
    }, state.czasSerwera);
}

// --- POŁĄCZENIE Z BAZĄ: utrata i powrót internetu --- //
let sprzatnietoPokoje = false;

nasluchujPolaczenia((online) => {
    // Zapamiętujemy, od kiedy mamy połączenie: tuż po powrocie internetu nie oceniamy jeszcze innych graczy,
    // bo ich sygnały życia mogą dopiero dochodzić (patrz strażnik niżej)
    if (online && !state.online) state.onlineOd = Date.now();
    state.online = online;
    pokazBanerOffline(!online && Boolean(state.roomCode)); // pasek "Brak połączenia" tylko gdy jesteśmy w pokoju

    if (!online) return;

    // Przy pierwszym połączeniu sprzątamy porzucone pokoje (nikt w nich nie gra od kilku minut)
    if (!sprzatnietoPokoje) {
        sprzatnietoPokoje = true;
        usunPorzuconePokoje().catch(() => {});
    }

    // Połączenie wróciło. Serwer mógł w międzyczasie wykonać nasze akcje "przy rozłączeniu", więc rejestrujemy je od nowa
    const room = state.room;
    if (!room || !room.gracze?.[state.myNick]) return;

    if (state.ekran === "lobby") {
        ustawObecnoscLobby(state.roomCode, state.myNick, state.isHost).catch(() => {});
    } else if (czyGramy(room) && (room.stan_gry === "w_trakcie" || room.stan_gry === "koniec")) {
        state.obecnoscWGrze = false;
        zgloszObecnoscWGrze(room);
        wyslijSygnalZycia();

        // Czas fazy mógł minąć, gdy byliśmy offline. Po chwili (gdy dojdą świeże dane) synchronizujemy zegar jeszcze raz,
        // żeby Host mógł przełączyć fazę
        setTimeout(() => {
            if (state.room && state.room.stan_gry === "w_trakcie") {
                state.ostatniKoniecFazy = null;
                synchronizujZegar(state.room);
            }
        }, 1500);
    }
});

// --- SYGNAŁ ŻYCIA --- //
// W trakcie gry (także na ekranie końca) co kilka sekund zapisujemy w bazie swój czas. Inni gracze po nim widzą,
// że jesteśmy - nawet gdy serwer nie zauważył jeszcze zerwanego połączenia (np. po wyłączeniu Wi-Fi).
function wyslijSygnalZycia() {
    if (!state.online || state.ekran !== "gra" || !state.room) return;
    if (!state.room.gracze?.[state.myNick]) return; // nie ma nas na liście - nie tworzymy "ducha" w bazie
    wyslijPuls(state.roomCode, state.myNick).catch(() => {});
}
setInterval(wyslijSygnalZycia, USTAWIENIA.puls.coMs);

// Po powrocie do karty (odblokowanie telefonu, przełączenie z innej aplikacji) od razu dajemy znać, że jesteśmy
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wyslijSygnalZycia();
});

// --- STRAŻNIK ROZŁĄCZONYCH (co kilka sekund, w przeglądarce KAŻDEGO połączonego gracza) --- //
// Rozłączeni gracze, którzy nie wrócili na czas, sami stają się martwi (nie czekamy na zatwierdzenie przez Hosta),
// a gdy nie ma Hosta za długo, pokój się zamyka. Zapisy są takie same u wszystkich, więc nie przeszkadzają sobie.
let podpisRozlaczonych = ""; // kto jest teraz oznaczony jako 📵 (żeby przerysować listę tylko, gdy to się zmieni)

setInterval(() => {
    const room = state.room;
    if (!room || !state.online) return;

    // Tuż po powrocie internetu (albo po starcie strony) dajemy innym chwilę na nadesłanie sygnałów życia,
    // żeby nikogo nie uznać za nieobecnego tylko dlatego, że to MY dopiero wróciliśmy
    if (Date.now() - state.onlineOd < USTAWIENIA.puls.coMs * 1.5) return;

    if (room.stan_gry === "w_trakcie") {
        rozliczRozlaczonych(state.roomCode);
    }
    if (!state.isHost) {
        zamknijPokojJesliHostOdszedl(state.roomCode);
    }

    // Gdy ktoś przestał dawać znaki życia, w bazie nic się nie zmienia, więc sami odświeżamy listę, żeby pojawiło się 📵
    if (state.ekran === "gra") {
        const teraz = state.czasSerwera();
        const podpis = Object.keys(room.gracze || {})
            .filter((nick) => czyRozlaczony(room.gracze[nick], teraz))
            .sort().join("|");
        if (podpis !== podpisRozlaczonych) {
            podpisRozlaczonych = podpis;
            renderGra(room, state);
        }
    }
}, USTAWIENIA.sprawdzanieRozlaczonychMs);

// --- POWRÓT DO EKRANU LOGOWANIA (sprzątanie po wyjściu z pokoju) --- //
function wrocDoMenu(komunikat) {
    if (state.wylaczNasluch) state.wylaczNasluch(); // odpinamy nasłuch pokoju
    state.wylaczNasluch = null;
    state.room = null;
    state.roomCode = "";
    state.isHost = false;
    state.ekran = "login";
    state.obecnoscWGrze = false;
    state.ostatniKoniecFazy = null;
    state.trwaZmianaFazy = false;

    wyczyscSesje(); // po świadomym wyjściu nie wracamy automatycznie do tego pokoju
    pokazBanerOffline(false);
    zatrzymajZegar();
    resetLogowania(komunikat); // pokazuje login (ukrywa też ekran gry, jeśli gra była w toku)
}

//---STWORZ NOWY POKOJ---//
el("btnCreate").addEventListener("click", () => { //znajdz przycisk i czekaj na uzycie, gdy uzyty to wykonaj{ }
    const wynikNick = sprawdzNick(el("nickInput").value); //sprawdza nick (długość, dozwolone znaki) i ucina spaceje
    if (!wynikNick.ok) {//by był poprawny nick
        alert(wynikNick.blad);
        return;
    }
    if (!state.online) {
        ustawStatusLogowania("Brak polaczenia z baza!");
        return;
    }
    el("nickInput").value = wynikNick.nick; // pokazujemy nick po oczyszczeniu (np. bez podwójnych spacji)
    state.myNick = wynikNick.nick;
    state.isHost = true;

    usunPorzuconePokoje().catch(() => {}); // przy okazji sprzątamy stare, porzucone pokoje

    utworzPokoj(wynikNick.nick).then((roomCode) => { //then oczekiwanie na odpowiedz z bazy danych gdy zapis sie uda to wykonaj
        state.roomCode = roomCode;
        showLobby(roomCode); // funkcja uruhamiajca lobby (jako host)
    }).catch((error) => {
        ustawStatusLogowania("Blad polaczenia z baza!");
    });
});

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
el("btnJoin").addEventListener("click", () => {
    const wynikNick = sprawdzNick(el("nickInput").value);
    if (!wynikNick.ok) {
        alert(wynikNick.blad);
        return;
    }
    const wynikKod = sprawdzKodPokoju(el("roomCodeInput").value);
    if (!wynikKod.ok) {
        alert(wynikKod.blad);
        return;
    }
    if (!state.online) {
        ustawStatusLogowania("Brak polaczenia z baza!");
        return;
    }
    el("nickInput").value = wynikNick.nick;

    dolaczDoPokoju(wynikNick.nick, wynikKod.kod).then((wynik) => {
        switch (wynik.status) {
            case "ok": // dołączyliśmy do lobby
                state.myNick = wynik.nick;
                state.isHost = false;
                state.roomCode = wynikKod.kod;
                showLobby(wynikKod.kod); // zwykły gracz uruchamia widok lobby
                break;
            case "zajety":
                ustawStatusLogowania("Ten nick jest juz zajety w tym pokoju!");
                break;
            case "trwa":
                ustawStatusLogowania("Gra w tym pokoju juz trwa - nie mozna dolaczyc.");
                break;
            default:   // "brak"
                ustawStatusLogowania("Taki pokoj nie istnieje!");
        }
    }).catch((error) => {
        ustawStatusLogowania("Blad odczytu z bazy!");
    });
});

// --- POWRÓT DO POKOJU PO ODŚWIEŻENIU STRONY --- //
// Jeśli ta karta była w pokoju (patrz sesja.js), próbujemy wrócić na swoje miejsce.
// Działa tylko w tej samej karcie - po całkowitym zamknięciu strony powrotu nie ma
function przywrocSesje() {
    const sesja = wczytajSesje();
    if (!sesja) return;

    ustawStatusLogowania("Wracam do pokoju...");
    wrocDoPokoju(sesja.roomCode, sesja.nick).then((wynik) => {
        if (wynik.status !== "powrot") { // pokój już nie istnieje albo nas z niego usunięto
            wyczyscSesje();
            ustawStatusLogowania("Oczekuje...");
            return;
        }
        state.myNick = wynik.nick;
        state.isHost = wynik.czyHost;
        state.roomCode = sesja.roomCode;
        showLobby(sesja.roomCode); // dalej pokój sam przełączy nas na ekran gry
    }).catch(() => {
        ustawStatusLogowania("Blad odczytu z bazy!");
    });
}
przywrocSesje();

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
// Zabezpieczenie: zatwierdzony głos jest ostateczny, więc po jego oddaniu nic już nie zmieniamy.
// Bez połączenia też nie głosujemy - zapis czekałby w kolejce i mógłby trafić do bazy dopiero w następnej fazie
const juzGlosowalem = () => Boolean(state.room?.glosy?.[state.myNick]);

function mozemyZapisacGlos() {
    if (!state.online) {
        alert("Brak polaczenia z serwerem - poczekaj, az wroci, i sprobuj ponownie.");
        return false;
    }
    return !juzGlosowalem();
}

podepnijAkcjeGlosu({
    // "Głosuj"/"Wyeliminuj": zapisujemy wstępny wybór (inni uprawnieni widzą go jako niepotwierdzony)
    naWybor: (celNick) => {
        if (!mozemyZapisacGlos()) return;
        zapiszWybor(state.roomCode, state.myNick, celNick);
    },
    // "Zatwierdź": wstępny wybór staje się ostatecznym głosem (fajeczka)
    naZatwierdzenie: (celNick) => {
        if (!mozemyZapisacGlos()) return;
        oddajGlos(state.roomCode, state.myNick, celNick);
    },
    // "Anuluj": kasujemy wstępny wybór
    naAnulowanie: () => {
        if (!mozemyZapisacGlos()) return;
        zapiszWybor(state.roomCode, state.myNick, null);
    },
});

// --- KONIEC GRY: "WRÓĆ DO LOBBY" (tylko Host) --- //
// Pokój wraca do stanu sprzed gry, a wszyscy gracze sami przechodzą do lobby (bez wpisywania nowego kodu)
el("btnBackToLobby").addEventListener("click", () => {
    if (!state.isHost) return;
    if (!state.online) {
        alert("Brak polaczenia z serwerem - sprobuj ponownie, gdy wroci.");
        return;
    }
    wrocDoLobby(state.roomCode);
});

// --- KONIEC GRY: "WYJDŹ DO MENU" (każdy gracz) --- //
// Wychodzimy z pokoju: zwykły gracz znika z listy, a gdy wychodzi Host - pokój się zamyka (jak dawniej)
el("btnBackToMenu").addEventListener("click", () => {
    const { roomCode, myNick, isHost } = state;
    wrocDoMenu("Gra zakończona. Stwórz nowy pokój albo dołącz do innego.");
    opuscPokoj(roomCode, myNick, isHost).catch(() => {});
});
