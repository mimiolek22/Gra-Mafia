// ========================================================
// STATE.JS – wspólny stan aplikacji (jedno miejsce zamiast zmiennych globalnych)
// Ten plik niczego nie importuje, więc każdy inny plik może go bezpiecznie używać.
// ========================================================

// Stany gracza zapisane w bazie (wartości jak dotychczas: "zywy" / "martwy")
export const STAN = {
    ZYWY: "zywy",
    MARTWY: "martwy",
};

export const state = {
    myNick: "",              //zmienna pozwalajaca odgrzebac roll po  naszym nicku
    isHost: false,           // zapamietuje czy gracz jest Hostem (aktualizowane z bazy - Host może się zmienić w trakcie gry)
    roomCode: "",            // kod pokoju (wcześniej był czytany z napisu na ekranie, teraz trzymamy go tutaj)
    room: null,              // Przechowuje aktualny stan pokoju z bazy (m.in. głosy) - dawniej aktualneDanePokoju
    trwaZmianaFazy: false,   // Zabezpieczenie przed podwójnym przeliczeniem głosów
    ostatniKoniecFazy: null, // Znacznik końca fazy, dla której już uruchomiliśmy zegar (zegar startuje tylko gdy się zmieni)
    wylaczNasluch: null,     // Funkcja odpinająca nasłuch pokoju z bazy (wołana przy powrocie do menu)
    ekran: "login",          // Który ekran widzimy: "login", "lobby" albo "gra" (żeby wiedzieć, kiedy trzeba przełączyć widok)
    online: false,           // Czy mamy teraz połączenie z bazą (aktualizowane na bieżąco w main.js)
    onlineOd: 0,             // Od kiedy (ms) mamy połączenie - krótko po powrocie internetu nie oceniamy innych graczy
    obecnoscWGrze: false,    // Czy zgłosiliśmy już bazie, że rozłączenie w trakcie gry ma tylko oznaczyć nas jako rozłączonych
    czasSerwera: () => Date.now(), // Czas serwera w ms - main.js podmienia to na wersję z firebase.js (nie zależy od zegara telefonu)
};
