// ========================================================
// DZWIEK.JS – wibracje i głos narratora (jedyny plik dotykający tych funkcji przeglądarki).
// Co naprawdę działa (sprawdzone w dokumentacji przeglądarek):
//   - wibracje: tylko Chrome i inne przeglądarki na Blinku NA TELEFONACH Z ANDROIDEM. Na komputerze przeglądarka
//     zgłasza obsługę, ale nic nie wibruje. Firefox na Androidzie też zgłasza obsługę bez efektu, Safari (iPhone)
//     nie ma jej wcale, a przeglądarka wbudowana w aplikację (np. Messenger) wibruje tylko wtedy, gdy aplikacja
//     ma na to uprawnienie.
//   - głos: zależy od przeglądarki, systemu i zainstalowanych głosów. Przeglądarki wymagają wcześniejszego
//     dotknięcia ekranu - dlatego odblokujDzwiek() wołamy z przycisków.
// ========================================================

// Jeden wzorzec dla wszystkich: długość wibracji nie może zależeć od roli ani od tury
export const WZORCE = {
    faza: [250],
};

// Style głosu (szybkość i wysokość). Nie każdy głos obsługuje zmianę wysokości
export const STYLE_GLOSU = {
    nawigacja: { nazwa: "Nawigacja (naturalny, trochę szybszy)", rate: 1.0, pitch: 1.0 },
    narrator: { nazwa: "Narrator (spokojny)", rate: 0.9, pitch: 0.9 },
    ai: { nazwa: "Sztuczna inteligencja (niski, wolniejszy)", rate: 0.88, pitch: 0.55 },
};

const agent = () => (typeof navigator !== "undefined" ? (navigator.userAgent || "") : "");

// Co ta przeglądarka potrafi: { wibracja: bool, mowa: bool } (samo "ma funkcję", bez gwarancji, że zadziała)
export function mozliwosci() {
    return {
        wibracja: typeof navigator !== "undefined" && typeof navigator.vibrate === "function",
        mowa: typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    };
}

// W jakim środowisku działamy: komputer, Firefox na Androidzie, przeglądarka wbudowana w aplikację
export function srodowisko() {
    const ua = agent();
    const daneMobilne = typeof navigator !== "undefined" && navigator.userAgentData && typeof navigator.userAgentData.mobile === "boolean"
        ? navigator.userAgentData.mobile : null;
    const mobilny = daneMobilne !== null ? daneMobilne : /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    return {
        komputer: !mobilny,
        firefoxAndroid: /Android/i.test(ua) && /Firefox/i.test(ua),
        wbudowana: /FBAN|FBAV|FB_IAB|Messenger|Instagram|MicroMessenger|Snapchat|TikTok|Line\/|;\s*wv\)/i.test(ua),
    };
}

// --- GŁOSY --- //
const czyPolski = (g) => (g.lang || "").toLowerCase().startsWith("pl");

// Ocena głosu: lepsze są głosy "naturalne" (Edge) i Google (jak w nawigacji), potem głosy sieciowe; "compact" gorsze
function ocenGlos(g) {
    let ocena = 0;
    const nazwa = g.name || "";
    if (/natural|neural|online/i.test(nazwa)) ocena += 50;
    if (/google/i.test(nazwa)) ocena += 40;
    if (g.localService === false) ocena += 10;
    if (/compact/i.test(nazwa)) ocena -= 10;
    return ocena;
}

function polskieGlosy() {
    if (!mozliwosci().mowa) return [];
    return window.speechSynthesis.getVoices().filter(czyPolski)
        .sort((a, b) => ocenGlos(b) - ocenGlos(a) || (a.name || "").localeCompare(b.name || ""));
}

// Lista polskich głosów do wyboru w lobby: [{ name, lang }] od najlepszego
export function listaGlosowPolskich() {
    return polskieGlosy().map((g) => ({ name: g.name, lang: g.lang }));
}

export function czyJestGlosPolski() {
    return polskieGlosy().length > 0;
}

function wybierzGlos(nazwa) {
    const glosy = polskieGlosy();
    if (nazwa && nazwa !== "auto") {
        const wybrany = glosy.find((g) => g.name === nazwa);
        if (wybrany) return wybrany;
    }
    return glosy[0] || null; // "auto" = najlepszy znaleziony
}

// Opis możliwości tej przeglądarki do pokazania w lobby: { wibracje: "tekst", glos: "tekst" }
export function opisMozliwosci() {
    const m = mozliwosci();
    const s = srodowisko();
    let wibracje;
    if (!m.wibracja) wibracje = "niedostępne w tej przeglądarce (np. iPhone). Zostaje głos z telefonu Hosta.";
    else if (s.firefoxAndroid) wibracje = "Firefox na Androidzie zgłasza wibracje, ale ich nie wykonuje. Otwórz grę w Chrome.";
    else if (s.komputer) wibracje = "komputer nie ma silnika wibracji, więc nic nie poczujesz (działają w Chrome na telefonach z Androidem).";
    else if (s.wbudowana) wibracje = "przeglądarka wbudowana w aplikację (np. Messenger) często zgłasza wibracje, ale ich nie wykonuje. Otwórz grę w Chrome.";
    else wibracje = "przeglądarka obsługuje wibracje. Jeśli po teście nic nie czujesz, sprawdź ustawienia telefonu (wibracje, tryb cichy, oszczędzanie baterii).";

    let glos;
    if (!m.mowa) {
        glos = s.wbudowana
            ? "niedostępny. Przeglądarka wbudowana w aplikację (np. Messenger) często nie ma głosu - otwórz grę w Chrome lub Safari."
            : "niedostępny w tej przeglądarce.";
    } else {
        const glosy = polskieGlosy();
        glos = glosy.length > 0
            ? `dostępny (polskich głosów: ${glosy.length}, najlepszy: ${glosy[0].name}).`
            : "dostępny, ale nie wykryto polskiego głosu - doinstaluj go w ustawieniach systemu.";
    }
    return { wibracje, glos };
}

// --- WIBRACJE --- //
// Wibracja według nazwy wzorca; zwraca true, gdy przeglądarka ją przyjęła (to nie znaczy, że telefon zawibrował)
export function wibruj(nazwaWzorca) {
    if (!mozliwosci().wibracja || !WZORCE[nazwaWzorca]) return false;
    try {
        return navigator.vibrate(WZORCE[nazwaWzorca]) !== false;
    } catch (e) {
        return false;
    }
}

// --- GŁOS --- //
// Mówi tekst po polsku (kolejne wywołania ustawiają się w kolejce).
// opcje: { glos: "auto" albo nazwa głosu, styl: klucz z STYLE_GLOSU }
export function powiedz(tekst, opcje = {}) {
    if (!mozliwosci().mowa || !tekst) return false;
    try {
        const styl = STYLE_GLOSU[opcje.styl] || STYLE_GLOSU.narrator;
        const wypowiedz = new SpeechSynthesisUtterance(tekst);
        wypowiedz.lang = "pl-PL";
        wypowiedz.rate = styl.rate;
        wypowiedz.pitch = styl.pitch;
        const glos = wybierzGlos(opcje.glos);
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

// Wykonuje wynik z narracja.js według ustawień gracza: { wibracje, narrator, glos, styl }
export function wykonaj(zdarzenia, ustawienia) {
    if (ustawienia.wibracje && zdarzenia.wibracja.length > 0) wibruj("faza");
    if (ustawienia.narrator) {
        zdarzenia.glos.forEach((tekst) => powiedz(tekst, ustawienia));
    }
}
