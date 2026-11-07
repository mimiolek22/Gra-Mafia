import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
//initializeApp() - funkcja inicjalizujaca polaczenie z baza danych firebase
import { getDatabase, ref, set, get, child, remove, onDisconnect, onValue, update } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js";
//RejestrRole - pobierał tylko nasz nowy słownik z rolami a nie wszytkie role
import { RejestrRol } from './roles.js';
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
            // Pokój istnieje — sprawdzamy czy Host kliknął "Rozpocznij Gre"
            const roomData = snapshot.val();
            if (roomData.stan_gry === "w_trakcie") {
                const myRoleString = roomData.gracze[myNick]?.rola;

                if (myRoleString && myRoleString !== "nieprzypisana") {

                    // 1. Szukamy Klasy w słowniku (jeśli nie znajdzie, domyślnie bierze Obywatela)
                    const KlasaRoli = RejestrRol[myRoleString] || RejestrRol["obywatel"];

                    // 2. Tworzymy obiekt (niezależnie od tego, co to za rola!)
                    let mojaRolaObiekt = new KlasaRoli();

                    document.getElementById("lobbyStatus").innerText =
                        `GRA WYSTARTOWAŁA! Jesteś: ${mojaRolaObiekt.nazwa.toUpperCase()} - ${mojaRolaObiekt.opis}`;
                }
            }
            //STARE POBIERANIE ROLI Z BAZY A NIE Z PLIKU roles.js//
            /* // Pokój istnieje — sprawdzamy czy Host kliknął "Rozpocznij Gre"
            const roomData = snapshot.val();
            if (roomData.stan_gry === "w_trakcie") {//sprawdzamy, czy do bazy wleciała flaga oznaczająca start gry. Dopóki jest tam "lobby", ten fragment kodu nic nie robi.
                const myRole = roomData.gracze[myNick]?.rola;//Bierzemy z bazy paczkę gracze, odszukujemy w niej gracza(używając szufladki myNick) i wyciągamy to, co siedzi w zmiennej rola.(?) to bezpiecznik nie wywali bledu jak mnie nie ma
                if (myRole && myRole !== "nieprzypisana") {//czy zdazyla sie zmienic na wylosowana
                    document.getElementById("lobbyStatus").innerText = "GRA WYSTARTOWAŁA! Twoja rola to: " + myRole.toUpperCase();//nadpis komunikatu
                }
            }*/
        }
    });
}

//---STWORZ NOWY POKOJ---//
document.getElementById("btnCreate").addEventListener("click", () => { //znajdz przycisk i czekaj na uzycie, gdy uzyty to wykonaj{ }
    const nick = document.getElementById("nickInput").value.trim(); //znajduje nik i ucina spaceje trimem
    myNick = nick;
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
document.getElementById("btnStartGame").addEventListener("click", () => { //ucho słucha akcji 
    const roomCode = document.getElementById("displayRoomCode").innerText;//czytamy kod który wyswietla sie w linijce w pokoju 

    get(child(ref(db), `pokoje/${roomCode}/gracze`)).then((snapshot) => { //zapytanie (get), z prośbą o pobranie zawartości folderu gracze | laduja w zmiennej snapshot`.
        if (snapshot.exists()) {
            const playersObj = snapshot.val();//rozpakowanie danych 
            const playerNicks = Object.keys(playersObj); //wyciagamy niki i powstaje lista string 

            if (playerNicks.length < 3) {// Sprawdzamy czy jest minimum 3 graczy do gry w Mafię
                alert("Do rozpoczęcia gry potrzeba co najmniej 3 graczy!");
                return;
            }

            for (let i = playerNicks.length - 1; i > 0; i--) {             // Mieszanie graczy (Algorytm Fisher-Yates)
                const j = Math.floor(Math.random() * (i + 1));
                [playerNicks[i], playerNicks[j]] = [playerNicks[j], playerNicks[i]];
            }

            const updates = {};//pakujemy do jednego pudla i wyslemy potem 
            playerNicks.forEach((nick, index) => { //petla po nikcach i numeze w liscie 
                let assignedRole = "obywatel";
                if (index === 0) {
                    assignedRole = "mafia";
                } else if (index === 1 && playerNicks.length >= 4) {
                    assignedRole = "lekarz"; // Lekarz dostępny od 4 graczy
                }

                updates[`pokoje/${roomCode}/gracze/${nick}/rola`] = assignedRole; //wysyłamy paczke z danymi do DB
            });
            updates[`pokoje/${roomCode}/stan_gry`] = "w_trakcie"; //ten sam karton ze zmiana statusu "w_trakcie"
            update(ref(db), updates); //wysyłamu 
        }
    });
});