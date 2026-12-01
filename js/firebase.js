// ========================================================
// FIREBASE.JS – JEDYNE miejsce, które zna bazę danych (ścieżki, set/get/update).
// Reszta gry woła tylko funkcje stąd i nie wie nic o strukturze bazy.
// ========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
//initializeApp() - funkcja inicjalizujaca polaczenie z baza danych firebase
import { getDatabase, ref, set, get, child, remove, onDisconnect, onValue, update, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js";
import { STAN } from "./state.js";
import { USTAWIENIA } from "./config.js";
import { brakSygnaluMs, czyRozlaczony } from "./polaczenia.js";
/*//getDatabase() - funkcja pozwalajaca na polaczenie z baza danych
//ref (reference) – tworzy ścieżkę/adres do konkretnego miejsca w bazie
//set – funkcja, która wysyła paczkę danych pod wskazany adres.
//get – funkcja, która prosi bazę o wydanie danych spod adresu.
//child – narzędzie do wchodzenia w podfoldery bazy.
//remove – usuwa dane spod wskazanego adresu.
//onDisconnect - funkcja sprawdzajaca czy host wyszedl jak tak to usuwa pokoj
//onValue - funkcja sprawdzajaca zmiany w database
//runTransaction - zapis "tylko jeśli nikt nas nie ubiegł" (np. nick albo kod pokoju nie może być zajęty)
//serverTimestamp - czas z serwera bazy (nie z zegara telefonu)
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

//---CZAS SERWERA I STAN POŁĄCZENIA---//
// Firebase podaje różnicę między zegarem telefonu a zegarem serwera - dzięki temu wszyscy liczą czas tak samo
let przesuniecieCzasu = 0;
onValue(ref(db, ".info/serverTimeOffset"), (snapshot) => {
    przesuniecieCzasu = snapshot.val() || 0;
});

// Aktualny czas serwera w ms
export function czasSerwera() {
    return Date.now() + przesuniecieCzasu;
}

// Wywołuje callback(true/false) za każdym razem, gdy połączenie z bazą wraca albo się urywa
export function nasluchujPolaczenia(callback) {
    return onValue(ref(db, ".info/connected"), (snapshot) => {
        callback(snapshot.val() === true);
    });
}

// Dane nowego gracza (polaczony: true = ma teraz otwartą stronę z grą)
function nowyGracz(czyHost) {
    return {
        czy_jest_hostem: czyHost,
        rola: "nieprzypisana",
        stan: STAN.ZYWY,
        polaczony: true
    };
}

// W LOBBY rozłączony gracz po prostu znika z listy, a gdy wychodzi Host - znika cały pokój.
// Wołamy to też po powrocie z gry do lobby (najpierw zdejmujemy akcje ustawione na czas gry)
export async function ustawObecnoscLobby(roomCode, nick, czyHost) {
    await onDisconnect(ref(db, `pokoje/${roomCode}`)).cancel();
    await onDisconnect(ref(db, `pokoje/${roomCode}/gracze/${nick}`)).remove();
    if (czyHost) {
        await onDisconnect(ref(db, `pokoje/${roomCode}`)).remove();//usuwa pokoj gdy host wyjdzie
    }
}

// W TRAKCIE GRY rozłączenie niczego nie usuwa: gracz zostaje na liście, tylko dostaje polaczony: false
// i czas rozłączenia. Dzięki temu może wrócić, a Host (po czasie z config.js) oznaczy go jako martwego.
// Wołamy to przy starcie gry i po każdym odzyskaniu połączenia (serwer wykonuje takie akcje tylko raz).
export async function ustawObecnoscWGrze(roomCode, nick) {
    const pokojRef = ref(db, `pokoje/${roomCode}`);
    const graczRef = ref(db, `pokoje/${roomCode}/gracze/${nick}`);

    await onDisconnect(pokojRef).cancel();   // anuluje lobbowe usuwanie pokoju (Host) i gracza
    await onDisconnect(graczRef).update({ polaczony: false, rozlaczony_od: serverTimestamp() });
    await update(graczRef, { polaczony: true, rozlaczony_od: null, puls: serverTimestamp() }); // dopiero teraz zgłaszamy, że jesteśmy
}

// Sygnał życia: zapisuje bieżący czas serwera przy naszym graczu (wołane co kilka sekund z main.js, tylko w trakcie gry)
export function wyslijPuls(roomCode, nick) {
    return update(ref(db, `pokoje/${roomCode}/gracze/${nick}`), { puls: serverTimestamp() });
}

//---STWORZ NOWY POKOJ---//
// Zwraca Promise z kodem nowego pokoju
export async function utworzPokoj(nick) {
    for (let proba = 0; proba < 10; proba++) {
        const randomCode = Math.floor(1000 + Math.random() * 9000).toString();//generujemy losowy kod pokoju ____//Math.random daje ulamek //to.String robi z tego tekst
        const roomRef = ref(db, 'pokoje/' + randomCode);//miejsce wskazuje dla pokoju w DB

        // Zapis tylko wtedy, gdy taki pokój jeszcze nie istnieje (inaczej nowa gra nadpisałaby cudzą).
        // Pokój powstaje od razu ze statusem "lobby" i Hostem na liście graczy
        const wynik = await runTransaction(roomRef, (obecny) => {
            if (obecny !== null) return undefined; // kod zajęty - przerywamy i losujemy inny
            return { stan_gry: "lobby", gracze: { [nick]: nowyGracz(true) } };
        });

        if (wynik.committed) {
            await ustawObecnoscLobby(randomCode, nick, true);
            return randomCode;
        }
    }
    throw new Error("Nie udalo sie wylosowac wolnego kodu pokoju");
}

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
// Zwraca Promise z obiektem { status, nick, czyHost }, gdzie status to:
//   "ok"     - dołączono do lobby
//   "brak"   - taki pokój nie istnieje
//   "zajety" - ten nick jest już użyty w pokoju
//   "trwa"   - gra już trwa (albo się skończyła) i nie można dołączyć
// Do trwającej gry nie da się już wejść przez wpisanie nicku i kodu. Wrócić może tylko ta sama karta przeglądarki
// (patrz wrocDoPokoju i sesja.js), więc całkowite zamknięcie strony oznacza utratę miejsca w grze.
export async function dolaczDoPokoju(nick, roomCode) {
    if (!/^\d{4}$/.test(roomCode)) return { status: "brak" }; // dodatkowe zabezpieczenie ścieżki w bazie

    const snapshot = await get(child(ref(db), `pokoje/${roomCode}`));//sprawdzamy, czy w folderze pokoje istnieje wpisany kod
    if (!snapshot.exists()) return { status: "brak" };//jesli nie istnieje

    const room = snapshot.val();
    if (room.stan_gry !== "lobby") return { status: "trwa" };

    // Nicki porównujemy bez względu na wielkość liter ("Ala" i "ala" to dla gry ta sama osoba)
    const gracze = room.gracze || {};
    const wzorzec = nick.toLocaleLowerCase("pl");
    if (Object.keys(gracze).some((n) => n.toLocaleLowerCase("pl") === wzorzec)) return { status: "zajety" };

    //jesli istnieje to zapisujemy go tam - ale tylko jeśli ten nick nadal jest wolny (zapis atomowy)
    const playerRef = ref(db, `pokoje/${roomCode}/gracze/${nick}`);//sciezka zapisu
    const wynik = await runTransaction(playerRef, (obecny) => (obecny === null ? nowyGracz(false) : undefined));
    if (!wynik.committed) return { status: "zajety" };

    //1. Usuwa tylko jego z pokoju
    await ustawObecnoscLobby(roomCode, nick, false);
    return { status: "ok", nick, czyHost: false };
}

// --- POWRÓT DO POKOJU PO ODŚWIEŻENIU STRONY (nick i kod pamięta sesja.js tylko w tej karcie przeglądarki) --- //
// Zwraca { status: "powrot", nick, czyHost } albo { status: "brak" }, gdy pokoju lub gracza już nie ma
export async function wrocDoPokoju(roomCode, nick) {
    if (!/^\d{4}$/.test(roomCode)) return { status: "brak" };

    const snapshot = await get(child(ref(db), `pokoje/${roomCode}`));
    if (!snapshot.exists()) return { status: "brak" };

    const room = snapshot.val();
    const gracz = room.gracze?.[nick];
    if (!gracz) return { status: "brak" };

    if (room.stan_gry === "lobby") {
        await ustawObecnoscLobby(roomCode, nick, Boolean(gracz.czy_jest_hostem));
    }
    return { status: "powrot", nick, czyHost: Boolean(gracz.czy_jest_hostem) };
}

// --- ŚWIADOME WYJŚCIE Z POKOJU (przycisk "Wyjdź do menu") --- //
// Host wychodzi = pokój znika (jak dawniej). Zwykły gracz znika z listy, a gdy nikogo nie zostanie, pokój też.
export async function opuscPokoj(roomCode, nick, czyHost) {
    const pokojRef = ref(db, `pokoje/${roomCode}`);
    await onDisconnect(pokojRef).cancel(); // rezygnujemy z automatycznych akcji przy rozłączeniu

    if (czyHost) {
        await remove(pokojRef);
        return;
    }
    await remove(ref(db, `pokoje/${roomCode}/gracze/${nick}`));

    const pozostali = await get(child(ref(db), `pokoje/${roomCode}/gracze`));
    if (!pozostali.exists()) await remove(pokojRef);
}

// --- USUWANIE POKOJU (gdy Host odszedł na dłużej niż czas na powrót) --- //
export function usunPokoj(roomCode) {
    return remove(ref(db, `pokoje/${roomCode}`));
}

// --- AUTOMATYCZNE SPRZĄTANIE PORZUCONYCH POKOI --- //
// Pokój jest porzucony, gdy nie ma w nim graczy albo wszyscy są rozłączeni od ponad czasPorzuconegoPokojuMin.
// Robi to przeglądarka każdego, kto otworzy stronę lub tworzy pokój (osobny serwer nie jest potrzebny).
// Zwraca liczbę usuniętych pokoi.
export async function usunPorzuconePokoje() {
    const snapshot = await get(ref(db, "pokoje"));
    if (!snapshot.exists()) return 0;

    const teraz = czasSerwera();
    const limit = USTAWIENIA.czasPorzuconegoPokojuMin * 60 * 1000;
    const pokoje = snapshot.val();
    let usuniete = 0;

    for (const kod in pokoje) {
        const gracze = pokoje[kod]?.gracze || {};
        const nicki = Object.keys(gracze);

        // Porzucony = pusty albo wszyscy gracze od dawna nie dali znaku życia (sygnał życia lub czas rozłączenia).
        // Gracze w lobby nie mają żadnego z nich (pilnuje ich "usuń przy rozłączeniu"), więc ich pokój zostaje
        const porzucony = nicki.length === 0 || nicki.every((n) => {
            const brak = brakSygnaluMs(gracze[n], teraz);
            return brak !== null && brak > limit;
        });

        if (porzucony) {
            await remove(ref(db, `pokoje/${kod}`));
            usuniete++;
        }
    }
    return usuniete;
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
        // Sygnał życia na start - gracz, który od razu zniknie, nie zostanie "na zawsze żywy" bez żadnego sygnału
        updates[`pokoje/${roomCode}/gracze/${nick}/puls`] = serverTimestamp();
    }

    // Zmieniamy status pokoju na "w_trakcie" i odpalamy pierwszą fazę (Noc)
    updates[`pokoje/${roomCode}/stan_gry`] = "w_trakcie";
    updates[`pokoje/${roomCode}/aktualna_faza`] = faza;
    updates[`pokoje/${roomCode}/koniec_fazy`] = koniecFazy;

    // Resetujemy głosy i ostatni wynik, aby nie było pozostałości z poprzednich gier
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/sledztwa`] = null; // wyniki śledztw detektywa z poprzedniej gry
    updates[`pokoje/${roomCode}/zwyciezca`] = null;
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

    // Wynik śledztwa zapisujemy z czasem serwera - po tym czasie ekran detektywa go ukrywa (patrz config.js).
    // Zapis nadpisuje poprzedni wynik, więc starsze śledztwa nigdzie nie wiszą
    if (sledztwa) {
        for (const detektyw in sledztwa) {
            updates[`pokoje/${roomCode}/sledztwa/${detektyw}`] = { tekst: sledztwa[detektyw], czas: serverTimestamp() };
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
// ofiary: lista nicków, którzy właśnie zginęli (może być pusta); zwyciezca: "mafia" lub "miasto"
// komunikat: nowy tekst wyniku albo null (wtedy zostaje stary, a ewentualny dopisek robi dopiszKomunikat)
export function zapiszKoniecGry(roomCode, ofiary, komunikat, zwyciezca) {
    const updates = {};

    (ofiary || []).forEach((nick) => {
        updates[`pokoje/${roomCode}/gracze/${nick}/stan`] = STAN.MARTWY;
    });
    if (komunikat !== null) {
        updates[`pokoje/${roomCode}/ostatni_wynik`] = komunikat;
    }

    // stan_gry "koniec" przełącza wszystkim ekran na podsumowanie, a zegar przestaje być potrzebny
    updates[`pokoje/${roomCode}/stan_gry`] = "koniec";
    updates[`pokoje/${roomCode}/zwyciezca`] = zwyciezca;
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/koniec_fazy`] = null;

    return update(ref(db), updates);
}

// --- ROZŁĄCZENI GRACZE (robi to przeglądarka któregokolwiek połączonego gracza) --- //
// Oznacza ich jako martwych, ale zostawia na liście, żeby wszyscy widzieli, kogo już nie ma w grze
export function zapiszSmierciRozlaczonych(roomCode, nicki) {
    const updates = {};
    nicki.forEach((nick) => {
        updates[`pokoje/${roomCode}/gracze/${nick}/stan`] = STAN.MARTWY;
    });
    return update(ref(db), updates);
}

// Dopisuje zdanie do komunikatu na ekranie (np. "X opuścił grę."), nie nadpisując tego, co Host zdążył zapisać.
// Transakcja bierze zawsze najświeższy tekst, a gdy to zdanie już tam jest (zapisał je inny gracz) - nic nie robi
export function dopiszKomunikat(roomCode, zdanie) {
    return runTransaction(ref(db, `pokoje/${roomCode}/ostatni_wynik`), (obecny) => {
        if (obecny && obecny.includes(zdanie)) return undefined;
        return obecny ? `${obecny} ${zdanie}` : zdanie;
    });
}

// --- POWRÓT DO LOBBY PO ZAKOŃCZENIU GRY (Host) --- //
// Pokój wraca do stanu "jakby gracze dopiero dołączyli": role i stany wyzerowane, głosy i wyniki skasowane.
// Gracze rozłączeni (którzy wyszli w trakcie gry, także po cichu - bez zaznaczenia przez serwer) znikają z listy,
// pozostali zostają na swoich miejscach.
export function zapiszPowrotDoLobby(roomCode, gracze) {
    const updates = {};
    const teraz = czasSerwera();

    for (const nick in gracze) {
        if (czyRozlaczony(gracze[nick], teraz)) {
            updates[`pokoje/${roomCode}/gracze/${nick}`] = null;
        } else {
            updates[`pokoje/${roomCode}/gracze/${nick}/rola`] = "nieprzypisana";
            updates[`pokoje/${roomCode}/gracze/${nick}/stan`] = STAN.ZYWY;
            updates[`pokoje/${roomCode}/gracze/${nick}/puls`] = null; // w lobby sygnału życia nie wysyłamy
        }
    }

    updates[`pokoje/${roomCode}/stan_gry`] = "lobby";
    updates[`pokoje/${roomCode}/aktualna_faza`] = null;
    updates[`pokoje/${roomCode}/koniec_fazy`] = null;
    updates[`pokoje/${roomCode}/glosy`] = null;
    updates[`pokoje/${roomCode}/wstepne`] = null;
    updates[`pokoje/${roomCode}/sledztwa`] = null;
    updates[`pokoje/${roomCode}/ostatni_wynik`] = null;
    updates[`pokoje/${roomCode}/zwyciezca`] = null;

    return update(ref(db), updates);
}
