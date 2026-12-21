# Zabezpieczenie gry – instrukcja (wariant A, darmowy plan Firebase)

Ten dokument opisuje, co zrobić w konsoli Firebase, żeby zabezpieczenia z kodu zaczęły działać.
**Sam kod strony niczego nie chroni.** Ochrona to reguły bazy (`database.rules.json`) i ustawienia w konsoli.

## Co jest chronione, a co nie

| Chronione | Nie jest chronione |
|---|---|
| Gracz nie odczyta cudzej roli, cudzych ruchów nocnych ani wyniku śledztwa detektywa | **Host widzi wszystko** (jego przeglądarka losuje role i liczy noc) |
| Gracz nie zmieni cudzych danych, własnej roli, stanu gry, fazy ani zatwierdzonego głosu | Dane widoczne dla wszystkich z hasłem: nicki, kto żyje, głosy dzienne |
| Bez hasła nie da się założyć pokoju, dołączyć ani niczego odczytać | Znajomy znający hasło może je komuś przekazać (dlatego hasło można wymienić) |
| Nie da się dołączyć do trwającej gry, ani zająć dwóch miejsc z jednej karty | Zgadnięcie hasła: ogranicza go tylko jego długość i losowość – użyj długiego |

## Krok po kroku

### 1. Włącz logowanie anonimowe
Konsola Firebase → **Authentication** → **Sign-in method** → **Anonymous** → *Enable*.
Każda karta przeglądarki dostaje własny numer gracza. Lista użytkowników anonimowych będzie z czasem rosnąć – to normalne.

### 2. Usuń stare dane
**Realtime Database** → **Data**. Jeśli jest tam stary węzeł `pokoje` (z poprzedniej wersji gry), usuń go.
Nowa gra trzyma dane pod `gry/<hasło>/…`.

### 3. Wgraj reguły
**Realtime Database** → **Rules** → zaznacz całą zawartość, wklej plik **`database.rules.json`** → **Publish**.

### 4. Ustaw hasło dostępu
**Realtime Database** → **Data** → przy głównym węźle kliknij **+** → nazwa: `hasla` → dodaj dziecko:
nazwa = **Twoje hasło**, wartość = `true`.
- Hasło: do 64 znaków, **bez** `.` `$` `#` `[` `]` `/` `\`. Najlepiej długie, np. dwa–trzy słowa i cyfry.
- Hasło działa **tylko wtedy, gdy ma wartość `true`** (typ Boolean). Ustawienie `false` albo usunięcie klucza natychmiast odcina dostęp
  (nowe odczyty i zapisy są odrzucane; już otwarte połączenia mogą jeszcze chwilę pokazywać dane do odświeżenia strony).
- Konsola Realtime Database zapisuje zmianę od razu po zatwierdzeniu (Enter albo **Add**) - nie ma osobnego przycisku zapisu.
- Możesz dodać kilka haseł naraz (np. osobne dla różnych grup). Odebranie dostępu = `false` albo usunięcie klucza.
- **Uwaga:** usunięcie hasła w trakcie gry natychmiast odcina graczy tej gry. Usuwaj je, gdy nikt nie gra.
- Hasło podajesz graczom Ty. W kodzie strony go nie ma.

### 5. Ogranicz klucz API do swojej strony
Google Cloud Console → **APIs & Services** → **Credentials** → klucz przeglądarkowy projektu →
**Application restrictions: Websites** → dodaj adres swojej strony (i `http://localhost:*/*` do testów).
Dzięki temu skopiowana strona uruchomiona na obcej domenie nie połączy się z Twoją bazą.
Jeśli logowanie anonimowe nie działa z Twojej domeny, dodaj ją w **Authentication → Settings → Authorized domains**.

### 6. (Opcjonalnie) App Check
Chroni przed zapytaniami spoza Twojej strony (np. ze skryptów).
1. Konsola Firebase → **App Check** → zarejestruj aplikację webową z dostawcą **reCAPTCHA v3** (klucz zakładasz w Google reCAPTCHA).
2. Wpisz klucz witryny w `js/config.js` w pole `appCheckSiteKey`.
3. Dopiero po sprawdzeniu, że gra działa, włącz **Enforce** dla Realtime Database.
Bez kroku 3 App Check tylko zbiera dane i niczego nie blokuje.

### 7. Monitoruj zużycie
Realtime Database → zakładka **Usage**. Darmowy plan: 100 jednoczesnych połączeń (jedna karta = jedno połączenie),
1 GB danych, 10 GB pobierania miesięcznie. Zaglądaj tam po pierwszych grach.

## Test po wdrożeniu (ważne – reguł nie mogłem sprawdzić na prawdziwym Firebase)

Najpierw w **Rules → Rules Playground** (symulator):
- Odczyt `/gry/TwojeHaslo/indeks` jako *Authenticated* → **dozwolony**.
- Odczyt `/gry/zleHaslo/indeks` jako *Authenticated* → **odrzucony**.
- Odczyt `/hasla` → **odrzucony**.
- Ustaw `hasla/TwojeHaslo` na `false` i powtórz pierwszy odczyt → **odrzucony** (po teście ustaw z powrotem `true`).
- Odczyt `/` → **odrzucony**.

Potem z prawdziwą grą, 3 karty (lub okna obok siebie):
1. Złe hasło → komunikat „Nieprawidlowe haslo!”.
2. Karta A zakłada pokój, B i C dołączają.
3. Start gry → każdy widzi **tylko swoją** rolę.
4. W konsoli przeglądarki gracza (F12 → Network → WS) nie powinno być ról innych graczy.
5. Noc: mafia wybiera, lekarz i detektyw wykonują ruchy, głosowanie dzienne, koniec gry, powrót do lobby.
6. Zamknij kartę w lobby → gracz znika. Zamknij kartę w trakcie gry → po ok. 1 minucie gracz ma 💀.
7. Zamknij wszystkie karty, odczekaj 5+ minut, zaloguj się ponownie → stary pokój powinien zniknąć z `indeks`.

Jeśli którykolwiek krok kończy się komunikatem „Zapis odrzucony” w konsoli przeglądarki (F12 → Console),
napisz mi, który to krok i co zobaczyłeś – to znaczy, że reguły trzeba poprawić.

## Powiązania kodu z regułami (nie zmieniaj jednego bez drugiego)

| W kodzie (`js/config.js`, `js/phases.js`) | W regułach |
|---|---|
| `czasNaPowrotSek: 60` | Host nieobecny > 55 s – uczestnicy mogą zamknąć pokój |
| `czasPorzuconegoPokojuMin: 5` | indeks starszy niż ~4,7 min – dowolny gracz z hasłem może usunąć pokój |
| nazwy faz `noc`, `dzien_dyskusja`, `dzien_glosowanie` | te same nazwy w regułach (kto kiedy może głosować) |
| nick maks. 64 znaki | `$nick.length <= 64` |

## Sprzątanie pokoi

- Host wychodzi albo przestaje dawać znak życia na ponad minutę → pokój znika.
- Gracz wychodzi do menu → znika z listy. Powrót do lobby po grze czyści role i wyniki.
- Wszyscy zamykają karty naraz → pokój zniknie, gdy ktokolwiek zaloguje się do gry (hasłem) po 5+ minutach.
  Czyta się wtedy tylko mały indeks pokoi, a nie same pokoje.

## Aktualizacja do wersji z turami nocnymi

Reguły zostały rozszerzone (ruch nocny wolno zapisać tylko w turze swojej roli, nowe pola `pub/tura`, `pub/tury`,
`pub/noc_nr` oraz prywatne `tajne/tura_roli`). Po wgraniu nowych plików gry **opublikuj ponownie** `database.rules.json`
(Realtime Database → Rules → wklej → Publish). Bez tego gracze nie będą mogli wykonywać ruchów nocnych.
Dodatkowy test w grze: w turze mafii lekarz i detektyw nie mają przycisków ruchu, a po zmianie tury mafia traci swoje.
