# Jak dodawać role, tury nocne i fazy

Gra jest zbudowana tak, żeby większość zmian było dopisaniem danych, a nie przepisywaniem kodu.

## 1. Nowa rola

1. **`js/roles.js` → `RejestrRol`**: dopisz wpis. Weź szablon drużyny (`ROLA_MIASTA` albo `ROLA_MAFII`) i nadpisz pola:
   - `nazwa`, `opis` (krótkie powitanie w ramce roli), `umiejetnosc` (pełny opis do okien "Zasady i role" i "Umiejętność"),
     opcjonalnie `cel`, jeśli różni się od celu drużyny.
   - `glosuje`: w których fazach rola ma ruch (np. `[FAZA.NOC, ...ROLA_MIASTA.glosuje]`).
   - `przyciski`: napis na przycisku (np. `{ [FAZA.NOC]: "Zablokuj" }`).
   - `tura`: klucz tury nocnej, w której rola się budzi (patrz niżej), albo `null`.
   - `akcjaNocna`: co rola robi w nocy (`"zabij"`, `"lecz"`, `"sprawdz"`) - nowa wartość wymaga obsługi w `js/night.js`.
   - `nocNieNaSiebie: true`, jeśli nie może wybrać siebie.
2. **`PULE_ROL`** w tym samym pliku: wpisz rolę do składu dla wybranej liczby graczy (brakujące miejsca wypełnią Obywatele).
3. Okno "Zasady i role" (lista ról i składy) uzupełni się samo z tych danych.

## 2. Nowa tura nocna (kolejność budzenia)

W **`js/phases.js` → `TURY`** dopisz wpis i wskaż go w roli polem `tura`:

```js
kochanek: { nazwa: "Casanova", kolejnosc: 10, czasSekundy: 25, tylkoPierwszaNoc: true,
            budzenie: "Casanova, obudź się. Wybierz swoją kochankę.", usypianie: "Casanova zasypia." },
```

- `kolejnosc`: tury idą od najmniejszej liczby (mafia 20, lekarz 30, detektyw 40 - zostawiaj odstępy).
- `czasSekundy`: **stały** czas tury. Nie skraca się po wykonaniu ruchu ani gdy rola nie żyje (żeby nic nie zdradzać).
- `tylkoPierwszaNoc: true`: tura tylko w nocy nr 1.
- Tura roli, której **nie ma w grze**, jest pomijana automatycznie, a tura roli, która **zginęła**, trwa dalej jako pusta.
- `budzenie` i `usypianie`: co mówi głos narratora (telefon Hosta). Wibracje działają bez dodatkowej konfiguracji.
- Klucze tur są dowolnym tekstem, więc **reguły bazy nie wymagają zmian** przy nowej turze.

Wspólna tura dla kilku ról (np. mafia i Boss): ustaw im ten sam klucz `tura`.

## 3. Nowa faza

W **`js/phases.js`**: dopisz klucz do `FAZA` i wpis do `FAZY_GRY` (`tytul`, `komunikat`, `czasSekundy`, `nastepna`,
`rozliczenie`, `narracja`). Jeśli faza ma własne rozliczenie, dopisz obsługę w `js/host.js` (`zmienFaze`).
Nazwy faz występują też w regułach bazy (`database.rules.json`) - nowa faza z ruchami graczy wymaga ich rozszerzenia.

## 4. Kiedy trzeba ruszyć coś więcej

| Chcesz | Dotykasz |
|---|---|
| Nowy efekt nocny (np. blokowanie, kochankowie) | `js/night.js` (rozliczenie) i ewentualnie `js/host.js` |
| Rola widząca wspólny kanał z inną (jak mafia) | `js/dane.js`, `js/main.js` (nasłuch), `js/firebase.js` i reguły bazy |
| Wiedza ukryta, którą ma zobaczyć tylko ta rola (np. lista współmafiozów) | nowy prywatny węzeł w `tajne/` w `js/firebase.js` i w regułach |
| Nowa liczba graczy | tylko `PULE_ROL` |

## 5. Po każdej zmianie

- Zmiana reguł (`database.rules.json`) wymaga ponownego **Publish** w konsoli Firebase.
- Test w grze na kilku kartach: tura po turze (przycisk "Pomiń fazę" Hosta przeskakuje turę), ruch poza swoją turą,
  rozliczenie nocy, koniec gry i powrót do lobby.
