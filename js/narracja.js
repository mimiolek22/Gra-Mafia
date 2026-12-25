// ========================================================
// NARRACJA.JS – co ogłosić i kiedy zawibrować przy zmianie fazy lub tury (czysta funkcja: bez przeglądarki).
// Wynik wykonuje dzwiek.js.
// ZASADA: nic z tego nie może zdradzać ról. Dlatego wibracja jest JEDNA i taka sama dla wszystkich graczy
// (tylko przy zmianie fazy), niezależnie od roli i od tego, czyja jest tura. O tym, kto się budzi, informuje wyłącznie
// głos z telefonu Hosta (jedno urządzenie mówi za wszystkich).
// ========================================================
import { FAZY_GRY, TURY } from "./phases.js";

// przedtem / teraz: { faza, tura, koniec } (faza = klucz fazy albo null, koniec = czy gra się skończyła)
// kontekst: { isHost }
// Zwraca { glos: [teksty do powiedzenia po kolei], wibracja: [nazwy wzorców] } - puste, gdy nic się nie zmieniło
export function zdarzeniaZmiany(przedtem, teraz, kontekst) {
    const wynik = { glos: [], wibracja: [] };
    if (!przedtem || !teraz) return wynik;

    const faza = teraz.faza;
    const turaZmieniona = (przedtem.tura || null) !== (teraz.tura || null);
    const fazaZmieniona = przedtem.faza !== faza || przedtem.koniec !== teraz.koniec;
    if (!fazaZmieniona && !turaZmieniona) return wynik;

    const poprzedniaTura = przedtem.tura ? TURY[przedtem.tura] : null;
    const nowaTura = teraz.tura ? TURY[teraz.tura] : null;

    // Zakończenie tury (usypianie) - przy zmianie tury lub przy wyjściu z nocy
    if (poprzedniaTura && (turaZmieniona || fazaZmieniona)) wynik.glos.push(poprzedniaTura.usypianie);

    if (fazaZmieniona) {
        if (teraz.koniec) wynik.glos.push("Koniec gry.");
        else if (FAZY_GRY[faza]?.narracja) wynik.glos.push(FAZY_GRY[faza].narracja);
        wynik.wibracja.push("faza"); // jedyna wibracja w grze: ta sama dla wszystkich, tylko przy zmianie fazy
    }

    if (nowaTura && teraz.tura !== przedtem.tura) wynik.glos.push(nowaTura.budzenie);

    if (!kontekst.isHost) wynik.glos = [];
    return wynik;
}
