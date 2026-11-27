# 

# 

# Gra Mafia

Pomysły na póżniejsze modyfikacje (mafia 2.0)

* samodzielny wybór danych jawnych ról: okno z fajkowaniem roli które chcemy lub nie dla hosta

zad do zrobienia:

* poprawa ziałania danych kart, ukonkretnic role (kiedy, ile razy co sie dzieje )
* podział klasy rola na clasy odpowiadajace frakcjom, i role tworzyc z parametrami odpowiednimi dla frakcji.
* switch case dla kazdego przypadku liczby graczy, zero uzupełniania do danej liczby mafi i obywateli



Struktura programu po zmianach (v. alfa)

index.html      (tylko HTML)

style.css       (cały CSS + klasa .hidden)

tlo.jpeg        (zostaje obok index.html jak dotąd)

js/

&#x20; main.js       przyciski i `naZmianePokoju`, bez rysowania i bez bazy

&#x20; firebase.js   jedyny plik znający bazę i ścieżki

&#x20; state.js      wspólny stan zamiast zmiennych globalnych

&#x20; roles.js      role jako dane, pule, losowanie `przydzielRole`

&#x20; phases.js     `FAZY\_GRY` i stałe `FAZA`

&#x20; votes.js      `wylonOfiare` (czysta funkcja)

&#x20; host.js       start gry i `zmienFaze`

&#x20; ui.js         `pokazEkran`, `renderLobby`, `renderGra`, zegar, okno potwierdzenia

