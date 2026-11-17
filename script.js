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
            if (roomData.stan_gry === "w_trakcie") {
                const myRoleString = roomData.gracze[myNick]?.rola;

                if (myRoleString && myRoleString !== "nieprzypisana") {
                    const KlasaRoli = RejestrRol[myRoleString] || RejestrRol["obywatel"];
                    let mojaRolaObiekt = new KlasaRoli();

                    // Przełączamy widok z Lobby na Ekran Gry
                    document.getElementById("lobbyScreen").style.display = "none";
                    document.getElementById("gameScreen").style.display = "block";

                    // Wyświetlamy dane o roli
                    document.getElementById("myRoleTitle").innerText = "Jesteś: " + mojaRolaObiekt.nazwa.toUpperCase();
                    document.getElementById("myRoleDesc").innerText = mojaRolaObiekt.opis;

                    // Pokazujemy przycisk pomijania fazy tylko Hostowi
                    if (isHost) {
                        document.getElementById("hostGameControls").style.display = "block";
                    }

                    // --- OBSŁUGA AKTUALNEJ FAZY I ZEGARA --- //
                    const fazaKlucz = roomData.aktualna_faza;
                    const koniecFazyTimestamp = roomData.koniec_fazy;

                    if (fazaKlucz && FAZY_GRY[fazaKlucz]) {
                        obecnaFazaKlucz = fazaKlucz;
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
                                if (isHost) {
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
                alert(`Brak puli ról dla ${playerNicks.length} graczy! Obsługiwana liczba graczy: ${dostepneLiczby}.`);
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

            // Zapisujemy zmiany w bazie danych za jednym zamachem
            update(ref(db), updates);
        }
    });
});

// --- FUNKCJA PRZEŁĄCZAJĄCA FAZĘ W BAZIE (tylko Host) --- //
function zmienFaze(roomCode, kluczNowejFazy) {
    const daneFazy = FAZY_GRY[kluczNowejFazy];
    if (!daneFazy) return;

    update(ref(db, `pokoje/${roomCode}`), {
        aktualna_faza: kluczNowejFazy,
        koniec_fazy: Date.now() + (daneFazy.czasSekundy * 1000)
    });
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
        komunikat: "Miasto śpi. Mafia budzi się i naradza, kogo wyeliminować...",
        czasSekundy: 100, 
        nastepna: "noc_specjalne"
    },
    "noc_specjalne": {
        tytul: "NOC — Ruch Ról Specjalnych",
        komunikat: "Mafia zasypia. Budzą się role specjalne i wykonują swoje akcje...",
        czasSekundy: 100, 
        nastepna: "dzien_dyskusja"
    },
    "dzien_dyskusja": {
        tytul: "DZIEŃ — Dyskusja Miasta",
        komunikat: "Miasto się budzi! Macie 5 minut na dyskusję i znalezienie mafii.",
        czasSekundy: 600, 
        nastepna: "dzien_glosowanie"
    },
    "dzien_glosowanie": {
        tytul: "DZIEŃ — Głosowanie Obywateli",
        komunikat: "Czas na sąd! Obywatele głosują, kto opuści miasto.",
        czasSekundy: 100, 
        nastepna: "noc_mafia" // Po głosowaniu cykl wraca do Nocy
    }
};