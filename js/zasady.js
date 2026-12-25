// ========================================================
// ZASADY.JS – treść okna "Zasady i role" w lobby (same dane, bez logiki).
// Żeby zmienić lub dopisać zasady, edytujesz tylko ten plik. Opisy ról i skład ról dla liczby graczy
// okno bierze samo z roles.js (nie trzeba ich tu powtarzać).
// ========================================================
export const ZASADY = {
    wstep: "Mafia to gra o ukrytych rolach. Gracze dzielą się na Miasto i Mafię. Miasto nie wie, kto jest wrogiem, i musi go wykryć. Mafia po cichu eliminuje mieszkańców. Gra toczy się w rundach: noc, potem dzień.",
    sekcje: [
        {
            tytul: "Cel gry",
            punkty: [
                "Miasto wygrywa, gdy nie żyje żaden mafioso.",
                "Mafia wygrywa, gdy mafiozów jest tyle samo lub więcej niż pozostałych żywych graczy.",
            ],
        },
        {
            tytul: "Przebieg rundy",
            punkty: [
                "Noc: role z umiejętnościami budzą się po kolei, każda w swojej turze o stałym czasie. Tury ról, których nie ma w grze, są pomijane. Na ekranie widać tylko „Tura X z Y”, a ruch wykonasz wyłącznie w turze swojej roli. Pozostali czekają do rana.",
                "Dzień, dyskusja (5 min): rozmowa, bez głosowania.",
                "Dzień, głosowanie (60 s): każdy żywy gracz wskazuje, kto ma opuścić miasto. Odpada osoba z największą liczbą głosów, a przy remisie nikt.",
                "Po każdej fazie gra sprawdza, czy ktoś wygrał. Jeśli nie, zaczyna się kolejna noc.",
            ],
        },
        {
            tytul: "Głosowanie i ruchy nocne",
            punkty: [
                "Najpierw klikasz przycisk przy wybranym graczu (np. „Głosuj”). To wybór wstępny, który możesz zmienić albo anulować.",
                "Dopiero „Zatwierdź” zapisuje ostateczny głos. Zatwierdzonego głosu nie da się zmienić.",
                "W dzień pod nickiem gracza widać, kto na niego zagłosował. Wybory wstępne są oznaczone jako niepotwierdzone.",
                "Do wyniku liczą się tylko zatwierdzone głosy.",
            ],
        },
        {
            tytul: "Rano",
            punkty: [
                "Ruchy nocne są rozstrzygane po zakończeniu ostatniej tury. Najpierw działa ochrona, potem zabójstwo mafii.",
                "Wszyscy widzą ten sam komunikat, gdy nikt nie zginął, bez względu na to, dlaczego (mafia chybiła albo ktoś został uratowany).",
                "Prywatne wyniki (np. sprawdzenia) widzi tylko ich właściciel i tylko przez chwilę.",
            ],
        },
        {
            tytul: "Wibracje i głos narratora",
            punkty: [
                "Telefon Hosta może na głos ogłaszać zmiany („Mafia, obudź się…”). Włączasz to w lobby. Głos wychodzi tylko z jednego telefonu, żeby role nie zdradzały się przez dźwięk.",
                "Wibracje (włączasz w lobby): krótki sygnał przy zmianie fazy, dokładnie taki sam u wszystkich graczy, niezależnie od roli i tury. Dzięki temu nic nie zdradza, kto jest kim. Działają w Chrome na telefonach z Androidem, na iPhonie i komputerze ich nie ma.",
                "O tym, kto się budzi, informuje wyłącznie głos z telefonu Hosta. Kto nie usłyszy swojej tury, ten ją traci.",
            ],
        },
        {
            tytul: "Rozłączenia",
            punkty: [
                "Jeśli ktoś straci połączenie, inni zobaczą przy nim 📵. Po ok. minucie bez sygnału jego postać umiera, ale zostaje na liście.",
                "Wrócić do gry można tylko w tej samej karcie przeglądarki (np. po odświeżeniu strony). Po zamknięciu karty nie da się wrócić do trwającej gry.",
                "Jeśli Host zniknie na dłużej niż minutę, pokój zostaje zamknięty.",
            ],
        },
    ],
};
