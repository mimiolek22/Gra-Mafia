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
    isHost: false,           // zapamietuje czy gracz jest Hostem
    roomCode: "",            // kod pokoju (wcześniej był czytany z napisu na ekranie, teraz trzymamy go tutaj)
    room: null,              // Przechowuje aktualny stan pokoju z bazy (m.in. głosy) - dawniej aktualneDanePokoju
    trwaZmianaFazy: false,   // Zabezpieczenie przed podwójnym przeliczeniem głosów
    ostatniKoniecFazy: null, // Znacznik końca fazy, dla której już uruchomiliśmy zegar (zegar startuje tylko gdy się zmieni)
    wylaczNasluch: null,     // Funkcja odpinająca nasłuch pokoju z bazy (wołana przy powrocie do menu)
};
