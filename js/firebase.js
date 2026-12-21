// ========================================================
// FIREBASE.JS – JEDYNE miejsce, które zna bazę danych (ścieżki, set/get/update) i logowanie.
// Reszta gry woła tylko funkcje stąd i nie wie nic o strukturze bazy.
//
// STRUKTURA BAZY (wszystko pod gry/<hasło>/, a hasła są na liście hasla/ znanej tylko Tobie):
//   indeks/<kod>                  - czas ostatniej aktywności pokoju (do automatycznego sprzątania)
//   pokoje/<kod>/pub/             - dane WIDOCZNE dla graczy: faza, lista graczy (bez ról!), głosy dzienne, uczestnicy
//   pokoje/<kod>/tajne/           - dane PRYWATNE: role, ruchy nocne, wyniki śledztw (reguły: czyta tylko właściciel/Host)
//   pokoje/<kod>/pulsy/<uid>      - sygnały życia graczy (osobno, żeby nie wymuszały przerysowywania ekranu)
// Reguły bezpieczeństwa: plik database.rules.json (wklejasz je w konsoli Firebase).
// ========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
//initializeApp() - funkcja inicjalizujaca polaczenie z baza danych firebase
import {
    getDatabase, ref, set, get, child, remove, onDisconnect, onValue,
    onChildAdded, onChildChanged, onChildRemoved, update, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js";
import { getAuth, setPersistence, browserSessionPersistence, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";
import { STAN } from "./state.js";
import { USTAWIENIA } from "./config.js";
import { czyRozlaczony } from "./polaczenia.js";
/*//getDatabase() - funkcja pozwalajaca na polaczenie z baza danych
//ref (reference) – tworzy ścieżkę/adres do konkretnego miejsca w bazie
//set – funkcja, która wysyła paczkę danych pod wskazany adres.
//get – funkcja, która prosi bazę o wydanie danych spod adresu.
//child – narzędzie do wchodzenia w podfoldery bazy.
//remove – usuwa dane spod wskazanego adresu.
//onDisconnect - funkcja sprawdzajaca czy host wyszedl jak tak to usuwa pokoj
//onValue / onChildAdded... - funkcje sprawdzajace zmiany w database
//runTransaction - zapis "tylko jeśli nikt nas nie ubiegł" (np. nick albo kod pokoju nie może być zajęty)
//serverTimestamp - czas z serwera bazy (nie z zegara telefonu)
//signInAnonymously - anonimowe logowanie: każdy gracz dostaje własny, stały numer (uid), po którym reguły go rozpoznają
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

// App Check (opcjonalnie): baza przyjmuje wtedy zapytania tylko ze strony, którą zatwierdziłeś w konsoli Firebase.
// Włączasz go, wpisując klucz reCAPTCHA v3 w config.js (appCheckSiteKey) - patrz INSTRUKCJA_BEZPIECZENSTWA.md.
// Logowanie (zaloguj) czeka, aż App Check będzie gotowy
const appCheckGotowy = USTAWIENIA.appCheckSiteKey
    ? import("https://www.gstatic.com/firebasejs/13.0.0/firebase-app-check.js").then((appCheck) => {
        appCheck.initializeAppCheck(app, {
            provider: new appCheck.ReCaptchaV3Provider(USTAWIENIA.appCheckSiteKey),
            isTokenAutoRefreshEnabled: true,
        });
    })
    : Promise.resolve();

const db = getDatabase(app); //db - zmienna przechowujaca polaczenie z baza danych
const auth = getAuth(app);

//---LOGOWANIE ANONIMOWE---//
// Sesja logowania jest osobna dla każdej karty przeglądarki (jak sesja.js), więc kilka kart = kilku różnych graczy,
// a odświeżenie strony nie zmienia numeru gracza. Zamknięcie karty = nowy numer (nie da się wrócić na stare miejsce).
export async function zaloguj() {
    await appCheckGotowy;
    await setPersistence(auth, browserSessionPersistence);
    const wynik = await signInAnonymously(auth);
    return wynik.user.uid;
}

export function mojUid() {
    return auth.currentUser?.uid || "";
}

//---HASŁO DOSTĘPU---//
// Wszystkie dane gry leżą pod ścieżką gry/<hasło>/. Reguły bazy przepuszczają tylko hasła z listy hasla/ (edytujesz ją
// Ty w konsoli Firebase), więc bez hasła nie da się ani czytać, ani zapisywać. Hasła nie ma nigdzie w kodzie strony.
let prefiks = "";
const P = (kod) => `${prefiks}/pokoje/${kod}`;
const IDX = (kod) => `${prefiks}/indeks/${kod}`;

export function ustawHaslo(haslo) {
    prefiks = `gry/${haslo}`;
}

function czyBladUprawnien(e) {
    return String(e?.code || e?.message || "").toUpperCase().includes("PERMISSION");
}

// Sprawdza hasło próbą odczytu: przy złym haśle reguły odrzucą zapytanie
export async function sprawdzHaslo(haslo) {
    ustawHaslo(haslo);
    try {
        await get(ref(db, `${prefiks}/indeks`));
        return { ok: true };
    } catch (e) {
        return { ok: false, powod: czyBladUprawnien(e) ? "haslo" : "siec" };
    }
}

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

// Dane nowego gracza (polaczony: true = ma teraz otwartą stronę z grą). Roli tu nie ma - role są prywatne (tajne/role)
function nowyGracz(czyHost, uid) {
    return {
        uid,
        czy_jest_hostem: czyHost,
        stan: STAN.ZYWY,
        polaczony: true
    };
}

//---OBECNOŚĆ (co się dzieje po zamknięciu karty lub zerwaniu połączenia)---//
// W LOBBY rozłączony gracz po prostu znika z listy, a gdy wychodzi Host - znika cały pokój.
// Wołamy to też po powrocie z gry do lobby (najpierw zdejmujemy akcje ustawione na czas gry)
export async function ustawObecnoscLobby(roomCode, nick, czyHost) {
    const uid = mojUid();
    await onDisconnect(ref(db, P(roomCode))).cancel();
    await onDisconnect(ref(db, IDX(roomCode))).cancel();
    await onDisconnect(ref(db, `${P(roomCode)}/pub/gracze/${nick}`)).remove();
    await onDisconnect(ref(db, `${P(roomCode)}/pub/uczestnicy/${uid}`)).remove();
    await onDisconnect(ref(db, `${P(roomCode)}/pulsy/${uid}`)).remove();
    if (czyHost) {
        await onDisconnect(ref(db, P(roomCode))).remove();//usuwa pokoj gdy host wyjdzie
        await onDisconnect(ref(db, IDX(roomCode))).remove();
    }
}

// W TRAKCIE GRY rozłączenie niczego nie usuwa: gracz zostaje na liście, tylko dostaje polaczony: false
// i czas rozłączenia. Dzięki temu może wrócić, a Host (po czasie z config.js) oznaczy go jako martwego.
// Wołamy to przy starcie gry i po każdym odzyskaniu połączenia (serwer wykonuje takie akcje tylko raz).
export async function ustawObecnoscWGrze(roomCode, nick) {
    const graczRef = ref(db, `${P(roomCode)}/pub/gracze/${nick}`);

    await onDisconnect(ref(db, P(roomCode))).cancel();   // anuluje lobbowe usuwanie pokoju (Host) i gracza
    await onDisconnect(ref(db, IDX(roomCode))).cancel();
    await onDisconnect(graczRef).update({ polaczony: false, rozlaczony_od: serverTimestamp() });
    await update(graczRef, { polaczony: true, rozlaczony_od: null }); // dopiero teraz zgłaszamy, że jesteśmy
}

// Sygnał życia: zapisuje bieżący czas serwera przy naszym graczu (wołane co kilka sekund z main.js).
// Leży w osobnej ścieżce (pulsy/), więc nie wywołuje przerysowania ekranu u pozostałych graczy.
// Host dodatkowo odświeża wpis w indeksie, po którym inni poznają, że pokój nie jest porzucony
export function wyslijPuls(roomCode, czyHost) {
    const zapisy = { [`${P(roomCode)}/pulsy/${mojUid()}`]: serverTimestamp() };
    if (czyHost) zapisy[IDX(roomCode)] = serverTimestamp();
    return update(ref(db), zapisy);
}

//---STWORZ NOWY POKOJ---//
// Zwraca Promise z kodem nowego pokoju
export async function utworzPokoj(nick) {
    const uid = mojUid();

    for (let proba = 0; proba < 10; proba++) {
        const randomCode = Math.floor(1000 + Math.random() * 9000).toString();//generujemy losowy kod pokoju ____//Math.random daje ulamek //to.String robi z tego tekst

        // Najpierw rezerwujemy kod w indeksie (zapis atomowy: tylko gdy wolny - inaczej nowa gra nadpisałaby cudzą)
        const rezerwacja = await runTransaction(ref(db, IDX(randomCode)), (obecny) => (obecny === null ? czasSerwera() : undefined));
        if (!rezerwacja.committed) continue; // kod zajęty - losujemy inny

        try {
            // Pokój powstaje od razu ze statusem "lobby" i Hostem na liście graczy
            await set(ref(db, P(randomCode)), {
                pub: {
                    host_uid: uid,
                    host_nick: nick,
                    stan_gry: "lobby",
                    gracze: { [nick]: nowyGracz(true, uid) },
                    uczestnicy: { [uid]: nick }
                }
            });
        } catch (e) {
            remove(ref(db, IDX(randomCode))).catch(() => {}); // nie zostawiamy zarezerwowanego kodu
            throw e;
        }
        await ustawObecnoscLobby(randomCode, nick, true);
        await wyslijPuls(randomCode, true);
        return randomCode;
    }
    throw new Error("Nie udalo sie wylosowac wolnego kodu pokoju");
}

// --- DOlACZANIE DO ISTNIEJACEGO POKOJU --- //
// Zwraca Promise z obiektem { status, nick, czyHost }, gdzie status to:
//   "ok"     - dołączono do lobby
//   "brak"   - taki pokój nie istnieje
//   "zajety" - ten nick jest już użyty w pokoju
//   "trwa"   - gra już trwa (albo się skończyła) i nie można dołączyć
//   "odmowa" - baza odrzuciła zapis (np. gra właśnie ruszyła albo ta karta jest już w tym pokoju)
// Do trwającej gry nie da się już wejść przez wpisanie nicku i kodu. Wrócić może tylko ta sama karta przeglądarki
// (patrz wrocDoPokoju i sesja.js), więc całkowite zamknięcie strony oznacza utratę miejsca w grze.
export async function dolaczDoPokoju(nick, roomCode) {
    if (!/^\d{4}$/.test(roomCode)) return { status: "brak" }; // dodatkowe zabezpieczenie ścieżki w bazie

    const snapshot = await get(ref(db, `${P(roomCode)}/pub`));//sprawdzamy, czy w folderze pokoje istnieje wpisany kod
    if (!snapshot.exists()) return { status: "brak" };//jesli nie istnieje

    const pub = snapshot.val();
    if (pub.stan_gry !== "lobby") return { status: "trwa" };

    // Nicki porównujemy bez względu na wielkość liter ("Ala" i "ala" to dla gry ta sama osoba)
    const gracze = pub.gracze || {};
    const wzorzec = nick.toLocaleLowerCase("pl");
    if (Object.keys(gracze).some((n) => n.toLocaleLowerCase("pl") === wzorzec)) return { status: "zajety" };

    const uid = mojUid();
    try {
        //jesli istnieje to zapisujemy go tam - ale tylko jeśli ten nick nadal jest wolny (zapis atomowy)
        const wynik = await runTransaction(ref(db, `${P(roomCode)}/pub/gracze/${nick}`), (obecny) => (obecny === null ? nowyGracz(false, uid) : undefined));
        if (!wynik.committed) return { status: "zajety" };

        try {
            await set(ref(db, `${P(roomCode)}/pub/uczestnicy/${uid}`), nick);
        } catch (e) {
            remove(ref(db, `${P(roomCode)}/pub/gracze/${nick}`)).catch(() => {});
            throw e;
        }
    } catch (e) {
        if (czyBladUprawnien(e)) return { status: "odmowa" };
        throw e;
    }

    //1. Usuwa tylko jego z pokoju
    await ustawObecnoscLobby(roomCode, nick, false);
    await wyslijPuls(roomCode, false);
    return { status: "ok", nick, czyHost: false };
}

// --- POWRÓT DO POKOJU PO ODŚWIEŻENIU STRONY (nick, kod i hasło pamięta sesja.js tylko w tej karcie przeglądarki) --- //
// Zwraca { status: "powrot", nick, czyHost } albo { status: "brak" }, gdy pokoju lub gracza już nie ma
export async function wrocDoPokoju(roomCode, nick) {
    if (!/^\d{4}$/.test(roomCode)) return { status: "brak" };

    const snapshot = await get(ref(db, `${P(roomCode)}/pub`));
    if (!snapshot.exists()) return { status: "brak" };

    const pub = snapshot.val();
    const gracz = pub.gracze?.[nick];
    if (!gracz || gracz.uid !== mojUid()) return { status: "brak" }; // to miejsce zajmuje ktoś inny albo już go nie ma

    if (pub.stan_gry === "lobby") {
        await ustawObecnoscLobby(roomCode, nick, Boolean(gracz.czy_jest_hostem));
    }
    return { status: "powrot", nick, czyHost: Boolean(gracz.czy_jest_hostem) };
}

// --- ŚWIADOME WYJŚCIE Z POKOJU (przycisk "Wyjdź do menu") --- //
// Host wychodzi = pokój znika (jak dawniej). Zwykły gracz znika z listy.
export async function opuscPokoj(roomCode, nick, czyHost) {
    const uid = mojUid();
    await onDisconnect(ref(db, P(roomCode))).cancel(); // rezygnujemy z automatycznych akcji przy rozłączeniu
    await onDisconnect(ref(db, IDX(roomCode))).cancel();

    if (czyHost) {
        await update(ref(db), { [P(roomCode)]: null, [IDX(roomCode)]: null });
        return;
    }
    await update(ref(db), {
        [`${P(roomCode)}/pub/gracze/${nick}`]: null,
        [`${P(roomCode)}/pub/uczestnicy/${uid}`]: null,
        [`${P(roomCode)}/pulsy/${uid}`]: null
    });
}

// --- USUNIĘCIE POKOJU (gdy Host jest nieobecny dłużej niż czas na powrót; reguły bazy to weryfikują) --- //
export function usunPokoj(roomCode) {
    return update(ref(db), { [P(roomCode)]: null, [IDX(roomCode)]: null });
}

// --- AUTOMATYCZNE SPRZĄTANIE PORZUCONYCH POKOI --- //
// Czytamy tylko mały indeks (czas aktywności każdego pokoju), a nie same pokoje. Pokój bez sygnału Hosta
// od ponad czasPorzuconegoPokojuMin jest usuwany - reguły bazy dopuszczają to tylko dla naprawdę nieaktywnych pokoi.
// Robi to przeglądarka każdego, kto się zaloguje, więc nie zostają śmieci nawet po tym, jak wszyscy zamkną karty.
export async function usunPorzuconePokoje() {
    const snapshot = await get(ref(db, `${prefiks}/indeks`));
    if (!snapshot.exists()) return 0;

    const teraz = czasSerwera();
    const limit = USTAWIENIA.czasPorzuconegoPokojuMin * 60 * 1000;
    const wpisy = snapshot.val();
    let usuniete = 0;

    for (const kod in wpisy) {
        if (teraz - wpisy[kod] > limit) {
            try {
                await update(ref(db), { [P(kod)]: null, [IDX(kod)]: null });
                usuniete++;
            } catch (e) { /* ktoś był szybszy albo pokój ożył - nic nie robimy */ }
        }
    }
    return usuniete;
}

// --- NASŁUCHY W CZASIE RZECZYWISTYM --- //
// Każdy gracz słucha tylko tego, co wolno mu czytać; pozostałych ścieżek reguły bazy by nie wpuściły.
// Każda funkcja zwraca funkcję odpinającą nasłuch.
const ignoruj = () => {};

// Dane publiczne pokoju (callback dostaje obiekt albo null, gdy pokój zniknął)
export function nasluchujPub(roomCode, callback) {
    return onValue(ref(db, `${P(roomCode)}/pub`), (snapshot) => {
        callback(snapshot.exists() ? snapshot.val() : null);
    }, ignoruj);
}

// Sygnały życia: callback(uid, czas) przy każdej zmianie jednego gracza (czas = null, gdy wpis zniknął).
// Reagujemy tylko na zmianę jednego wpisu, a nie wczytujemy co sekundę całej listy
export function nasluchujPulsow(roomCode, callback) {
    const r = ref(db, `${P(roomCode)}/pulsy`);
    const wylaczniki = [
        onChildAdded(r, (s) => callback(s.key, s.val()), ignoruj),
        onChildChanged(r, (s) => callback(s.key, s.val()), ignoruj),
        onChildRemoved(r, (s) => callback(s.key, null), ignoruj),
    ];
    return () => wylaczniki.forEach((wyl) => wyl());
}

// Moja rola (tylko ja i Host możemy ją czytać)
export function nasluchujRoli(roomCode, uid, callback) {
    return onValue(ref(db, `${P(roomCode)}/tajne/role/${uid}`), (s) => callback(s.exists() ? s.val() : null), ignoruj);
}

// Wszystkie dane prywatne (tylko Host: role wszystkich, ruchy nocne, wyniki śledztw)
export function nasluchujSekretowHosta(roomCode, callback) {
    return onValue(ref(db, `${P(roomCode)}/tajne`), (s) => callback(s.exists() ? s.val() : {}), ignoruj);
}

// Wybory nocne mafii (tylko mafia widzi wybory swoich wspólników)
export function nasluchujMafii(roomCode, callback) {
    return onValue(ref(db, `${P(roomCode)}/tajne/mafia`), (s) => callback(s.exists() ? s.val() : {}), ignoruj);
}

// Mój własny wybór nocny (lekarz, detektyw)
export function nasluchujMojegoRuchu(roomCode, nick, callback) {
    return onValue(ref(db, `${P(roomCode)}/tajne/ruchy/${nick}`), (s) => callback(s.exists() ? s.val() : null), ignoruj);
}

// Mój wynik śledztwa (detektyw)
export function nasluchujSledztwa(roomCode, nick, callback) {
    return onValue(ref(db, `${P(roomCode)}/tajne/sledztwa/${nick}`), (s) => callback(s.exists() ? s.val() : null), ignoruj);
}

// --- GŁOSOWANIE I RUCHY GRACZA --- //
// tryb: "dzien" (głosowanie miasta, widoczne dla wszystkich), "mafia" (wybór nocny mafii, widzą go tylko mafiozi)
// albo "ruch" (wybór nocny lekarza/detektywa, widzi go tylko właściciel i Host)
function sciezkaRuchu(roomCode, nick, tryb) {
    return `${P(roomCode)}/tajne/${tryb === "mafia" ? "mafia" : "ruchy"}/${nick}`;
}

// --- WSTĘPNY WYBÓR (po kliknięciu "Głosuj", jeszcze niezatwierdzony) --- //
// Do liczenia wyników NIE jest brany pod uwagę - liczą się tylko zatwierdzone głosy. celNick = null kasuje wybór (Anuluj).
export function zapiszWybor(roomCode, nick, celNick, tryb) {
    if (tryb === "dzien") return set(ref(db, `${P(roomCode)}/pub/wstepne/${nick}`), celNick);
    return set(ref(db, `${sciezkaRuchu(roomCode, nick, tryb)}/wstepny`), celNick);
}

// --- ZAPIS GŁOSU GRACZA W BAZIE --- //
// Zatwierdzenie: zapisuje OSTATECZNY głos i od razu kasuje wstępny wybór - jednym zapisem.
// Reguły bazy nie pozwolą zmienić zatwierdzonego głosu
export function oddajGlos(roomCode, nick, celNick, tryb) {
    const zapisy = {};
    if (tryb === "dzien") {
        zapisy[`${P(roomCode)}/pub/glosy/${nick}`] = celNick;
        zapisy[`${P(roomCode)}/pub/wstepne/${nick}`] = null;
    } else {
        const sciezka = sciezkaRuchu(roomCode, nick, tryb);
        zapisy[`${sciezka}/ostateczny`] = celNick;
        zapisy[`${sciezka}/wstepny`] = null;
    }
    return update(ref(db), zapisy);
}

// ========================================================
// ZAPISY HOSTA (reguły bazy przepuszczają je tylko od Hosta pokoju)
// ========================================================

// Jednorazowo pobiera listę graczy z pokoju (obiekt { nick: { uid, ... } }) albo null
export function pobierzGraczy(roomCode) {
    return get(child(ref(db), `${P(roomCode)}/pub/gracze`)).then((snapshot) => {
        return snapshot.exists() ? snapshot.val() : null;
    });
}

// --- ZAPIS STARTU GRY --- //
// rolyGraczy: { nick: "rola" }, uidyGraczy: { nick: uid }, faza: klucz pierwszej fazy, koniecFazy: timestamp końca
// noc: { nocNr, tury: [klucze tur], tura: klucz pierwszej tury albo null, turyGraczy: { nick: klucz tury roli albo null } }
export function zapiszStartGry(roomCode, rolyGraczy, uidyGraczy, faza, koniecFazy, noc) {
    // Przygotowujemy paczkę zmian (updates) do wysłania do bazy
    const updates = {};

    // Role są prywatne: każdy gracz dostaje swoją pod własnym numerem (uid), a czyta ją tylko on i Host
    for (const nick in rolyGraczy) {
        updates[`${P(roomCode)}/tajne/role/${uidyGraczy[nick]}`] = rolyGraczy[nick];
        // Tura nocna roli (też prywatnie): na jej podstawie reguły bazy wiedzą, kiedy dany gracz może wykonać ruch
        updates[`${P(roomCode)}/tajne/tura_roli/${uidyGraczy[nick]}`] = (noc.turyGraczy || {})[nick] || null;
    }
    // Tury nocy (jawne: skład ról jest znany, a kolejność tur i tak słychać w narracji)
    updates[`${P(roomCode)}/pub/noc_nr`] = noc.nocNr;
    updates[`${P(roomCode)}/pub/tury`] = noc.tury && noc.tury.length ? noc.tury : null;
    updates[`${P(roomCode)}/pub/tura`] = noc.tura || null;

    // Zmieniamy status pokoju na "w_trakcie" i odpalamy pierwszą fazę (Noc)
    updates[`${P(roomCode)}/pub/stan_gry`] = "w_trakcie";
    updates[`${P(roomCode)}/pub/aktualna_faza`] = faza;
    updates[`${P(roomCode)}/pub/koniec_fazy`] = koniecFazy;

    // Resetujemy głosy, ruchy i ostatni wynik, aby nie było pozostałości z poprzednich gier
    updates[`${P(roomCode)}/pub/glosy`] = null;
    updates[`${P(roomCode)}/pub/wstepne`] = null;
    updates[`${P(roomCode)}/pub/zwyciezca`] = null;
    updates[`${P(roomCode)}/pub/role_koniec`] = null;
    updates[`${P(roomCode)}/pub/ostatni_wynik`] = null;
    updates[`${P(roomCode)}/tajne/mafia`] = null;
    updates[`${P(roomCode)}/tajne/ruchy`] = null;
    updates[`${P(roomCode)}/tajne/sledztwa`] = null;

    // Zapisujemy zmiany w bazie danych za jednym zamachem
    return update(ref(db), updates);
}

// --- ZAPIS ZMIANY FAZY --- //
// wynik: null (poprzednia faza nie była rozliczana - nie ruszamy ostatniego wyniku)
//        albo { ofiara: nick lub null, komunikat: "tekst" }
// sledztwa: null albo { nickDetektywa: "tekst wyniku" } - zapisujemy je prywatnie pod nickiem detektywa
// noc: null (nowa faza to dzień) albo { nocNr, tury, tura } (zaczyna się noc)
export function zapiszZmianeFazy(roomCode, nowaFaza, koniecFazy, wynik, sledztwa, noc) {
    const updates = {};

    if (wynik) {
        if (wynik.ofiara) {
            updates[`${P(roomCode)}/pub/gracze/${wynik.ofiara}/stan`] = STAN.MARTWY;
        }
        updates[`${P(roomCode)}/pub/ostatni_wynik`] = wynik.komunikat;
    }

    // Wynik śledztwa zapisujemy z czasem serwera - po tym czasie ekran detektywa go ukrywa (patrz config.js).
    // Zapis nadpisuje poprzedni wynik, więc starsze śledztwa nigdzie nie wiszą
    if (sledztwa) {
        for (const detektyw in sledztwa) {
            updates[`${P(roomCode)}/tajne/sledztwa/${detektyw}`] = { tekst: sledztwa[detektyw], czas: serverTimestamp() };
        }
    }

    // Czyścimy głosy (zatwierdzone, wstępne i nocne) z zakończonej rundy i uruchamiamy kolejną fazę
    updates[`${P(roomCode)}/pub/glosy`] = null;
    updates[`${P(roomCode)}/pub/wstepne`] = null;
    updates[`${P(roomCode)}/tajne/mafia`] = null;
    updates[`${P(roomCode)}/tajne/ruchy`] = null;
    updates[`${P(roomCode)}/pub/aktualna_faza`] = nowaFaza;
    updates[`${P(roomCode)}/pub/koniec_fazy`] = koniecFazy;

    // Noc dostaje swój numer i harmonogram tur; poza nocą nie ma aktywnej tury
    if (noc) {
        updates[`${P(roomCode)}/pub/noc_nr`] = noc.nocNr;
        updates[`${P(roomCode)}/pub/tury`] = noc.tury && noc.tury.length ? noc.tury : null;
        updates[`${P(roomCode)}/pub/tura`] = noc.tura || null;
    } else {
        updates[`${P(roomCode)}/pub/tura`] = null;
    }

    return update(ref(db), updates);
}

// --- ZAPIS ZMIANY TURY W NOCY (Host) --- //
// Ruchy nocne nie są czyszczone: rozstrzyga je dopiero koniec ostatniej tury. koniecTury - timestamp końca nowej tury
export function zapiszTure(roomCode, tura, koniecTury) {
    return update(ref(db), {
        [`${P(roomCode)}/pub/tura`]: tura,
        [`${P(roomCode)}/pub/koniec_fazy`]: koniecTury,
    });
}

// --- ZAPIS KOŃCA GRY --- //
// ofiary: lista nicków, którzy właśnie zginęli (może być pusta); zwyciezca: "mafia" lub "miasto"
// roleKoniec: { nick: "rola" } - role wszystkich graczy, ujawniane dopiero na końcu gry
// komunikat: nowy tekst wyniku albo null (wtedy zostaje stary, a ewentualny dopisek robi dopiszKomunikat)
export function zapiszKoniecGry(roomCode, ofiary, komunikat, zwyciezca, roleKoniec) {
    const updates = {};

    (ofiary || []).forEach((nick) => {
        updates[`${P(roomCode)}/pub/gracze/${nick}/stan`] = STAN.MARTWY;
    });
    if (komunikat !== null) {
        updates[`${P(roomCode)}/pub/ostatni_wynik`] = komunikat;
    }
    for (const nick in roleKoniec || {}) {
        updates[`${P(roomCode)}/pub/role_koniec/${nick}`] = roleKoniec[nick];
    }

    // stan_gry "koniec" przełącza wszystkim ekran na podsumowanie, a zegar przestaje być potrzebny
    updates[`${P(roomCode)}/pub/stan_gry`] = "koniec";
    updates[`${P(roomCode)}/pub/zwyciezca`] = zwyciezca;
    updates[`${P(roomCode)}/pub/glosy`] = null;
    updates[`${P(roomCode)}/pub/wstepne`] = null;
    updates[`${P(roomCode)}/tajne/mafia`] = null;
    updates[`${P(roomCode)}/tajne/ruchy`] = null;
    updates[`${P(roomCode)}/pub/koniec_fazy`] = null;
    updates[`${P(roomCode)}/pub/tura`] = null;

    return update(ref(db), updates);
}

// --- ROZŁĄCZENI GRACZE --- //
// Oznacza ich jako martwych, ale zostawia na liście, żeby wszyscy widzieli, kogo już nie ma w grze
export function zapiszSmierciRozlaczonych(roomCode, nicki) {
    const updates = {};
    nicki.forEach((nick) => {
        updates[`${P(roomCode)}/pub/gracze/${nick}/stan`] = STAN.MARTWY;
    });
    return update(ref(db), updates);
}

// Dopisuje zdanie do komunikatu na ekranie (np. "X opuścił grę."), nie nadpisując tego, co zdążyło się tam pojawić.
// Transakcja bierze zawsze najświeższy tekst, a gdy to zdanie już tam jest - nic nie robi
export function dopiszKomunikat(roomCode, zdanie) {
    return runTransaction(ref(db, `${P(roomCode)}/pub/ostatni_wynik`), (obecny) => {
        if (obecny && obecny.includes(zdanie)) return undefined;
        return obecny ? `${obecny} ${zdanie}` : zdanie;
    });
}

// --- POWRÓT DO LOBBY PO ZAKOŃCZENIU GRY --- //
// Pokój wraca do stanu "jakby gracze dopiero dołączyli": role i stany wyzerowane, głosy i wyniki skasowane.
// Gracze rozłączeni (którzy wyszli w trakcie gry, także po cichu - bez zaznaczenia przez serwer) znikają z listy,
// pozostali zostają na swoich miejscach.
export function zapiszPowrotDoLobby(roomCode, gracze) {
    const updates = {};
    const teraz = czasSerwera();

    for (const nick in gracze) {
        if (czyRozlaczony(gracze[nick], teraz)) {
            updates[`${P(roomCode)}/pub/gracze/${nick}`] = null;
            updates[`${P(roomCode)}/pub/uczestnicy/${gracze[nick].uid}`] = null;
        } else {
            updates[`${P(roomCode)}/pub/gracze/${nick}/stan`] = STAN.ZYWY;
        }
    }

    updates[`${P(roomCode)}/pub/stan_gry`] = "lobby";
    updates[`${P(roomCode)}/pub/aktualna_faza`] = null;
    updates[`${P(roomCode)}/pub/koniec_fazy`] = null;
    updates[`${P(roomCode)}/pub/glosy`] = null;
    updates[`${P(roomCode)}/pub/wstepne`] = null;
    updates[`${P(roomCode)}/pub/ostatni_wynik`] = null;
    updates[`${P(roomCode)}/pub/zwyciezca`] = null;
    updates[`${P(roomCode)}/pub/role_koniec`] = null;
    updates[`${P(roomCode)}/pub/noc_nr`] = null;
    updates[`${P(roomCode)}/pub/tury`] = null;
    updates[`${P(roomCode)}/pub/tura`] = null;
    updates[`${P(roomCode)}/tajne`] = null; // role, tury ról, ruchy nocne i śledztwa z zakończonej gry

    return update(ref(db), updates);
}
