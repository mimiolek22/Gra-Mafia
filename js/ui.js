// ========================================================
// UI.JS – wszystko, co dotyka strony (DOM): ekrany, listy graczy, zegar, okno potwierdzenia.
// Ten plik NIE zna Firebase i nie podejmuje decyzji w grze – tylko rysuje to, co dostanie.
// ========================================================
import { FAZY_GRY } from "./phases.js";
import { STAN } from "./state.js";
import { USTAWIENIA } from "./config.js";
import { czyRozlaczony } from "./polaczenia.js";
import { pobierzRole, czyMozeGlosowac, czyMozeGlosowacNa, tekstPrzyciskuGlosu, czyWidziGlosy, czyWidziGlosGracza } from "./roles.js";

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
// gracz = { myNick, isHost, czasSerwera } – dane o tym, kto patrzy na ekran (i skąd brać czas serwera)
export function renderGra(room, { myNick, isHost, czasSerwera = () => Date.now() }) {
    const gracze = room.gracze || {};
    const fazaKlucz = room.aktualna_faza;
    const glosy = room.glosy || {};     // głosy ZATWIERDZONE (ostateczne)
    const wstepne = room.wstepne || {}; // wybory kliknięte, ale jeszcze niezatwierdzone
    const koniec = room.stan_gry === "koniec"; // czy gra już się skończyła (ekran podsumowania)

    // Rola tego gracza (nieznana rola = Obywatel)
    const mojaRola = pobierzRole(gracze[myNick]?.rola);

    // Wyświetlamy dane o roli (kolor i rozmiar bierze z CSS)
    el("myRoleTitle").innerText = "Jesteś: " + mojaRola.nazwa.toUpperCase();
    el("myRoleDesc").innerText = mojaRola.opis;

    // Wyświetlamy komunikat z wynikiem poprzedniego głosowania (jeśli istnieje)
    el("lastResultInfo").innerText = room.ostatni_wynik || "";
    pokaz("lastResultInfo", Boolean(room.ostatni_wynik)); // pusty komunikat = brak pustej ramki

    // Prywatny wynik śledztwa: w bazie jest zapisany pod nickiem detektywa, więc inni gracze go nie dostają.
    // Pokazujemy go tylko przez krótki czas (config.js). Potem blok znika i ekran detektywa wygląda
    // tak samo jak ekrany innych graczy, więc nikt nie domyśli się jego roli po tym, co ma na ekranie.
    clearTimeout(timerSledztwa);
    const sledztwo = room.sledztwa?.[myNick];
    const pozostaloMs = (sledztwo && sledztwo.czas)
        ? USTAWIENIA.czasWynikuSledztwaMs - (czasSerwera() - sledztwo.czas)
        : 0;

    const listaSledztw = el("investigationList");
    listaSledztw.innerHTML = "";
    if (pozostaloMs > 0 && sledztwo.tekst) {
        const li = document.createElement("li");
        li.innerText = sledztwo.tekst;
        listaSledztw.appendChild(li);
        pokaz("investigationBox", true);
        // Chowamy blok dokładnie wtedy, gdy minie czas - bez czekania na kolejną zmianę w bazie
        timerSledztwa = setTimeout(() => pokaz("investigationBox", false), pozostaloMs);
    } else {
        pokaz("investigationBox", false);
    }

    // --- RYSOWANIE LISTY GRACZY I PRZYCISKÓW GŁOSOWANIA --- //
    const gameList = el("gamePlayersList");
    gameList.innerHTML = "";

    const mojStanZywy = gracze[myNick]?.stan === STAN.ZYWY;
    const widzeGlosy = czyWidziGlosy(mojaRola, fazaKlucz);

    // Grupujemy głosy według CELU: { nickCelu: [nicki głosujących] }.
    // Dzięki temu informacja o głosach pojawia się tylko przy graczu, na którego głosowano (nie przy głosującym).
    // Liczą się tylko żywi głosujący; zatwierdzone i wstępne głosy trzymamy osobno.
    const zatwierdzoneNa = {};
    const wstepneNa = {};
    if (widzeGlosy) {
        for (const glosujacy in gracze) {
            if (gracze[glosujacy].stan !== STAN.ZYWY) continue;

            // W nocy widzimy tylko wybory graczy z tą samą akcją (mafia widzi mafię, ale nie wybór lekarza)
            if (!czyWidziGlosGracza(mojaRola, pobierzRole(gracze[glosujacy].rola), fazaKlucz)) continue;

            if (glosy[glosujacy]) {
                (zatwierdzoneNa[glosy[glosujacy]] ||= []).push(glosujacy);
            } else if (wstepne[glosujacy]) {
                (wstepneNa[wstepne[glosujacy]] ||= []).push(glosujacy);
            }
        }
    }
    const mogeGlosowac = !koniec && czyMozeGlosowac(mojaRola, fazaKlucz, mojStanZywy);
    const juzGlosowalem = Boolean(glosy[myNick]); // głos jest ostateczny - po oddaniu nie można go zmienić

    // Mój niezatwierdzony wybór bierzemy z bazy (a nie z pamięci przeglądarki) - dzięki temu widzą go też inni,
    // a przy zmianie fazy host sam go czyści
    const mojWstepnyCel = (mogeGlosowac && !juzGlosowalem) ? wstepne[myNick] : null;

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
        // 💀 = martwy (zostaje na liście, żeby wszyscy widzieli, kogo już nie ma), 📵 = żywy, ale rozłączony (może wrócić)
        const statusTekst = czyCelZywy ? (czyRozlaczony(gr, czasSerwera()) ? " 📵 (rozłączony)" : "") : " 💀";
        // Na końcu gry ujawniamy role wszystkich graczy
        const rolaTekst = koniec ? ` — ${pobierzRole(gr.rola).nazwa}` : "";
        infoSpan.innerText = `• ${nick}${czyToJa}${statusTekst}${rolaTekst}`;

        // Jeśli w tej fazie rola gracza widzi głosy: pod nickiem gracza wypisujemy, kto na NIEGO zagłosował.
        // Zatwierdzone głosy mają fajeczkę (zielona plakietka), wstępne (niezatwierdzone) są szare
        if (czyCelZywy && zatwierdzoneNa[nick]) {
            dodajPlakietke(infoSpan, "potwierdzony", `✓ Zagłosowali (${zatwierdzoneNa[nick].length}): ${zatwierdzoneNa[nick].join(", ")}`);
        }
        if (czyCelZywy && wstepneNa[nick]) {
            dodajPlakietke(infoSpan, "wstepny", `Niepotwierdzone: ${wstepneNa[nick].join(", ")}`);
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
            } else if (!juzGlosowalem && mojWstepnyCel === nick) {
                // Klikniętego gracza pytamy o potwierdzenie PRZY NIM, w jego wierszu (bez okna na cały ekran)
                li.classList.add("wybierany");
                li.appendChild(stworzPotwierdzenie(nick));
            } else if (!juzGlosowalem) {
                // Jeszcze nie głosowaliśmy w tej fazie - pokazujemy przycisk głosowania
                const btn = document.createElement("button");
                btn.classList.add("btn-vote");
                btn.innerText = tekstPrzyciskuGlosu(mojaRola, fazaKlucz);

                btn.addEventListener("click", () => {
                    akcjeGlosu.naWybor(nick); // zapisuje wstępny wybór w bazie (widoczny dla uprawnionych)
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
    pokaz("btnBackToMenu", koniec);      // przycisk wyjścia do menu tylko na końcu gry (każdy gracz)
    pokaz("btnBackToLobby", koniec && isHost); // powrót do lobby dla wszystkich uruchamia Host
    pokaz("endHint", koniec && !isHost);       // pozostali czekają na Hosta (albo wychodzą do menu)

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

// Dokleja pod nickiem plakietkę z tekstem (klasa: "potwierdzony" lub "wstepny")
function dodajPlakietke(rodzic, klasa, tekst) {
    const badge = document.createElement("span");
    badge.classList.add("vote-badge", klasa);
    badge.innerText = tekst;
    rodzic.appendChild(badge);
}

// Baner "Brak połączenia" (pokazywany, gdy telefon traci internet w trakcie gry)
export function pokazBanerOffline(czyPokazac) {
    pokaz("offlineBanner", czyPokazac);
}

//---ZEGAR FAZY---//
let timerInterval = null; // przechowuje aktywny zegar odliczajacy czas
let timerSledztwa = null; // czasomierz, który po kilku sekundach chowa wynik śledztwa detektywa

export function zatrzymajZegar() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

// Uruchamia odliczanie do koniecFazyTimestamp (MM:SS). Gdy czas dobiegnie końca, woła naKoniec() dokładnie raz.
// Decyzję "co zrobić po końcu czasu" podejmuje main.js – tutaj tylko rysujemy zegar.
// teraz() to funkcja zwracająca czas serwera (dzięki temu zegary na wszystkich telefonach pokazują to samo)
export function uruchomZegar(koniecFazyTimestamp, naKoniec, teraz = () => Date.now()) {
    // Resetujemy poprzedni zegar, żeby nie nakładały się na siebie
    zatrzymajZegar();

    // Funkcja przeliczająca i rysująca pozostały czas (MM:SS)
    const aktualizujZegar = () => {
        const pozostaloMs = koniecFazyTimestamp - teraz();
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

//---POTWIERDZANIE GŁOSU (w wierszu gracza)---//
// Działa tak samo dla wszystkich ról - także dla Mafii w nocy (przycisk "Wyeliminuj" -> "Na pewno?" -> Zatwierdź/Anuluj).
// Kliknięcie przycisku zapisuje WSTĘPNY wybór w bazie (widać go jako "niepotwierdzony"),
// a "Zatwierdź" zamienia go w ostateczny głos (fajeczka).
// ui.js nie zna bazy - akcje podaje main.js przez podepnijAkcjeGlosu()
let akcjeGlosu = {
    naWybor: () => {},          // kliknięto "Głosuj"/"Wyeliminuj" przy graczu
    naZatwierdzenie: () => {},  // kliknięto "Zatwierdź"
    naAnulowanie: () => {},     // kliknięto "Anuluj"
};

export function podepnijAkcjeGlosu(akcje) {
    akcjeGlosu = akcje;
}

// Buduje fragment wiersza: "Na pewno?" + przyciski Zatwierdź / Anuluj
function stworzPotwierdzenie(celNick) {
    const box = document.createElement("span");
    box.classList.add("vote-confirm");

    const pytanie = document.createElement("span");
    pytanie.classList.add("vote-confirm-text");
    pytanie.innerText = "Na pewno?";

    const btnTak = document.createElement("button");
    btnTak.classList.add("btn-confirm");
    btnTak.innerText = "Zatwierdź";
    btnTak.addEventListener("click", () => {
        akcjeGlosu.naZatwierdzenie(celNick);
    });

    const btnNie = document.createElement("button");
    btnNie.classList.add("btn-cancel");
    btnNie.innerText = "Anuluj";
    btnNie.addEventListener("click", () => {
        akcjeGlosu.naAnulowanie();
    });

    box.appendChild(pytanie);
    box.appendChild(btnTak);
    box.appendChild(btnNie);
    return box;
}
