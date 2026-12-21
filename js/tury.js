// ========================================================
// TURY.JS – harmonogram tur nocnych (czyste funkcje: bez DOM i bez Firebase).
// Noc składa się z tur (definicje w TURY, phases.js): role budzą się po kolei. Z definicji ról w grze
// ten plik układa listę tur na daną noc: pomija tury ról, których nie ma w grze, i tury "tylko pierwszej nocy".
// ========================================================
import { TURY } from "./phases.js";
import { pobierzRole } from "./roles.js";

// Klucz tury roli (np. "lekarz") albo null, gdy rola śpi całą noc
export function turaRoli(kluczRoli) {
    return pobierzRole(kluczRoli).tura || null;
}

// rolyGraczy: { nick: kluczRoli } dla WSZYSTKICH graczy (także martwych - ich tura trwa dalej jako pusta,
// żeby długość nocy nie zdradzała, kto zginął). numerNocy: 1, 2, 3...
// Zwraca listę kluczy tur w kolejności: [] gdy w grze nie ma żadnej roli z turą nocną
export function zbudujHarmonogramNocy(rolyGraczy, numerNocy) {
    const obecne = new Set();
    for (const nick in rolyGraczy || {}) {
        const tura = turaRoli(rolyGraczy[nick]);
        if (tura && TURY[tura]) obecne.add(tura);
    }

    return [...obecne]
        .filter((tura) => numerNocy === 1 || !TURY[tura].tylkoPierwszaNoc)
        .sort((a, b) => TURY[a].kolejnosc - TURY[b].kolejnosc);
}

// Następna tura po aktualnej albo null, gdy to była ostatnia (wtedy noc się kończy i Host rozlicza ruchy)
export function nastepnaTura(harmonogram, aktualna) {
    const indeks = (harmonogram || []).indexOf(aktualna);
    return indeks >= 0 && indeks + 1 < harmonogram.length ? harmonogram[indeks + 1] : null;
}

// Czas trwania tury w sekundach (stały)
export function czasTurySek(kluczTury) {
    return TURY[kluczTury]?.czasSekundy ?? 20;
}
