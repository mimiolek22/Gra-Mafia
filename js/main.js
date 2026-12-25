// ========================================================
// MAIN.JS – punkt startowy gry. Tylko łączy resztę plików:
// podpina przyciski, reaguje na zmiany pokoju w bazie i woła odpowiednie moduły.
// Sam nie rysuje (ui.js), nie zna bazy (firebase.js) i nie liczy głosów (votes.js / host.js).
// ========================================================
import { state } from "./state.js";
import { USTAWIENIA } from "./config.js";
import { FAZA, FAZY_GRY } from "./phases.js";
import { pobierzRole } from "./roles.js";
import { sprawdzNick, sprawdzKodPokoju, sprawdzHaslo as sprawdzFormatHasla } from "./nick.js";
import {
    zapiszSesje, wczytajSesje, wyczyscSesje, wczytajUstawieniaDzwieku, zapiszUstawieniaDzwieku
} from "./sesja.js";
import { zdarzeniaZmiany } from "./narracja.js";
import { odblokujDzwiek, wykonaj, opisMozliwosci, listaGlosowPolskich, wibruj, powiedz } from "./dzwiek.js";
import { nowePamieci, zbudujWidoki, podpisWidoku } from "./dane.js";
import { czyRozlaczony } from "./polaczenia.js";
import {
    zaloguj, sprawdzHaslo,
    utworzPokoj, dolaczDoPokoju, wrocDoPokoju, opuscPokoj, usunPorzuconePokoje,
    nasluchujPub, nasluchujPulsow, nasluchujRoli, nasluchujSekretowHosta, nasluchujMafii,
    nasluchujMojegoRuchu, nasluchujSledztwa, nasluchujPolaczenia, czasSerwera,
    ustawObecnoscLobby, ustawObecnoscWGrze, wyslijPuls, oddajGlos, zapiszWybor
} from "./firebase.js";
import {
    rozpocznijGre, nastepnyKrok, wrocDoLobby, rozliczRozlaczonych, zamknijPokojJesliHostOdszedl
} from "./host.js";
import {
    pokazEkran, ustawStatusLogowania, resetLogowania, pokazLobby, renderLobby, renderGra, wypelnijZasady,
    uruchomZegar, zatrzymajZegar, podepnijAkcjeGlosu, pokazBanerOffline,
    ustawFormularzDzwieku, odswiezListeGlosow, podepnijFormularzDzwieku, pokazInfoDzwieku
} from "./ui.js";

const el = (id) => document.getElementById(id);

// Od teraz cały kod liczy czas według zegara serwera (a nie zegara telefonu, który bywa przestawiony)
state.czasSerwera = czasSerwera;
state.zrodla = nowePamieci();
wypelnijZasady(); // treść okna "Zasady i role" w lobby (zasady, role i ich opisy, składy ról)

// --- ANONIMOWE LOGOWANIE --- //
// Każda karta przeglądarki dostaje własny numer gracza (uid); po nim baza rozpoznaje, czyje dane można czytać.
// Przyciski czekają na zakończenie logowania.
const inicjalizacja = zaloguj().then((uid) => { state.uid = uid; });
inicjalizacja.catch(() => {
    ustawStatusLogowania("Logowanie nie powiodlo sie - wlacz logowanie anonimowe (Authentication) w konsoli Firebase.");
});

//---TU FRAGMENT GDZIE PRZECHODZIMY DO LOBBY CZYLI UKRYWAMY LOGOWANIE--//
function showLobby(roomCode) {
    zapiszSesje(roomCode, state.myNick, state.haslo); // zapamiętujemy pokój w tej karcie (powrót po odświeżeniu strony)
    state.ekran = "lobby";
    pokazLobby(roomCode, state.isHost);

    // Osobne nasłuchy na to, co wolno nam czytać (publiczne dane pokoju, sygnały życia, moja rola...).
    // Zapamiętujemy funkcje odpinające, żeby po wyjściu z pokoju nie zostały "stare" nasłuchy.
    podepnijNasluchy(roomCode);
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

// --- NASŁUCHY NA DANE POKOJU --- //
// Dane pokoju są w kilku miejscach bazy o różnych uprawnieniach. Każdy gracz słucha tylko swoich części,
// a dane.js składa z nich jeden widok. Host dostaje dodatkowo wszystkie dane prywatne (do liczenia gry).
let wylaczniki = [];
let wylacznikMafii = null;

function podepnijNasluchy(roomCode) {
    odepnijNasluchy();
    state.zrodla = nowePamieci();

    wylaczniki.push(nasluchujPub(roomCode, (pub) => {
        if (pub === null) { naZmianePokoju(null); return; } // pokój zniknął
        state.zrodla.pub = pub;
        dostosujNasluchyDoRoli();
        przebuduj();
    }));

    // Sygnały życia mają własny nasłuch i NIE przerysowują ekranu (patrz podpisWidoku w dane.js)
    wylaczniki.push(nasluchujPulsow(roomCode, (uid, czas) => {
        if (czas === null) delete state.zrodla.pulsy[uid];
        else state.zrodla.pulsy[uid] = czas;
        przebuduj();
    }));

    if (state.isHost) {
        wylaczniki.push(nasluchujSekretowHosta(roomCode, (sekrety) => {
            state.zrodla.sekrety = sekrety;
            przebuduj();
        }));
    } else {
        wylaczniki.push(nasluchujRoli(roomCode, state.uid, (rola) => {
            state.zrodla.mojaRola = rola;
            dostosujNasluchyDoRoli();
            przebuduj();
        }));
        wylaczniki.push(nasluchujMojegoRuchu(roomCode, state.myNick, (ruch) => {
            state.zrodla.mojRuch = ruch;
            przebuduj();
        }));
        wylaczniki.push(nasluchujSledztwa(roomCode, state.myNick, (sledztwo) => {
            state.zrodla.mojeSledztwo = sledztwo;
            przebuduj();
        }));
    }
}

// Wybory nocne mafii może czytać tylko mafia, więc ten nasłuch włączamy dopiero, gdy wiemy, że jesteśmy mafią
function dostosujNasluchyDoRoli() {
    if (state.isHost) return; // Host czyta wszystko jednym nasłuchem
    const rola = state.zrodla.mojaRola;

    if (rola === "mafia" && !wylacznikMafii) {
        wylacznikMafii = nasluchujMafii(state.roomCode, (dane) => {
            state.zrodla.mafia = dane;
            przebuduj();
        });
    } else if (rola !== "mafia" && wylacznikMafii) {
        wylacznikMafii();
        wylacznikMafii = null;
        state.zrodla.mafia = null;
    }
}

function odepnijNasluchy() {
    wylaczniki.forEach((wyl) => wyl());
    wylaczniki = [];
    if (wylacznikMafii) { wylacznikMafii(); wylacznikMafii = null; }
}
state.wylaczNasluch = odepnijNasluchy;

// --- SKŁADANIE WIDOKU I PRZERYSOWYWANIE --- //
// Po każdej zmianie danych składamy widok pokoju, ale ekran rysujemy TYLKO wtedy, gdy zmieniło się coś, co widać
// (np. sam sygnał życia nie zmienia niczego na ekranie), i najwyżej raz na ~30 ms - to oszczędza baterię telefonu.
let renderZaplanowany = null;

function przebuduj() {
    const ja = state.zrodla.pub?.gracze?.[state.myNick];
    if (ja) state.isHost = Boolean(ja.czy_jest_hostem);

    const widoki = zbudujWidoki(state.zrodla, { myNick: state.myNick, myUid: state.uid, isHost: state.isHost });
    if (!widoki.ui) return;

    state.room = widoki.ui;
    state.pelny = widoki.pelny;

    const podpis = podpisWidoku(widoki.ui, { myNick: state.myNick, isHost: state.isHost, teraz: state.czasSerwera() });
    if (podpis === state.ostatniPodpis) return;
    state.ostatniPodpis = podpis;

    if (renderZaplanowany) return;
    renderZaplanowany = setTimeout(() => {
        renderZaplanowany = null;
        if (state.room) naZmianePokoju(state.room);
    }, 30);
}

// --- WSZYSTKO CO SIĘ DZIEJE, GDY ZMIENI SIĘ COŚ WIDOCZNEGO W POKOJU --- //
// room = widok pokoju dla tego gracza albo null (pokój usunięty)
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

    state.isHost = Boolean(ja.czy_jest_hostem);

    // Koniec gry: zatrzymujemy zegar i pokazujemy podsumowanie (kto wygrał, role wszystkich)
    if (czyGramy(room) && room.stan_gry === "koniec") {
        obsluzNarracje(room);
        zgloszObecnoscWGrze(room);
        zatrzymajZegar();
        state.ekran = "gra";
        pokazEkran("gameScreen");
        renderGra(room, state);
        return;
    }

    if (czyGramy(room) && room.stan_gry === "w_trakcie") {
        obsluzNarracje(room);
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
    if (room.stan_gry === "lobby") poprzedniaNarracja = { lobby: true }; // następna zmiana (start gry) zostanie ogłoszona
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
            nastepnyKrok(state.roomCode); // w nocy: następna tura, po ostatniej turze: rozliczenie nocy i dzień
        }
    }, state.czasSerwera);
}

// --- POŁĄCZENIE Z BAZĄ: utrata i powrót internetu --- //
nasluchujPolaczenia((online) => {
    // Zapamiętujemy, od kiedy mamy połączenie: tuż po powrocie internetu nie oceniamy jeszcze innych graczy,
    // bo ich sygnały życia mogą dopiero dochodzić (patrz strażnik niżej)
    if (online && !state.online) state.onlineOd = Date.now();
    state.online = online;
    pokazBanerOffline(!online && Boolean(state.roomCode)); // pasek "Brak połączenia" tylko gdy jesteśmy w pokoju

    if (!online) return;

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
// W lobby i w grze co kilka sekund zapisujemy w bazie swój czas. Inni gracze po nim widzą, że jesteśmy - nawet gdy
// serwer nie zauważył jeszcze zerwanego połączenia (np. po wyłączeniu Wi-Fi). Host dodatkowo odświeża wpis pokoju
// w indeksie, po którym inni poznają, że pokój nie jest porzucony.
function wyslijSygnalZycia() {
    if (!state.online || !state.room || (state.ekran !== "gra" && state.ekran !== "lobby")) return;
    if (!state.room.gracze?.[state.myNick]) return; // nie ma nas na liście - nie tworzymy "ducha" w bazie
    wyslijPuls(state.roomCode, state.isHost).catch(() => {});
}
setInterval(wyslijSygnalZycia, USTAWIENIA.puls.coMs);

// Po powrocie do karty (odblokowanie telefonu, przełączenie z innej aplikacji) od razu dajemy znać, że jesteśmy
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wyslijSygnalZycia();
});

// --- STRAŻNIK ROZŁĄCZONYCH (co kilka sekund) --- //
// Host oznacza jako martwych graczy, którzy nie dają znaku życia za długo (tylko on zna role, więc tylko on może
// ocenić, czy to kończy grę). Pozostali pilnują, czy Host nie zniknął: wtedy pokój się zamyka (reguły bazy to weryfikują).
setInterval(() => {
    const room = state.room;
    if (!room || !state.online) return;

    // Tuż po powrocie internetu (albo po starcie strony) dajemy innym chwilę na nadesłanie sygnałów życia,
    // żeby nikogo nie uznać za nieobecnego tylko dlatego, że to MY dopiero wróciliśmy
    if (Date.now() - state.onlineOd < USTAWIENIA.puls.coMs * 1.5) return;

    if (state.isHost) {
        rozliczRozlaczonych(state.roomCode);
    } else {
        zamknijPokojJesliHostOdszedl(state.roomCode);
    }

    // Gdy ktoś przestał dawać znaki życia, w bazie nic się nie zmienia, więc sami sprawdzamy, czy trzeba odświeżyć
    // widok (pojawi się 📵). Przerysowanie następuje tylko, gdy odcisk widoku się zmienił
    przebuduj();
}, USTAWIENIA.sprawdzanieRozlaczonychMs);

// --- AUTOMATYCZNE SPRZĄTANIE PORZUCONYCH POKOI --- //
// Pokoje, w których nikt nie gra od kilku minut (np. wszyscy zamknęli karty), usuwa przeglądarka któregokolwiek gracza.
// Odbywa się to przy logowaniu do gry i co kilka minut w trakcie gry - serwer nie jest do tego potrzebny
function sprzatnijPorzucone() {
    if (!state.haslo || !state.online) return;
    usunPorzuconePokoje().catch(() => {});
}
setInterval(sprzatnijPorzucone, 10 * 60 * 1000);

// --- WIBRACJE I GŁOS NARRATORA --- //
// Przy zmianie fazy lub tury narracja.js mówi, co ogłosić i kiedy zawibrować, a dzwiek.js to wykonuje.
// Głos jest tylko na telefonie Hosta (jedno urządzenie mówi za wszystkich, bo głos z każdego telefonu zdradzałby role).
// Wibracja jest jedna i taka sama u wszystkich graczy, tylko przy zmianie fazy (nie zależy od roli ani od tury)
let ustawieniaDzwieku = wczytajUstawieniaDzwieku();
let poprzedniaNarracja = null; // poprzedni stan { faza, tura, koniec }, albo { lobby: true } w lobby, albo null przy pierwszym wejściu

function obsluzNarracje(room) {
    const teraz = { faza: room.aktualna_faza || null, tura: room.tura || null, koniec: room.stan_gry === "koniec" };

    // Pierwsze wejście w trakcie gry (np. odświeżenie strony): zapamiętujemy stan, ale niczego nie ogłaszamy
    if (poprzedniaNarracja === null) {
        poprzedniaNarracja = teraz;
        return;
    }

    // Start gry (zmiana z lobby) liczy się jako zmiana fazy
    const przedtem = poprzedniaNarracja.lobby ? { faza: null, tura: null, koniec: false } : poprzedniaNarracja;
    wykonaj(zdarzeniaZmiany(przedtem, teraz, { isHost: state.isHost }), ustawieniaDzwieku);
    poprzedniaNarracja = teraz;
}

// Lista głosów ładuje się w przeglądarce z opóźnieniem, więc odświeżamy ją też po zdarzeniu "voiceschanged"
function odswiezGlosy() {
    odswiezListeGlosow(listaGlosowPolskich(), ustawieniaDzwieku.glos);
}
if (typeof window !== "undefined" && window.speechSynthesis?.addEventListener) {
    window.speechSynthesis.addEventListener("voiceschanged", odswiezGlosy);
}
odswiezGlosy();
ustawFormularzDzwieku(ustawieniaDzwieku);
podepnijFormularzDzwieku({
    naZmiane: (ustawienia) => {
        ustawieniaDzwieku = ustawienia;
        zapiszUstawieniaDzwieku(ustawienia);
    },
    naTest: (ustawienia) => {
        odblokujDzwiek();
        const przyjeta = wibruj("faza");
        if (ustawienia.narrator) powiedz("Test głosu. Mafia, obudź się.", ustawienia);

        // Przeglądarka potrafi zgłaszać wibracje, których urządzenie nie wykonuje (np. komputer, Firefox, Messenger),
        // dlatego pokazujemy opis środowiska, a nie samo "dostępne"
        const opis = opisMozliwosci();
        const blokada = przyjeta ? "" : " Przeglądarka odrzuciła wibrację - dotknij ekranu i spróbuj ponownie.";
        pokazInfoDzwieku(`Wibracje: ${opis.wibracje}${blokada} Głos: ${opis.glos}`);
    },
});

// --- POWRÓT DO EKRANU LOGOWANIA (sprzątanie po wyjściu z pokoju) --- //
function wrocDoMenu(komunikat) {
    odepnijNasluchy(); // odpinamy nasłuchy pokoju
    state.zrodla = nowePamieci();
    state.room = null;
    state.pelny = null;
    state.roomCode = "";
    state.isHost = false;
    state.ekran = "login";
    state.obecnoscWGrze = false;
    state.ostatniKoniecFazy = null;
    state.ostatniPodpis = "";
    state.trwaZmianaFazy = false;
    poprzedniaNarracja = null;

    wyczyscSesje(); // po świadomym wyjściu nie wracamy automatycznie do tego pokoju
    pokazBanerOffline(false);
    zatrzymajZegar();
    resetLogowania(komunikat); // pokazuje login (ukrywa też ekran gry, jeśli gra była w toku)
}

// --- LOGOWANIE DO GRY: HASŁO DOSTĘPU --- //
// Sprawdza format hasła i to, czy baza je przyjmuje (hasła z listy ustawiasz Ty w konsoli Firebase).
// Zwraca true, gdy można grać
async function zalogujDoGry() {
    const wynikHasla = sprawdzFormatHasla(el("hasloInput").value);
    if (!wynikHasla.ok) {
        alert(wynikHasla.blad);
        return false;
    }
    try {
        await inicjalizacja;
    } catch (e) {
        ustawStatusLogowania("Logowanie nie powiodlo sie - wlacz logowanie anonimowe (Authentication) w konsoli Firebase.");
        return false;
    }

    const wynik = await sprawdzHaslo(wynikHasla.haslo);
    if (!wynik.ok) {
        ustawStatusLogowania(wynik.powod === "haslo" ? "Nieprawidlowe haslo!" : "Blad polaczenia z baza!");
        return false;
    }
    state.haslo = wynikHasla.haslo;
    sprzatnijPorzucone();
    return true;
}

//---STWORZ NOWY POKOJ---//
el("btnCreate").addEventListener("click", async () => { //znajdz przycisk i czekaj na uzycie, gdy uzyty to wykonaj{ }
    odblokujDzwiek(); // przeglądarki pozwalają na głos dopiero po dotknięciu ekranu - robimy to od razu w kliknięciu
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

    try {
        if (!(await zalogujDoGry())) return;

        state.myNick = wynikNick.nick;
        state.isHost = true;
        const roomCode = await utworzPokoj(wynikNick.nick); //oczekiwanie na odpowiedz z bazy danych gdy zapis sie uda to wykonaj
        state.roomCode = roomCode;
        showLobby(roomCode); // funkcja uruhamiajca lobby (jako host)
    } catch (error) {
        ustawStatusLogowania("Blad polaczenia z baza!");
    }
});

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
el("btnJoin").addEventListener("click", async () => {
    odblokujDzwiek();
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

    try {
        if (!(await zalogujDoGry())) return;

        const wynik = await dolaczDoPokoju(wynikNick.nick, wynikKod.kod);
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
            case "odmowa":
                ustawStatusLogowania("Nie mozna dolaczyc (gra wlasnie ruszyla albo ta karta jest juz w tym pokoju).");
                break;
            default:   // "brak"
                ustawStatusLogowania("Taki pokoj nie istnieje!");
        }
    } catch (error) {
        ustawStatusLogowania("Blad odczytu z bazy!");
    }
});

// --- POWRÓT DO POKOJU PO ODŚWIEŻENIU STRONY --- //
// Jeśli ta karta była w pokoju (patrz sesja.js), próbujemy wrócić na swoje miejsce.
// Działa tylko w tej samej karcie (numer gracza też jest per karta) - po całkowitym zamknięciu strony powrotu nie ma
async function przywrocSesje() {
    const sesja = wczytajSesje();
    if (!sesja) return;

    ustawStatusLogowania("Wracam do pokoju...");
    try {
        await inicjalizacja;
        const haslo = await sprawdzHaslo(sesja.haslo);
        if (!haslo.ok) {
            wyczyscSesje();
            ustawStatusLogowania("Oczekuje...");
            return;
        }
        state.haslo = sesja.haslo;

        const wynik = await wrocDoPokoju(sesja.roomCode, sesja.nick);
        if (wynik.status !== "powrot") { // pokój już nie istnieje albo nas z niego usunięto
            wyczyscSesje();
            ustawStatusLogowania("Oczekuje...");
            return;
        }
        state.myNick = wynik.nick;
        state.isHost = wynik.czyHost;
        state.roomCode = sesja.roomCode;
        showLobby(sesja.roomCode); // dalej pokój sam przełączy nas na ekran gry
    } catch (e) {
        ustawStatusLogowania("Blad odczytu z bazy!");
    }
}
przywrocSesje();

// --- LOGIKA PRZYCISKU "ROZPOCZNIJ GRE" (HOST) --- //
el("btnStartGame").addEventListener("click", () => {
    odblokujDzwiek();
    // Kod pokoju bierzemy ze stanu (nie z napisu na ekranie)
    rozpocznijGre(state.roomCode).then((blad) => {
        if (blad) alert(blad);
    }).catch(() => alert("Nie udalo sie rozpoczac gry - sprobuj ponownie."));
});

// --- PRZYCISK POMIJANIA FAZY PRZEZ HOSTA --- //
el("btnSkipPhase").addEventListener("click", () => {
    const aktualnaFaza = state.room?.aktualna_faza;
    if (!state.isHost || !FAZY_GRY[aktualnaFaza]) return;

    nastepnyKrok(state.roomCode);
});

// --- GŁOSOWANIE (przyciski rysuje ui.js przy graczu, a tu zapisujemy wynik kliknięć w bazie) --- //
// Zabezpieczenie: zatwierdzony głos jest ostateczny, więc po jego oddaniu nic już nie zmieniamy.
// Bez połączenia też nie głosujemy - zapis czekałby w kolejce i mógłby trafić do bazy dopiero w następnej fazie
const juzGlosowalem = () => Boolean(state.room?.glosy?.[state.myNick]);

// Gdzie zapisać wybór: w dzień - publicznie; w nocy mafia - w prywatnym kanale mafii, reszta - w swoim prywatnym ruchu
function trybGlosu() {
    const room = state.room;
    if (room?.aktualna_faza !== FAZA.NOC) return "dzien";
    const rola = pobierzRole(room.gracze?.[state.myNick]?.rola);
    return rola.akcjaNocna === "zabij" ? "mafia" : "ruch";
}

function mozemyZapisacGlos() {
    if (!state.online) {
        alert("Brak polaczenia z serwerem - poczekaj, az wroci, i sprobuj ponownie.");
        return false;
    }
    return !juzGlosowalem();
}

const bladZapisu = (e) => console.warn("Zapis odrzucony (np. zmiana fazy w tej samej chwili):", e?.message || e);

podepnijAkcjeGlosu({
    // "Głosuj"/"Wyeliminuj": zapisujemy wstępny wybór (inni uprawnieni widzą go jako niepotwierdzony)
    naWybor: (celNick) => {
        if (!mozemyZapisacGlos()) return;
        zapiszWybor(state.roomCode, state.myNick, celNick, trybGlosu()).catch(bladZapisu);
    },
    // "Zatwierdź": wstępny wybór staje się ostatecznym głosem (fajeczka)
    naZatwierdzenie: (celNick) => {
        if (!mozemyZapisacGlos()) return;
        oddajGlos(state.roomCode, state.myNick, celNick, trybGlosu()).catch(bladZapisu);
    },
    // "Anuluj": kasujemy wstępny wybór
    naAnulowanie: () => {
        if (!mozemyZapisacGlos()) return;
        zapiszWybor(state.roomCode, state.myNick, null, trybGlosu()).catch(bladZapisu);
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
