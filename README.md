# Inspektor Środowiska – wersja developerska

🌐 **Opis, zrzuty ekranu i wskazówki dla nauczycieli:** [Inspektor Środowiska na CappySoft.pl](https://cappysoft.pl/2026/11/08/inspektor-srodowiska/)

Edukacyjna gra detektywistyczna (chemia + ochrona środowiska, klasa 8 i liceum) dla 3–5 graczy przy jednym komputerze albo na własnych telefonach. Działa w przeglądarce, bez backendu, bez builda i bez zależności npm.

© 2026 CappySoft.pl

## Uruchomienie

- **Najprościej:** otwórz `index.html` w przeglądarce (działa też z `file://`).
- **Z serwerem lokalnym** (wygodniej przy edycji):
  ```bash
  npx serve .          # albo
  python3 -m http.server 8000
  ```

## Własne telefony

W ustawieniach gry wybierz **Urządzenia → Własne telefony**, otwórz pokój i pokaż kod QR.

- Na wspólnym ekranie zostaje mapa, tura i dziennik zespołu. Karty, notatnik, dowody i wyniki badań są tylko na telefonach, więc nikt nie odwraca wzroku i nie ma zasłony między turami.
- Poza swoją turą można czytać dowody i uzupełniać notatnik.
- Jednym inspektorem może grać kilka osób, więc w grę zagra cała klasa podzielona na 3–5 zespołów. Każdy telefon ma własny notatnik.
- Ruch wykonuje telefon osoby, która ma turę. Osoba prowadząca może pominąć turę, gdy ktoś straci połączenie.
- Na telefonie widać jedną część naraz. Dolny pasek przełącza: Ruch, Notatnik, Dowody, Karty, Mapa.
- Na końcu każdy telefon pisze własny raport inspektora.
- Telefon nie dostaje rozwiązania ani cudzych kart, dopóki trwa sprawa. Bez kont i nazwisk, z losowymi pseudonimami.
- Po odświeżeniu strony gra i telefony wracają do pokoju. Po zamknięciu pokoju można grać dalej przy jednym komputerze.
- Pokój potrzebuje internetu. Gra przy jednym komputerze działa bez niego i niczego nie wysyła.

Kod: `js/room.js` (telefony pokazują te same widoki co gra przy komputerze, a ich ruchy sprawdza i wykonuje wspólny ekran), `css/room.css`, połączenie: `js/core/kapi-room.js` (kopia modułu CappyRoom, nie zmieniać tutaj).

## Testy

`node tools/room-test.js` (Chrome lub Edge, bez internetu). Części osobno: `solo`, `tura`, `sprawa`, `powrot`.

## Struktura

```
inspektor-srodowiska/
├── index.html              # szkielet strony + kolejność ładowania CSS/JS
├── css/
│   ├── base.css            # reset, typografia, fokus
│   ├── tokens.css          # zmienne kolorów i fontów, motyw ciemny
│   ├── layout.css          # pasek górny, przyciski, siatka mapa | panel
│   ├── components.css      # gracze, tura, kostka, wyniki, notatnik, dowody, karty, dziennik
│   └── overlays.css        # okna nakładek, tabele, banery, stopka
└── js/
    ├── core/
    │   ├── i18n.js         # LANG, THEME, T(), tr(), both(), plPL()
    │   ├── utils.js        # $, esc, rnd/pick/shuffle, KEY zapisu
    │   ├── state.js        # globalny stan S (gra) i UI (interfejs)
    │   └── persistence.js  # licznik czasu + zapis do localStorage
    ├── data/
    │   ├── world.js        # substancje, zakłady, drogi zrzutu, węzły i drogi na mapie
    │   ├── chemistry.js    # odczynniki, dowody do oskarżenia, równania reakcji
    │   ├── texts.js        # skutki, zalecenia, objawy w zeznaniach, rady chemika
    │   └── cards.js        # karty gry, kolory graczy
    ├── game/
    │   ├── generator.js    # losowanie sprawy, talie dokumentów, wydarzenia, newGame()
    │   ├── simulation.js   # stężenia w punktach, obserwacje testów, zasięg ruchu
    │   ├── turn.js         # rzut kostką, ruch, kolejne tury, wydarzenia rund
    │   ├── actions.js      # test, dokumenty, laboratorium, konfrontacja
    │   └── resolution.js   # oskarżenie i koniec gry
    ├── render/
    │   ├── map.js          # mapa SVG (warstwa statyczna + dynamiczna)
    │   ├── ui.js           # główny widok i panel boczny
    │   └── overlays.js     # setup, kurtyna, zasady, ściąga, oskarżenie, panel prowadzącego, raport
    ├── events/
    │   └── handlers.js     # klik → akcja (bindTop/bindMap/bindSide/bindOv, handleA, handleO)
    ├── room.js             # gra na własnych telefonach
    └── main.js             # start aplikacji
```

## Jak to działa

- **Skrypty klasyczne, nie moduły ES.** Wszystkie pliki JS dzielą jeden zakres globalny, więc **kolejność `<script>` w `index.html` ma znaczenie**: dane → narzędzia → stan → logika → render → zdarzenia → start. Nowy plik dodaj w odpowiednim miejscu tej listy. (Moduły ES nie działałyby po otwarciu z `file://`).
- **Render = przebudowa HTML.** Każda zmiana stanu kończy się wywołaniem `render()` (widok główny) lub `renderOv()` (nakładka), które generują HTML z template stringów, a potem `bind*()` podpina zdarzenia. Przyciski używają atrybutów `data-a` (widok) i `data-o` (nakładki) obsługiwanych w `handleA` / `handleO`.
- **Stan:** `S` – cała rozgrywka (zapisywana w `localStorage` pod kluczem `inspektor-srodowiska-v2`); `UI` – zakładka, nakładka, ustawienia przed grą. Zmieniając kształt `S`, podnieś wersję `S.v` i klucz `KEY`, żeby stare zapisy się nie wczytały.
- **Dwujęzyczność (PL/EN):**
  - `T('tekst pl','text en')` – tekst w bieżącym języku,
  - `tr(['pl','en'])` – to samo dla danych zapisanych jako tablica,
  - `both(fn)` – generuje tekst **jednocześnie w obu językach z tym samym ziarnem losowości** (dzięki temu zmiana języka w trakcie gry nie zmienia treści dowodów). Wszystko, co trafia do `S` (dziennik, dowody, talie), powinno przechodzić przez `both()`.
- **Motyw:** kolory wyłącznie przez zmienne CSS z `tokens.css`; motyw ciemny definiowany dwa razy (systemowy i `[data-theme="dark"]`).

## Typowe zmiany

| Chcę… | Gdzie |
|---|---|
| zmienić kolory / fonty | `css/tokens.css` |
| dodać substancję | `SUB` w `data/world.js` → `subs` w zakładzie → obserwacje w `observe()` (`game/simulation.js`) → `JUST`, `EQ` (`data/chemistry.js`) → `EFFECT`, `SYMPT` (`data/texts.js`) |
| dodać odczynnik | `REAG` w `data/chemistry.js` + nowy `case` w `observe()` + wiersz w `cheatHTML()` (`render/overlays.js`) |
| dodać zakład | `PLANT` (`data/world.js`), węzeł w `NODES`, drogi w `ROADS`, `RECO` (`data/texts.js`) |
| zmienić mapę | `NODES`, `ROUTES.geo`, `ROADS` (`data/world.js`), rysunek terenu w `staticMap()` (`render/map.js`) |
| dodać wydarzenie rundy | `genEvents()` w `game/generator.js`; efekt mechaniczny przez `modOn('id')` |
| zmienić treść zasad | `rulesHTML()` w `render/overlays.js` (osobno PL i EN) |

## Uwagi

- `main.js` obsługuje opcjonalne `window.claude.hot` (hot reload w środowisku Claude). Poza nim kod po prostu wywołuje `start({})` – można to bezpiecznie usunąć.
- Fonty ładowane z Google Fonts; offline przeglądarka użyje fontów zapasowych.
- Gra jest przeznaczona do pracy z uczniami – nie zbiera żadnych danych osobowych. Imiona graczy i notatki zostają tylko w `localStorage` danej przeglądarki.

## Program na Windows, macOS i Linux

Gotowe wersje, które działają bez internetu i przeglądarki, są w [wydaniach](https://github.com/thecappiestsoft/Inspektor-Srodowiska/releases/latest). Nie mają płatnego podpisu, więc przy pierwszym uruchomieniu system pokaże ostrzeżenie.

Buduje je GitHub Actions z folderu [`desktop/`](desktop): podnieś wersję w `desktop/package.json`, scal zmianę i dodaj tag z tym samym numerem, np. `v1.0.1`. Paczki trafią do szkicu wydania.
