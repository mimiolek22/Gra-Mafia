// ========================================================
// FIREBASE.JS – JEDYNE miejsce, które zna bazę danych (ścieżki, set/get/update).
// Reszta gry woła tylko funkcje stąd i nie wie nic o strukturze bazy.
// ========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
//initializeApp() - funkcja inicjalizujaca polaczenie z baza danych firebase
import { getDatabase, ref, set, get, child, onDisconnect, onValue, update } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js";
import { STAN } from "./state.js";
/*//getDatabase() - funkcja pozwalajaca na polaczenie z baza danych
//ref (reference) – tworzy ścieżkę/adres do konkretnego miejsca w bazie
//set – funkcja, która wysyła paczkę danych pod wskazany adres.
//get – funkcja, która prosi bazę o wydanie danych spod adresu.
//child – narzędzie do wchodzenia w podfoldery bazy.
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

//---STWORZ NOWY POKOJ---//
// Zwraca Promise z kodem nowego pokoju
export function utworzPokoj(nick) {
    const randomCode = Math.floor(1000 + Math.random() * 9000).toString();//generujemy losowy kod pokoju ____//Math.random daje ulamek //to.String robi z tego tekst

    const playerRef = ref(db, 'pokoje/' + randomCode + '/gracze/' + nick);//wskazujemy miejsce w bazie danych pokoje->kod_pokoju->gracze->twoj_nick
    const roomRef = ref(db, 'pokoje/' + randomCode);//miejsce wskazuje dla pokoju w DB

    return set(playerRef, {// Zapisujemy gracza w bazie jako Hosta
        czy_jest_hostem: true,
        rola: "nieprzypisana",
        stan: STAN.ZYWY
    }).then(() => { //then oczekiwanie na odpowiedz z bazy danych gdy zapis sie uda to wykonaj
        onDisconnect(roomRef).remove();//usuwa pokoj gdy host wyjdzie
        return update(roomRef, { stan_gry: "lobby" });//
    }).then(() => randomCode);
}

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
// Zwraca Promise z true (dołączono) albo false (taki pokój nie istnieje)
export function dolaczDoPokoju(nick, roomCode) {
    const dbRef = ref(db);//pobieramy baze by w niej szukac

    return get(child(dbRef, `pokoje/${roomCode}`)).then((snapshot) => {//sprawdzamy, czy w folderze pokoje istnieje wpisany kod
        if (!snapshot.exists()) return false;//jesli nie istnieje

        //jesli istnieje to zapisujemy go tam
        const playerRef = ref(db, `pokoje/${roomCode}/gracze/${nick}`);//sciezka zapisu
        return set(playerRef, {
            czy_jest_hostem: false,
            rola: "nieprzypisana",
            stan: STAN.ZYWY
        }).then(() => {
            //1. Usuwa tylko jego z pokoju
            onDisconnect(playerRef).remove();
            return true;
        });
    });
}

// --- NASŁUCH POKOJU W CZASIE RZECZYWISTYM --- //
// Jeden listener na cały pokój (lista graczy jest w room.gracze).
// Callback dostaje obiekt pokoju albo null (pokój usunięty - Host wyszedł).
// Zwraca funkcję odpinającą nasłuch.
export function nasluchujPokoju(roomCode, callback) {
    const roomRef = ref(db, `pokoje/${roomCode}`);
    return onValue(roomRef, (snapshot) => {
        callback(snapshot.exists() ? snapshot.val() : null);
    });
}

// Jednorazowo pobiera listę graczy z pokoju (obiekt { nick: {...} }) albo null
export function pobierzGraczy(roomCode) {
    return get(child(ref(db), `pokoje/${roomCode}/gracze`)).then((snapshot) => {
        return snapshot.exists() ? snapshot.val() : null;
    });
}

// --- ZAPIS GŁOSU GRACZA W BAZIE --- //
// Zatwierdzenie: zapisuje OSTATECZNY głos (glosy) i od razu kasuje wstępny wybór (wstepne) - jednym zapisem
export function oddajGlos(roomCode, nick, celNick) {
    const updates = {};
    updates[`pokoje/${roomCode}/glosy/${nick}`] = celNick;
    updates[`pokoje/${roomCode}/wstepne/${nick}`] = null;
    return update(ref(db), updates);
}

// --- WSTĘPNY WYBÓR (po kliknięciu "Głosuj", jeszcze niezatwierdzony) --- //
// Widzą go ci, którzy w danej fazie widzą głosy (patrz roles.js). celNick = null kasuje wybór (Anuluj).
// Do liczenia wyników NIE jest brany pod uwagę - liczą się tylko zatwierdzone głosy.
export function zapiszWybor(roomCode, nick, celNick) {
    return set(ref(db, `pokoje/${roomCode}/wstepne/${nick}`), celNick);
}

// --- ZAPIS STARTU GRY (Host) --- //
// rolyGraczy: { nick: "rola" }, faza: klucz pierwszej fazy, koniecFazy: timestamp końca
export function zapiszStartGry(roomCode, rolyGraczy, faza, koniecFazy) {
    // Przygotowujemy paczkę zmian (updates) do wysłania do bazy
    const updates = {};

    for (const nick in rolyGraczy) {
        updates[`pokoje/${roomCode}/gracze/${nick}/rola`] = rolyGraczy[nick];
    }

    // Zmieniamy status pokoju na "w_trakcie" i odpalamy pierwszą fazę (Noc - Mafia)
    updates[`pokoje/${roomCode}/stan_gry`] = "w_trakcie";
    updates[`pokoje/${roomCode}/aktualna_faza`] = faza;
    updates[`pokoje/${roomCode}/koniec_fazy`] = koniecFazy;

    // Resetujemy głosy i ostatni wynik, aby nie było pozostałości z poprzednich gier
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/sledztwa`] = null; // wyniki śledztw detektywa z poprzedniej gry
    updates[`pokoje/${roomCode}/ostatni_wynik`] = "";

    // Zapisujemy zmiany w bazie danych za jednym zamachem
    return update(ref(db), updates);
}

// --- ZAPIS ZMIANY FAZY (Host) --- //
// wynik: null (poprzednia faza nie była rozliczana - nie ruszamy ostatniego wyniku)
//        albo { ofiara: nick lub null, komunikat: "tekst" }
// sledztwa: null albo { nickDetektywa: "tekst wyniku" } - zapisujemy je prywatnie pod nickiem detektywa
export function zapiszZmianeFazy(roomCode, nowaFaza, koniecFazy, wynik, sledztwa) {
    const updates = {};

    if (wynik) {
        if (wynik.ofiara) {
            updates[`pokoje/${roomCode}/gracze/${wynik.ofiara}/stan`] = STAN.MARTWY;
        }
        updates[`pokoje/${roomCode}/ostatni_wynik`] = wynik.komunikat;
    }

    // Wyniki śledztw dopisujemy do historii detektywa (kluczem jest czas, więc kolejne noce się nie nadpisują)
    if (sledztwa) {
        const kiedy = Date.now();
        for (const detektyw in sledztwa) {
            updates[`pokoje/${roomCode}/sledztwa/${detektyw}/${kiedy}`] = sledztwa[detektyw];
        }
    }

    // Czyścimy głosy (zatwierdzone i wstępne) z zakończonej rundy i uruchamiamy kolejną fazę
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/aktualna_faza`] = nowaFaza;
    updates[`pokoje/${roomCode}/koniec_fazy`] = koniecFazy;

    return update(ref(db), updates);
}

// --- ZAPIS KOŃCA GRY (Host) --- //
// ofiara: nick ostatnio wyeliminowanego gracza albo null; zwyciezca: "mafia" lub "miasto"
export function zapiszKoniecGry(roomCode, ofiara, komunikat, zwyciezca) {
    const updates = {};

    if (ofiara) {
        updates[`pokoje/${roomCode}/gracze/${ofiara}/stan`] = STAN.MARTWY;
    }
    updates[`pokoje/${roomCode}/ostatni_wynik`] = komunikat;

    // stan_gry "koniec" przełącza wszystkim ekran na podsumowanie, a zegar przestaje być potrzebny
    updates[`pokoje/${roomCode}/stan_gry`] = "koniec";
    updates[`pokoje/${roomCode}/zwyciezca`] = zwyciezca;
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/koniec_fazy`] = null;

    return update(ref(db), updates);
}
