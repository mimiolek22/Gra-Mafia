// ========================================================
// DANE.JS – składa widok pokoju z kilku źródeł danych (czyste funkcje: bez DOM i bez Firebase).
// Baza dzieli dane na części o różnych uprawnieniach (patrz firebase.js), a reszta gry pracuje na jednym obiekcie
// pokoju - tak jak dawniej. Ten plik skleja je w całość:
//   widok UI    - to, co wolno widzieć TEMU graczowi (własna rola, własne ruchy; role innych dopiero na końcu gry)
//   widok pełny - tylko dla Hosta, do liczenia gry (role wszystkich, wszystkie ruchy nocne); nigdy nie jest wyświetlany
// ========================================================
import { pobierzRole } from "./roles.js";
import { FAZA } from "./phases.js";
import { czyRozlaczony } from "./polaczenia.js";

// Puste źródła danych (wypełniają je nasłuchy z main.js)
export function nowePamieci() {
    return {
        pub: null,           // dane publiczne pokoju (faza, lista graczy, głosy dzienne...)
        pulsy: {},           // sygnały życia: { uid: czas }
        mojaRola: null,      // moja rola (nie-Host)
        sekrety: null,       // wszystkie dane prywatne (tylko Host): { role, mafia, ruchy, sledztwa }
        mafia: null,         // wybory nocne mafii (tylko mafia)
        mojRuch: null,       // mój wybór nocny (lekarz, detektyw)
        mojeSledztwo: null,  // mój wynik śledztwa (detektyw)
    };
}

// Zamienia dane ruchów { nick: { wstepny, ostateczny } } na dwa słowniki { nick: cel }: zatwierdzone i wstępne
function rozbijRuchy(ruchy) {
    const glosy = {};
    const wstepne = {};
    for (const nick in ruchy || {}) {
        if (ruchy[nick]?.ostateczny) glosy[nick] = ruchy[nick].ostateczny;
        if (ruchy[nick]?.wstepny) wstepne[nick] = ruchy[nick].wstepny;
    }
    return { glosy, wstepne };
}

// ctx = { myNick, myUid, isHost }. Zwraca { ui, pelny } (pelny tylko dla Hosta, inaczej null); ui = null, gdy brak danych pokoju
export function zbudujWidoki(zrodla, ctx) {
    const { myNick, myUid, isHost } = ctx;
    const pub = zrodla.pub;
    if (!pub) return { ui: null, pelny: null };

    const sek = isHost ? (zrodla.sekrety || {}) : null;
    const graczePub = pub.gracze || {};
    const pulsy = zrodla.pulsy || {};
    const koniec = pub.stan_gry === "koniec";
    const roleKoniec = pub.role_koniec || {};
    const mojaRola = isHost ? (sek.role?.[myUid] ?? null) : (zrodla.mojaRola ?? null);

    // --- GRACZE: wspólna baza + rola (w widoku UI tylko moja, a na końcu gry wszystkich) --- //
    const gracze = {};
    const graczePelne = {};
    for (const nick of Object.keys(graczePub)) {
        const g = graczePub[nick];
        const baza = {
            uid: g.uid,
            czy_jest_hostem: Boolean(g.czy_jest_hostem),
            stan: g.stan,
            polaczony: g.polaczony,
            rozlaczony_od: g.rozlaczony_od,
            puls: pulsy[g.uid],
        };
        const rolaUI = (koniec && roleKoniec[nick]) ? roleKoniec[nick] : (nick === myNick ? mojaRola : null);
        gracze[nick] = rolaUI ? { ...baza, rola: rolaUI } : baza;
        if (isHost) graczePelne[nick] = { ...baza, rola: sek.role?.[g.uid] };
    }

    // --- GŁOSY: w dzień publiczne, w nocy z prywatnych ruchów --- //
    let glosy, wstepne, glosyPelne, wstepnePelne;
    if (pub.aktualna_faza !== FAZA.NOC) {
        glosy = pub.glosy || {};
        wstepne = pub.wstepne || {};
        glosyPelne = glosy;
        wstepnePelne = wstepne;
    } else {
        // W nocy mafia widzi wybory mafii, a pozostali tylko swój własny ruch
        const mafiaDane = isHost ? sek.mafia : zrodla.mafia;
        const mojRuch = isHost ? sek.ruchy?.[myNick] : zrodla.mojRuch;
        const dlaMnie = pobierzRole(mojaRola).akcjaNocna === "zabij" ? mafiaDane : { [myNick]: mojRuch };
        ({ glosy, wstepne } = rozbijRuchy(dlaMnie));

        if (isHost) {
            const wszystkie = rozbijRuchy({ ...(sek.mafia || {}), ...(sek.ruchy || {}) });
            glosyPelne = wszystkie.glosy;
            wstepnePelne = wszystkie.wstepne;
        }
    }

    // --- ŚLEDZTWO: widoczne tylko dla jego autora --- //
    const mojeSledztwo = isHost ? sek.sledztwa?.[myNick] : zrodla.mojeSledztwo;
    const sledztwa = mojeSledztwo ? { [myNick]: mojeSledztwo } : {};

    const wspolne = {
        stan_gry: pub.stan_gry,
        aktualna_faza: pub.aktualna_faza,
        koniec_fazy: pub.koniec_fazy,
        ostatni_wynik: pub.ostatni_wynik,
        zwyciezca: pub.zwyciezca,
        noc_nr: pub.noc_nr,
        tury: Array.isArray(pub.tury) ? pub.tury : Object.values(pub.tury || {}), // harmonogram tur tej nocy
        tura: pub.tura || null,                                                    // aktualna tura nocna
    };
    const ui = { ...wspolne, gracze, glosy, wstepne, sledztwa };
    const pelny = isHost ? { ...wspolne, gracze: graczePelne, glosy: glosyPelne, wstepne: wstepnePelne } : null;
    return { ui, pelny };
}

// Odcisk widoku: gdy się nie zmienił, nie ma sensu przerysowywać ekranu.
// Sygnały życia same nie wchodzą do odcisku - liczy się tylko to, czy ktoś PRZESTAŁ/ZACZĄŁ być oznaczony jako 📵
export function podpisWidoku(room, { myNick, isHost, teraz }) {
    const stabilnie = (o) => Object.keys(o || {}).sort().map((k) => [k, o[k]]);
    const gracze = room.gracze || {};
    const lista = Object.keys(gracze).sort().map((n) => {
        const g = gracze[n];
        return [n, g.stan, g.czy_jest_hostem, g.rola ?? null, czyRozlaczony(g, teraz)];
    });
    const sledztwo = room.sledztwa?.[myNick];
    return JSON.stringify([
        room.stan_gry, room.aktualna_faza, room.koniec_fazy ?? null, room.ostatni_wynik ?? null, room.zwyciezca ?? null, room.tura ?? null,
        lista, stabilnie(room.glosy), stabilnie(room.wstepne), sledztwo?.czas ?? null, sledztwo?.tekst ?? null, isHost,
    ]);
}
