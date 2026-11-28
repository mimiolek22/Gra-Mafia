// ========================================================
// NIGHT.JS – rozliczenie nocy (czysta funkcja: bez DOM i bez Firebase)
// Wszystkie ruchy nocne dzieją się jednocześnie, a tu Host rozlicza je na końcu nocy w ustalonej kolejności:
// najpierw leczenie, potem zabójstwo mafii (zablokowane, jeśli cel jest uleczony), a śledztwa są prywatne.
// ========================================================
import { STAN } from "./state.js";
import { pobierzRole } from "./roles.js";
import { wylonOfiare } from "./votes.js";

// glosy - ZATWIERDZONE wybory z nocy { nick: cel }, gracze - obiekt graczy z bazy
// Zwraca: { ofiara: nick lub null, sledztwa: { nickDetektywa: "tekst wyniku" } }
export function rozliczNoc(glosy, gracze) {
    glosy = glosy || {};
    gracze = gracze || {};

    const glosyMafii = {};     // wybory graczy z akcją "zabij"
    const uleczeni = new Set(); // cele graczy z akcją "lecz"
    const sledztwa = {};        // wyniki graczy z akcją "sprawdz"

    for (const nick in glosy) {
        const gracz = gracze[nick];
        const cel = glosy[nick];

        // Ignorujemy ruchy martwych oraz wybory nieistniejących lub martwych celów
        if (!gracz || gracz.stan !== STAN.ZYWY) continue;
        if (!gracze[cel] || gracze[cel].stan !== STAN.ZYWY) continue;

        const akcja = pobierzRole(gracz.rola).akcjaNocna;

        if (akcja === "zabij") {
            glosyMafii[nick] = cel;
        } else if (akcja === "lecz") {
            uleczeni.add(cel);
        } else if (akcja === "sprawdz") {
            const czyMafia = pobierzRole(gracze[cel].rola).druzyna === "mafia";
            sledztwa[nick] = `${cel} — ${czyMafia ? "NALEŻY DO MAFII" : "nie jest z mafii"}`;
        }
    }

    // Mafia wybiera większością (remis = nikt); uleczony cel przeżywa
    const celMafii = wylonOfiare(glosyMafii, gracze);
    const ofiara = (celMafii && !uleczeni.has(celMafii)) ? celMafii : null;

    return { ofiara, sledztwa };
}
