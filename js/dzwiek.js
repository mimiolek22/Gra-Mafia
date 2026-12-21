// ========================================================
// DZWIEK.JS – wibracje i głos narratora (jedyny plik dotykający tych funkcji przeglądarki).
// Co działa na telefonach (z tego, co wiadomo): wibracje - Chrome/Android i inne przeglądarki oparte na Blinku;
// Safari (iPhone/iPad) ich NIE obsługuje. Głos (Web Speech) zależy od systemu i zainstalowanego polskiego głosu.
// Obie funkcje wymagają wcześniejszego dotknięcia ekranu na tej stronie (kliknięcie "Stwórz/Dołącz/Start/Test"),
// dlatego odblokujDzwiek() wołamy z tych przycisków.
// ========================================================

// Wzorce wibracji w ms (wibruj, przerwa, wibruj...). "faza" - zmiana fazy, "twojaTura" - budzi się Twoja rola,
// "koniecTury" - Twoja tura się kończy
export const WZORCE = {
    faza: [250],
    twojaTura: [200, 100, 200, 100, 500],
    koniecTury: [120],
};

// Co ta przeglądarka potrafi: { wibracja: bool, mowa: bool }
export function mozliwosci() {
    return {
        wibracja: typeof navigator !== "undefined" && typeof navigator.vibrate === "function",
        mowa: typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    };
}

// Czy system ma polski głos (do podpowiedzi w lobby)
export function czyJestGlosPolski() {
    if (!mozliwosci().mowa) return false;
    return window.speechSynthesis.getVoices().some((g) => (g.lang || "").toLowerCase().startsWith("pl"));
}

// Wibracja według nazwy wzorca; zwraca true, gdy wysłano
export function wibruj(nazwaWzorca) {
    if (!mozliwosci().wibracja || !WZORCE[nazwaWzorca]) return false;
    try {
        return navigator.vibrate(WZORCE[nazwaWzorca]) !== false;
    } catch (e) {
        return false;
    }
}

// Mówi tekst po polsku (kolejne wywołania ustawiają się w kolejce)
export function powiedz(tekst) {
    if (!mozliwosci().mowa || !tekst) return false;
    try {
        const wypowiedz = new SpeechSynthesisUtterance(tekst);
        wypowiedz.lang = "pl-PL";
        wypowiedz.rate = 0.95;
        const glos = window.speechSynthesis.getVoices().find((g) => (g.lang || "").toLowerCase().startsWith("pl"));
        if (glos) wypowiedz.voice = glos;
        window.speechSynthesis.speak(wypowiedz);
        return true;
    } catch (e) {
        return false;
    }
}

// Odblokowanie dźwięku: wołać wprost z obsługi kliknięcia (przeglądarki wymagają dotknięcia ekranu).
// Wypowiada cichą pustą kwestię, żeby późniejsze komunikaty były już dozwolone
export function odblokujDzwiek() {
    if (!mozliwosci().mowa) return;
    try {
        const cicho = new SpeechSynthesisUtterance(" ");
        cicho.volume = 0;
        window.speechSynthesis.speak(cicho);
    } catch (e) { /* trudno */ }
}

// Wykonuje wynik z narracja.js według ustawień gracza: { wibracje: bool, narrator: bool }
export function wykonaj(zdarzenia, ustawienia) {
    if (ustawienia.wibracje && zdarzenia.wibracja.length > 0) {
        // Jedna wibracja na raz: najważniejsza (Twoja tura > koniec tury > zmiana fazy)
        const kolejnosc = ["twojaTura", "koniecTury", "faza"];
        const wybrana = kolejnosc.find((nazwa) => zdarzenia.wibracja.includes(nazwa));
        if (wybrana) wibruj(wybrana);
    }
    if (ustawienia.narrator) {
        zdarzenia.glos.forEach((tekst) => powiedz(tekst));
    }
}
