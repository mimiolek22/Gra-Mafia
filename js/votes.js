// ========================================================
// VOTES.JS – zliczanie głosów (czysta funkcja: bez DOM i bez Firebase)
// ========================================================
import { STAN } from "./state.js";

// --- ALGORYTM ZLICZAJĄCY GŁOSY (Zwraca nick ofiary lub null przy remisie) --- //
export function wylonOfiare(glosyObj, graczeObj) {
    if (!glosyObj) return null;

    const licznik = {};
    for (const glosujacy in glosyObj) {
        // Uwzględniamy tylko głosy oddane przez żywych graczy
        if (graczeObj?.[glosujacy]?.stan === STAN.ZYWY) {
            const cel = glosyObj[glosujacy];
            // Poprawka: ignorujemy głos na gracza, którego już nie ma w pokoju (np. się rozłączył),
            // żeby nie powstał "duch" bez roli w bazie
            if (!graczeObj[cel]) continue;
            licznik[cel] = (licznik[cel] || 0) + 1;
        }
    }

    let maxGlosow = 0;
    let kandydat = null;
    let remis = false;

    for (const [nick, ile] of Object.entries(licznik)) {
        if (ile > maxGlosow) {
            maxGlosow = ile;
            kandydat = nick;
            remis = false;
        } else if (ile === maxGlosow) {
            remis = true;
        }
    }

    return remis ? null : kandydat;
}
