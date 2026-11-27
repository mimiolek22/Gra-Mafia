// ========================================================
// UI.JS – wszystko, co dotyka strony (DOM): ekrany, listy graczy, zegar, okno potwierdzenia.
// Ten plik NIE zna Firebase i nie podejmuje decyzji w grze – tylko rysuje to, co dostanie.
// ========================================================
import { FAZY_GRY } from "./phases.js";
import { STAN } from "./state.js";
import { pobierzRole, czyMozeGlosowac, czyMozeGlosowacNa, tekstPrzyciskuGlosu, czyWidziGlosy } from "./roles.js";

const el = (id) => document.getElementById(id); // skrót: znajdź element po id

// Pokazuje lub ukrywa element (klasa "hidden" z style.css)
const pokaz = (id, czyPokazac) => el(id).classList.toggle("hidden", !czyPokazac);

//---PRZEŁĄCZANIE EKRANÓW---//
// Jedna funkcja zamiast ręcznego style.display w wielu miejscach: pokazuje wybrany ekran, resztę ukrywa
const EKRANY = ["loginScreen", "lobbyScreen", "gameScreen"];
export function pokazEkran(idEkranu) {
    EKRANY.forEach((id) => pokaz(id, id === idEkranu));
}

//---EKRAN LOGOWANIA---//
export function ustawStatusLogowania(tekst) {
    el("status").innerText = tekst;
}

// Powrót do ekranu logowania z komunikatem (np. gdy Host zamknął pokój)
export function resetLogowania(komunikat) {
    pokazEkran("loginScreen");
    el("roomCodeInput").value = "";
    ustawStatusLogowania(komunikat);
}

//---EKRAN LOBBY---//
export function pokazLobby(roomCode, isHost) {
    // Resetujemy status na ekranie logowania w tle:
    ustawStatusLogowania("Oczekuje...");//reset przy ewentualnym wywaleniu graczy

    pokazEkran("lobbyScreen");//przestajemy pokazywac loggin i pokaz lobby
    el("displayRoomCode").innerText = roomCode; //znajdujemy na ekranie Lobby miejsce (span) przygotowane na wyświetlenie kodu i wstrzykujemy tam jako tekst zmienną roomCode

    if (isHost) { //napisy UE
        el("lobbyStatus").innerText = "Pomyślnie stworzono pokój! Udostępnij kod znajomym.";
    } else {
        el("lobbyStatus").innerText = "Pomyślnie dołączono! Oczekuj na rozpoczęcie gry przez Hosta.";
    }

    pokaz("btnStartGame", isHost); //jesli host pokaz przycisk startu
}

// Rysuje listę graczy w lobby (room - obiekt pokoju z bazy)
export function renderLobby(room) {
    const listElement = el("playersList"); //szuka <ul> i tam bedzie wpisywac
    listElement.innerHTML = ""; //czyscimy liste przed nowym rysowaniem

    const players = room.gracze || {};
    for (const playerName in players) { //petla przypisujaca gracza z pokoju do zmiennej 
        const li = document.createElement("li"); //o polecenie tworzy wirtualny tag <li> (czyli pojedynczy punkt na liście HTML), który "wisi" w pamięci operacyjnej i czeka na uzupełnienie.
        let text = playerName; //apis do zmiennej let by moc modyfikowac
        if (players[playerName].czy_jest_hostem) {
            text += " 👑 (Host)";
        }
        li.innerText = text;//Wstrzykujemy gotowy już tekst jako wnętrze naszego wirtualnego punktu z listy (li).
        listElement.appendChild(li); //naładowany tekstem punkt z listy (li) i fizycznie "doczepiamy" go (appendChild) na sam koniec naszej widocznej na stronie internetowej listy (listElement).
    }
}

//---EKRAN GRY---//
// Rysuje cały ekran rozgrywki: fazę, rolę, wynik głosowania, listę graczy z przyciskami.
// gracz = { myNick, isHost } – dane o tym, kto patrzy na ekran
export function renderGra(room, { myNick, isHost }) {
    const gracze = room.gracze || {};
    const fazaKlucz = room.aktualna_faza;
    const glosy = room.glosy || {};
    const koniec = room.stan_gry === "koniec"; // czy gra już się skończyła (ekran podsumowania)

    // Rola tego gracza (nieznana rola = Obywatel)
    const mojaRola = pobierzRole(gracze[myNick]?.rola);

    // Wyświetlamy dane o roli (kolor i rozmiar bierze z CSS)
    el("myRoleTitle").innerText = "Jesteś: " + mojaRola.nazwa.toUpperCase();
    el("myRoleDesc").innerText = mojaRola.opis;

    // Wyświetlamy komunikat z wynikiem poprzedniego głosowania (jeśli istnieje)
    el("lastResultInfo").innerText = room.ostatni_wynik || "";

    // --- RYSOWANIE LISTY GRACZY I PRZYCISKÓW GŁOSOWANIA --- //
    const gameList = el("gamePlayersList");
    gameList.innerHTML = "";

    const mojStanZywy = gracze[myNick]?.stan === STAN.ZYWY;
    const widzeGlosy = czyWidziGlosy(mojaRola, fazaKlucz);
    const mogeGlosowac = !koniec && czyMozeGlosowac(mojaRola, fazaKlucz, mojStanZywy);
    const juzGlosowalem = Boolean(glosy[myNick]); // głos jest ostateczny - po oddaniu nie można go zmienić

    // Poprawka: jeśli w tej fazie nie możemy (już) głosować, zamykamy okno potwierdzenia RAZ
    // (wcześniej było to wołane w pętli dla każdego gracza z osobna)
    if (!mogeGlosowac || juzGlosowalem) {
        zamknijOknoPotwierdzenia();
    }

    for (const nick in gracze) {
        const gr = gracze[nick];
        const czyCelZywy = gr.stan === STAN.ZYWY;

        const li = document.createElement("li");
        if (!czyCelZywy) {
            li.classList.add("martwy");
        }

        // Lewa strona wiersza: Nick + status + na kogo głosuje
        const infoSpan = document.createElement("span");
        const czyToJa = (nick === myNick) ? " (Ty)" : "";
        const statusTekst = czyCelZywy ? "" : " 💀";
        // Na końcu gry ujawniamy role wszystkich graczy
        const rolaTekst = koniec ? ` — ${pobierzRole(gr.rola).nazwa}` : "";
        infoSpan.innerText = `• ${nick}${czyToJa}${statusTekst}${rolaTekst}`;

        // Jeśli w tej fazie rola gracza widzi głosy i ten gracz oddał głos
        if (czyCelZywy && widzeGlosy && glosy[nick]) {
            const voteBadge = document.createElement("span");
            voteBadge.classList.add("vote-badge");
            voteBadge.innerText = `głosuje na: ${glosy[nick]}`;
            infoSpan.appendChild(voteBadge);
        }

        li.appendChild(infoSpan);

        // Prawa strona wiersza: Przycisk głosowania (decyduje rola z roles.js)
        if (mogeGlosowac && czyMozeGlosowacNa(mojaRola, fazaKlucz, myNick, nick, czyCelZywy)) {
            const czyWybrany = (glosy[myNick] === nick);

            if (czyWybrany) {
                // Oddany głos: nieaktywny znacznik przy wybranym graczu (nie da się go kliknąć ani zmienić)
                const btn = document.createElement("button");
                btn.classList.add("btn-vote", "wybrany");
                btn.innerText = "Wybrano ✓";
                btn.disabled = true;
                li.appendChild(btn);
            } else if (!juzGlosowalem) {
                // Jeszcze nie głosowaliśmy w tej fazie - pokazujemy przycisk głosowania
                const btn = document.createElement("button");
                btn.classList.add("btn-vote");
                btn.innerText = tekstPrzyciskuGlosu(mojaRola, fazaKlucz);

                btn.addEventListener("click", () => {
                    otworzOknoPotwierdzenia(nick);
                });

                li.appendChild(btn);
            }
            // (jeśli już zagłosowaliśmy na kogoś innego, przy tym graczu nie ma żadnego przycisku)
        }

        gameList.appendChild(li);
    }

    // Pokazujemy przycisk pomijania fazy tylko Hostowi (i tylko w trakcie gry)
    pokaz("hostGameControls", isHost && !koniec);

    // --- EKRAN KOŃCA GRY --- //
    el("phaseBox").classList.toggle("koniec", koniec);
    pokaz("phaseTimer", !koniec);        // zegar niepotrzebny po zakończeniu gry
    pokaz("btnBackToMenu", koniec);      // przycisk powrotu do menu tylko na końcu gry

    if (koniec) {
        const wygrala = room.zwyciezca === "mafia" ? "MAFIA" : "MIASTO";
        const czyWygralem = mojaRola.druzyna === room.zwyciezca;
        el("phaseTitle").innerText = `KONIEC GRY — Wygrywa ${wygrala}!`;
        el("phaseAnnouncement").innerText = czyWygralem ? "🏆 Twoja drużyna wygrała!" : "💀 Twoja drużyna przegrała.";
        return;
    }

    // Wypisujemy tytuł fazy i komunikat dla graczy
    const daneFazy = FAZY_GRY[fazaKlucz];
    if (daneFazy) {
        el("phaseTitle").innerText = daneFazy.tytul;
        el("phaseAnnouncement").innerText = daneFazy.komunikat;
    }
}

//---ZEGAR FAZY---//
let timerInterval = null; // przechowuje aktywny zegar odliczajacy czas

export function zatrzymajZegar() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

// Uruchamia odliczanie do koniecFazyTimestamp (MM:SS). Gdy czas dobiegnie końca, woła naKoniec() dokładnie raz.
// Decyzję "co zrobić po końcu czasu" podejmuje main.js – tutaj tylko rysujemy zegar.
export function uruchomZegar(koniecFazyTimestamp, naKoniec) {
    // Resetujemy poprzedni zegar, żeby nie nakładały się na siebie
    zatrzymajZegar();

    // Funkcja przeliczająca i rysująca pozostały czas (MM:SS)
    const aktualizujZegar = () => {
        const pozostaloMs = koniecFazyTimestamp - Date.now();
        const pozostaloSekund = Math.max(0, Math.ceil(pozostaloMs / 1000));

        const minuty = String(Math.floor(pozostaloSekund / 60)).padStart(2, "0");
        const sekundy = String(pozostaloSekund % 60).padStart(2, "0");
        el("phaseTimer").innerText = `${minuty}:${sekundy}`;

        // Gdy czas dobiegnie końca
        if (pozostaloSekund <= 0) {
            zatrzymajZegar();
            naKoniec();
        }
    };

    // Poprawka: najpierw startujemy interwał, a dopiero potem pierwsze wywołanie –
    // dzięki temu, gdy czas już minął, zegar zatrzymuje się raz a dobrze (wcześniej interwał
    // powstawał PO zatrzymaniu i odpalał koniec fazy co sekundę).
    timerInterval = setInterval(aktualizujZegar, 1000);
    aktualizujZegar(); // Wywołujemy od razu, żeby nie czekać 1 sekundy na start
}

//---OKNO POTWIERDZENIA GŁOSU---//
let oczekujacyCelGlosu = null; // Przechowuje nick gracza przed kliknięciem "Zatwierdź głos"

function otworzOknoPotwierdzenia(celNick) {
    oczekujacyCelGlosu = celNick;
    el("confirmTargetName").innerText = celNick;
    pokaz("confirmVoteModal", true);
}

export function zamknijOknoPotwierdzenia() {
    oczekujacyCelGlosu = null;
    pokaz("confirmVoteModal", false);
}

// Podpina przyciski okna. naZatwierdzenie(celNick) to funkcja z main.js, która zapisze głos w bazie.
export function podepnijOknoPotwierdzenia(naZatwierdzenie) {
    el("btnConfirmVote").addEventListener("click", () => {
        if (!oczekujacyCelGlosu) return;

        // Dopiero po kliknięciu "Zatwierdź głos" zapisujemy wybór w bazie (wtedy widzą go inni)
        naZatwierdzenie(oczekujacyCelGlosu);
        zamknijOknoPotwierdzenia();
    });

    el("btnCancelVote").addEventListener("click", () => {
        zamknijOknoPotwierdzenia();
    });
}
