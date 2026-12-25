// ========================================================
// SESJA.JS – zapamiętuje w tej karcie przeglądarki, w jakim pokoju i jako kto gramy.
// Dzięki temu po odświeżeniu strony (albo gdy telefon sam odrzuci kartę z pamięci) gra wraca do pokoju.
// Używamy sessionStorage (osobno dla każdej karty), więc testowanie kilku kart naraz niczego nie miesza.
// ========================================================
const KLUCZ = "mafia_sesja";

export function zapiszSesje(roomCode, nick, haslo) {
    try { sessionStorage.setItem(KLUCZ, JSON.stringify({ roomCode, nick, haslo })); } catch (e) { /* brak dostępu = trudno */ }
}

export function wczytajSesje() {
    try {
        const s = JSON.parse(sessionStorage.getItem(KLUCZ));
        return (s && s.roomCode && s.nick && s.haslo) ? s : null;
    } catch (e) {
        return null;
    }
}

export function wyczyscSesje() {
    try { sessionStorage.removeItem(KLUCZ); } catch (e) { /* j.w. */ }
}

// --- USTAWIENIA DŹWIĘKU I WIBRACJI (też tylko dla tej karty) --- //
const KLUCZ_USTAWIEN = "mafia_ustawienia";
const DOMYSLNE_USTAWIENIA = { wibracje: true, narrator: true, glos: "auto", styl: "narrator" };

export function wczytajUstawieniaDzwieku() {
    try {
        return { ...DOMYSLNE_USTAWIENIA, ...JSON.parse(sessionStorage.getItem(KLUCZ_USTAWIEN)) };
    } catch (e) {
        return { ...DOMYSLNE_USTAWIENIA };
    }
}

export function zapiszUstawieniaDzwieku(ustawienia) {
    try { sessionStorage.setItem(KLUCZ_USTAWIEN, JSON.stringify(ustawienia)); } catch (e) { /* j.w. */ }
}
