// ========================================================
// WIN.JS – warunki zwycięstwa (czysta funkcja: bez DOM i bez Firebase)
// ========================================================
import { STAN } from "./state.js";
import { pobierzRole } from "./roles.js";

// --- SPRAWDZANIE ZWYCIĘZCY --- //
// Dostaje obiekt graczy z bazy { nick: { rola, stan, ... } }.
// Zwraca: "miasto" (wszyscy mafiozi nie żyją), "mafia" (mafii jest TYLE SAMO lub WIĘCEJ niż reszty - remis
// np. 2 vs 2 oznacza wygraną mafii) albo null (gra trwa dalej).
export function sprawdzZwyciezce(gracze) {
    let zywaMafia = 0;
    let zywiInni = 0; // wszyscy żywi, którzy nie są z mafii (miasto i ewentualne role neutralne)

    for (const nick in gracze) {
        const g = gracze[nick];
        if (g.stan !== STAN.ZYWY) continue;           // martwych nie liczymy
        if (!g.rola || g.rola === "nieprzypisana") continue; // ktoś bez roli (dołączył po starcie gry) nie bierze udziału

        if (pobierzRole(g.rola).druzyna === "mafia") zywaMafia++;
        else zywiInni++;
    }

    if (zywaMafia === 0 && zywiInni === 0) return null; // brak graczy - nie ma kogo ogłaszać
    if (zywaMafia === 0) return "miasto";
    if (zywaMafia >= zywiInni) return "mafia"; // tyle samo lub więcej niż reszty = wygrywa mafia (remis kończy grę)
    return null;
}
