import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
//initializeApp() - funkcja inicjalizujaca polaczenie z baza danych firebase
import { getDatabase, ref, set, get, child, remove, onDisconnect, onValue, update } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js";
//RejestrRole - pobierał tylko nasz nowy słownik z rolami a nie wszytkie role
import { RejestrRol, pobierzTalieRol, PULE_ROL } from './role.js';
/*//getDatabase() - funkcja pozwalajaca na polaczenie z baza danych
//ref (reference) – tworzy ścieżkę/adres do konkretnego miejsca w bazie
//set – funkcja, która wysyła paczkę danych pod wskazany adres.
//get – funkcja, która prosi bazę o wydanie danych spod adresu.
//child – narzędzie do wchodzenia w podfoldery bazy.
//remove - narzedzie do usuwania danych z bazy
//onDisconnect - funkcja sprawdzajaca czy host wyszedl jak tak to usuwa pokoj
//onValue - funkcja sprawdzajaca zmiany w database
*/

const firebaseConfig = {
    apiKey: "AIzaSyBbZr5sOX4YNlekG8s0_aF9WqbnWAiFoCI",
    authDomain: "gra-mafia.firebaseapp.com",
    projectId: "gra-mafia",
    storageBucket: "gra-mafia.firebasestorage.app",
    messagingSenderId: "187547473832",
    appId: "1:187547473832:web:b3cd0b0d70e42d379c2f9d",
    measurementId: "G-WDMN0YYGWN",
    databaseURL: "https://gra-mafia-default-rtdb.europe-west1.firebasedatabase.app/",
};

const app = initializeApp(firebaseConfig);//app-zmienna uruchamiajaca polaczenie z silnikiem firebase
const db = getDatabase(app); //db - zmienna przechowujaca polaczenie z baza danych
let myNick = ""; //zmienna pozwalajaca odgrzebac roll po  naszym nicku
let isHost = false; // zapamietuje czy gracz jest Hostem
let timerInterval = null; // przechowuje aktywny zegar odliczajacy czas
let obecnaFazaKlucz = ""; // przechowuje nazwe aktualnej fazy gry
let aktualneDanePokoju = null; // Przechowuje aktualny stan pokoju z bazy (m.in. głosy)
let trwaZmianaFazy = false;    // Zabezpieczenie przed podwójnym przeliczeniem głosów
let oczekujacyCelGlosu = null; // Przechowuje nick gracza przed kliknięciem "Zatwierdź głos"

//---TU FRAGMENT GDZIE PRZECHODZIMY DO LOBBY CZYLI UKRYWAMY LOGOWANIE--//
function showLobby(roomCode, isHost) {
    // Resetujemy status na ekranie logowania w tle:
    document.getElementById("status").innerText = "Oczekuje...";//reset przy ewentualnym wywaleniu graczy

    document.getElementById("loginScreen").style.display = "none";//przestajemy pokazywac loggin i (display block) pokaz lobby
    document.getElementById("lobbyScreen").style.display = "block";
    document.getElementById("displayRoomCode").innerText = roomCode; //znajdujemy na ekranie Lobby miejsce (span) przygotowane na wyświetlenie kodu i wstrzykujemy tam jako tekst zmienną roomCode

    if (isHost) { //napisy UE
        document.getElementById("lobbyStatus").innerText = "Pomyślnie stworzono pokój! Udostępnij kod znajomym.";
    } else {
        document.getElementById("lobbyStatus").innerText = "Pomyślnie dołączono! Oczekuj na rozpoczęcie gry przez Hosta.";
    }
    
    if (isHost) { //jesli host pokaz przycisk startu
        document.getElementById("btnStartGame").style.display = "block";
    }

    const playersRef = ref(db, `pokoje/${roomCode}/gracze`); //nasłuchiwanie zmian na liście graczy w czasie rzeczywistym
    onValue(playersRef, (snapshot) => { //nasłuchuje zmian w pokoju i dodaje do listy 
        const listElement = document.getElementById("playersList"); //szuka <ul> i tam bedzie wpisywac
        listElement.innerHTML = ""; //czyscimy liste przed nowym rysowaniem

        if (snapshot.exists()) { //czy sa jacys gracze w DB
            const players = snapshot.val(); //.val() "rozpakowuje" surowe dane z serwera (snapshot) na czytelny dla JavaScriptu obiekt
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
    });

    //nasłuchujemy stanu pokoju (czy Host wyszedł ALBO czy gra wystartowała)
    const roomRef = ref(db, `pokoje/${roomCode}`);
    onValue(roomRef, (snapshot) => {
        if (!snapshot.exists()) { // Pokój usunięty (Host wyszedł)
            if (!isHost) {// Zwykły gracz wraca do menu:
                alert("Host opuscil gre! Pokoj zostal zamkniety.");
                document.getElementById("lobbyScreen").style.display = "none";
                document.getElementById("loginScreen").style.display = "block";
                document.getElementById("roomCodeInput").value = "";
                document.getElementById("status").innerText = "Pokój został zamknięty przez Hosta.";
            }
        } else {
            // Pokój istnieje — sprawdzamy czy Host kliknął "Rozpocznij Gre"
            const roomData = snapshot.val();
            aktualneDanePokoju = roomData;

            if (roomData.stan_gry === "w_trakcie") {
                const myRoleString = roomData.gracze[myNick]?.rola;

                if (myRoleString && myRoleString !== "nieprzypisana") {
                    const KlasaRoli = RejestrRol[myRoleString] || RejestrRol["obywatel"];
                    let mojaRolaObiekt = new KlasaRoli();

                    // Przełączamy widok z Lobby na Ekran Gry
                    document.getElementById("lobbyScreen").style.display = "none";
                    document.getElementById("gameScreen").style.display = "block";

                    // Wyświetlamy dane o roli (kolor i rozmiar bierze z CSS)
                    document.getElementById("myRoleTitle").innerText = "Jesteś: " + mojaRolaObiekt.nazwa.toUpperCase();
                    document.getElementById("myRoleDesc").innerText = mojaRolaObiekt.opis;

                    // Wyświetlamy komunikat z wynikiem poprzedniego głosowania (jeśli istnieje)
                    document.getElementById("lastResultInfo").innerText = roomData.ostatni_wynik || "";

                    // --- RYSOWANIE LISTY GRACZY I PRZYCISKÓW GŁOSOWANIA --- //
                    const gameList = document.getElementById("gamePlayersList");
                    gameList.innerHTML = "";

                    const fazaKlucz = roomData.aktualna_faza;
                    const glosy = roomData.glosy || {};
                    const mojStanZywy = roomData.gracze[myNick]?.stan === "zywy";
                    const widzeGlosy = mojaRolaObiekt.czyWidziGlosy(fazaKlucz);

                    if (roomData.gracze) {
                        for (const nick in roomData.gracze) {
                            if (!mojaRolaObiekt.czyMozeGlosowac(fazaKlucz, mojStanZywy)) {
                                zamknijOknoPotwierdzenia();
                            }
                            const gracz = roomData.gracze[nick];
                            const czyCelZywy = gracz.stan === "zywy";

                            const li = document.createElement("li");
                            if (!czyCelZywy) {
                                li.classList.add("martwy");
                            }

                            // Lewa strona wiersza: Nick + status + na kogo głosuje
                            const infoSpan = document.createElement("span");
                            const czyToJa = (nick === myNick) ? " (Ty)" : "";
                            const statusTekst = czyCelZywy ? "" : " 💀";
                            infoSpan.innerText = `• ${nick}${czyToJa}${statusTekst}`;

                            // Jeśli w tej fazie rola gracza widzi głosy i ten gracz oddał głos
                            if (czyCelZywy && widzeGlosy && glosy[nick]) {
                                const voteBadge = document.createElement("span");
                                voteBadge.classList.add("vote-badge");
                                voteBadge.innerText = `głosuje na: ${glosy[nick]}`;
                                infoSpan.appendChild(voteBadge);
                            }

                            li.appendChild(infoSpan);

                            // Prawa strona wiersza: Przycisk głosowania (decyduje obiekt Rola)
                            if (mojaRolaObiekt.czyMozeGlosowac(fazaKlucz, mojStanZywy) &&
                                mojaRolaObiekt.czyMozeGlosowacNa(fazaKlucz, myNick, nick, czyCelZywy)) {

                                const btn = document.createElement("button");
                                btn.classList.add("btn-vote");

                                const czyWybrany = (glosy[myNick] === nick);
                                if (czyWybrany) {
                                    btn.classList.add("wybrany");
                                    btn.innerText = "Wybrano ✓";
                                } else {
                                    btn.innerText = mojaRolaObiekt.tekstPrzyciskuGlosu(fazaKlucz);
                                }

                                btn.addEventListener("click", () => {
                                    otworzOknoPotwierdzenia(nick);
                                });

                                li.appendChild(btn);
                            }

                            gameList.appendChild(li);
                        }
                    }

                    // Pokazujemy przycisk pomijania fazy tylko Hostowi
                    if (isHost) {
                        document.getElementById("hostGameControls").style.display = "block";
                    }

                    // --- OBSŁUGA AKTUALNEJ FAZY I ZEGARA --- //
                    const koniecFazyTimestamp = roomData.koniec_fazy;

                    if (fazaKlucz && FAZY_GRY[fazaKlucz]) {
                        obecnaFazaKlucz = fazaKlucz;
                        trwaZmianaFazy = false;
                        const daneFazy = FAZY_GRY[fazaKlucz];

                        // Wypisujemy tytuł fazy i komunikat dla graczy
                        document.getElementById("phaseTitle").innerText = daneFazy.tytul;
                        document.getElementById("phaseAnnouncement").innerText = daneFazy.komunikat;

                        // Resetujemy poprzedni zegar, żeby nie nakładały się na siebie
                        if (timerInterval) clearInterval(timerInterval);

                        // Funkcja przeliczająca i rysująca pozostały czas (MM:SS)
                        const aktualizujZegar = () => {
                            const pozostaloMs = koniecFazyTimestamp - Date.now();
                            const pozostaloSekund = Math.max(0, Math.ceil(pozostaloMs / 1000));

                            const minuty = String(Math.floor(pozostaloSekund / 60)).padStart(2, "0");
                            const sekundy = String(pozostaloSekund % 60).padStart(2, "0");
                            document.getElementById("phaseTimer").innerText = `${minuty}:${sekundy}`;

                            // Gdy czas dobiegnie końca
                            if (pozostaloSekund <= 0) {
                                clearInterval(timerInterval);
                                // Tylko Host wysyła do bazy sygnał przejścia do kolejnej fazy
                                if (isHost && !trwaZmianaFazy) {
                                    trwaZmianaFazy = true;
                                    zmienFaze(roomCode, daneFazy.nastepna);
                                }
                            }
                        };

                        aktualizujZegar(); // Wywołujemy od razu, żeby nie czekać 1 sekundy na start
                        timerInterval = setInterval(aktualizujZegar, 1000);
                    }
                }
            }
        }
    });
}

//---STWORZ NOWY POKOJ---//
document.getElementById("btnCreate").addEventListener("click", () => { //znajdz przycisk i czekaj na uzycie, gdy uzyty to wykonaj{ }
    const nick = document.getElementById("nickInput").value.trim(); //znajduje nik i ucina spaceje trimem
    myNick = nick;
    isHost = true;
    if (nick === "") {//by był nick
        alert("Musisz podac swoj nick!");
        return;
    }

    const randomCode = Math.floor(1000 + Math.random() * 9000).toString();//generujemy losowy kod pokoju ____//Math.random daje ulamek //to.String robi z tego tekst

    const playerRef = ref(db, 'pokoje/' + randomCode + '/gracze/' + nick);//wskazujemy miejsce w bazie danych pokoje->kod_pokoju->gracze->twoj_nick
    const roomRef = ref(db, 'pokoje/' + randomCode);//miejsce wskazuje dla pokoju w DB
    set(playerRef, {// Zapisujemy gracza w bazie jako Hosta
        czy_jest_hostem: true,
        rola: "nieprzypisana",
        stan: "zywy"
    }).then(() => { //then oczekiwanie na odpowiedz z bazy danych gdy zapis sie uda to wykonaj
        
        onDisconnect(roomRef).remove();//usuwa pokoj gdy host wyjdzie
        showLobby(randomCode, true); // true = gracz jest hostem funkcja uruhamiajca lobby
        update(roomRef, { stan_gry: "lobby" });//

    }).catch((error) => {
        document.getElementById("status").innerText = "Blad polaczenia z baza!";
    });
});

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
document.getElementById("btnJoin").addEventListener("click", () => {
    const nick = document.getElementById("nickInput").value.trim();
    const roomCode = document.getElementById("roomCodeInput").value.trim();
    myNick = nick;
    isHost = false;
    if (nick === "" || roomCode === "") {
        alert("Musisz podac swoj nick i kod pokoju!");
        return;
    }

    const dbRef = ref(db);//pobieramy baze by w niej szukac

    get(child(dbRef, `pokoje/${roomCode}`)).then((snapshot) => {//sprawdzamy, czy w folderze pokoje istnieje wpisany kod
        if (snapshot.exists()) {//jesli istnieje to zapisujemy go tam
            const playerRef = ref(db, `pokoje/${roomCode}/gracze/${nick}`);//sciezka zapisu

            set(playerRef, {
                czy_jest_hostem: false,
                rola: "nieprzypisana",
                stan: "zywy"
            }).then(() => {
                //1. Usuwa tylko jego z pokoju
                onDisconnect(playerRef).remove();
                showLobby(roomCode, false); // false = zwykły gracz uruchamia widok lobby
            });
        } else {//jesli nie istnieje
            document.getElementById("status").innerText = "Taki pokoj nie istnieje!";
        }
    }).catch((error) => {
        document.getElementById("status").innerText = "Blad odczytu z bazy!";
    });
});

// --- LOGIKA PRZYCISKU "ROZPOCZNIJ GRE" (HOST) --- //
document.getElementById("btnStartGame").addEventListener("click", () => {
    // Pobieramy kod pokoju z napisu na ekranie Hosta
    const roomCode = document.getElementById("displayRoomCode").innerText;

    // Pobieramy jednorazowo z bazy listę graczy z tego pokoju
    get(child(ref(db), `pokoje/${roomCode}/gracze`)).then((snapshot) => {
        // Sprawdzamy czy folder z graczami istnieje w bazie
        if (snapshot.exists()) {
            const playersObj = snapshot.val();
            const playerNicks = Object.keys(playersObj);

            // Pobieramy pulę ról przypisaną do obecnej liczby graczy
            const taliaRol = pobierzTalieRol(playerNicks.length);

            // Jeśli dla tej liczby graczy nie ma zdefiniowanej puli w roles.js -> blokujemy start
            if (!taliaRol) {
                const dostepneLiczby = Object.keys(PULE_ROL).join(", ");
                alert(`Brak puli rol dla ${playerNicks.length} graczy! Obslugiwana liczba graczy: ${dostepneLiczby}.`);
                return;
            }

            // Mieszanie ról (Algorytm Fisher-Yates)
            for (let i = taliaRol.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [taliaRol[i], taliaRol[j]] = [taliaRol[j], taliaRol[i]];
            }

            // Przygotowujemy paczkę zmian (updates) do wysłania do bazy
            const updates = {};

            // Przydzielanie wymieszanych ról graczom po kolei
            playerNicks.forEach((nick, index) => {
                updates[`pokoje/${roomCode}/gracze/${nick}/rola`] = taliaRol[index];
            });

            // Zmieniamy status pokoju na "w_trakcie" i odpalamy pierwszą fazę (Noc - Mafia)
            const pierwszaFaza = FAZY_GRY["noc_mafia"];
            updates[`pokoje/${roomCode}/stan_gry`] = "w_trakcie";
            updates[`pokoje/${roomCode}/aktualna_faza`] = "noc_mafia";
            updates[`pokoje/${roomCode}/koniec_fazy`] = Date.now() + (pierwszaFaza.czasSekundy * 1000);

            // Resetujemy głosy i ostatni wynik, aby nie było pozostałości z poprzednich gier
            updates[`pokoje/${roomCode}/glosy`] = null;
            updates[`pokoje/${roomCode}/ostatni_wynik`] = "";

            // Zapisujemy zmiany w bazie danych za jednym zamachem
            update(ref(db), updates);
        }
    });
});

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ W BAZIE (tylko Host) --- //
// --- ZAPIS GŁOSU GRACZA W BAZIE --- //
function oddajGlos(roomCode, celNick) {
    set(ref(db, `pokoje/${roomCode}/glosy/${myNick}`), celNick);
}

// --- OBSŁUGA OKNA POTWIERDZENIA GŁOSU --- //
function otworzOknoPotwierdzenia(celNick) {
    oczekujacyCelGlosu = celNick;
    document.getElementById("confirmTargetName").innerText = celNick;
    document.getElementById("confirmVoteModal").style.display = "flex";
}
function zamknijOknoPotwierdzenia() {
    oczekujacyCelGlosu = null;
    document.getElementById("confirmVoteModal").style.display = "none";
}

document.getElementById("btnConfirmVote").addEventListener("click", () => {
    if (!oczekujacyCelGlosu) return;
    const roomCode = document.getElementById("displayRoomCode").innerText;

    // Dopiero po kliknięciu "Zatwierdź głos" zapisujemy wybór w bazie (wtedy widzą go inni)
    oddajGlos(roomCode, oczekujacyCelGlosu);
    zamknijOknoPotwierdzenia();
});

document.getElementById("btnCancelVote").addEventListener("click", () => {
    zamknijOknoPotwierdzenia();
});

// --- ALGORYTM ZLICZAJĄCY GŁOSY (Zwraca nick ofiary lub null przy remisie) --- //
function wylonOfiare(glosyObj, graczeObj) {
    if (!glosyObj) return null;

    const licznik = {};
    for (const glosujacy in glosyObj) {
        // Uwzględniamy tylko głosy oddane przez żywych graczy
        if (graczeObj?.[glosujacy]?.stan === "zywy") {
            const cel = glosyObj[glosujacy];
            licznik[cel] = (licznik[cel] || 0) + 1;
        }
    }

    let maxGlosow = 0;
    let kandydat = null;
    let remis = false;

    for (const [nick, ile] of Object.entries(licznik)) {
        if (ile > maxGlosow) {
            maxGlosow = ile;
            kandydat = nick;
            remis = false;
        } else if (ile === maxGlosow) {
            remis = true;
        }
    }

    return remis ? null : kandydat;
}

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ I ROZLICZAJĄCA GŁOSOWANIE (Tylko Host) --- //
function zmienFaze(roomCode, kluczNowejFazy) {
    const daneNowejFazy = FAZY_GRY[kluczNowejFazy];
    if (!daneNowejFazy) return;

    const updates = {};
    const konczacaSieFaza = FAZY_GRY[obecnaFazaKlucz];

    // Jeśli kończy się faza głosowania (noc_mafia lub dzien_glosowanie), podliczamy wyniki
    if (konczacaSieFaza && konczacaSieFaza.czyGlosowanie && aktualneDanePokoju) {
        const ofiara = wylonOfiare(aktualneDanePokoju.glosy, aktualneDanePokoju.gracze);

        if (ofiara) {
            updates[`pokoje/${roomCode}/gracze/${ofiara}/stan`] = "martwy";
            updates[`pokoje/${roomCode}/ostatni_wynik`] = `Wyeliminowano: ${ofiara}!`;
        } else {
            updates[`pokoje/${roomCode}/ostatni_wynik`] = "Nikt nie odpadl (remis lub brak glosow).";
        }
    }

    // Czyścimy głosy z zakończonej rundy i uruchamiamy kolejną fazę
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/aktualna_faza`] = kluczNowejFazy;
    updates[`pokoje/${roomCode}/koniec_fazy`] = Date.now() + (daneNowejFazy.czasSekundy * 1000);

    update(ref(db), updates);
}

// --- PRZYCISK POMIJANIA FAZY PRZEZ HOSTA --- //
document.getElementById("btnSkipPhase").addEventListener("click", () => {
    if (!isHost || !obecnaFazaKlucz) return;

    const roomCode = document.getElementById("displayRoomCode").innerText;
    const nastepnaFaza = FAZY_GRY[obecnaFazaKlucz].nastepna;

    zmienFaze(roomCode, nastepnaFaza);
});

// --- KONFIGURACJA FAZ GRY  --- //
const FAZY_GRY = {
    "noc_mafia": {
        tytul: "NOC — Głosowanie Mafii",
        komunikat: "Miasto śpi. Mafia budzi się i wybiera cel do eliminacji...",
        czasSekundy: 60,
        nastepna: "noc_specjalne",
        czyGlosowanie: true
    },
    "noc_specjalne": {
        tytul: "NOC — Ruch Ról Specjalnych",
        komunikat: "Mafia zasypia. Budzą się role specjalne...",
        czasSekundy: 60,
        nastepna: "dzien_dyskusja",
        czyGlosowanie: false
    },
    "dzien_dyskusja": {
        tytul: "DZIEŃ — Dyskusja Miasta",
        komunikat: "Miasto się budzi! Macie 5 minut na dyskusję.",
        czasSekundy: 300,
        nastepna: "dzien_glosowanie",
        czyGlosowanie: false
    },
    "dzien_glosowanie": {
        tytul: "DZIEŃ — Głosowanie Obywateli",
        komunikat: "Czas na sąd! Wybierzcie osobę, która opuści miasto.",
        czasSekundy: 60,
        nastepna: "noc_mafia",
        czyGlosowanie: true
    }
};