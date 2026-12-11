# Buzz! ze znajomymi

Teleturniej w stylu Buzz z PS2: telewizor pokazuje pytania, a telefony są kontrolerami (czerwony buzzer + 4 kolory).
Gracze dołączają kodem pokoju albo skanując kod QR z ekranu.

Od 1 do 10 graczy. Każdy przed grą tworzy na telefonie własną postać 3D: wybiera gotowy wzór (10 postaci) i zmienia twarz, fryzurę, czapkę, strój, kolory, posturę i sposób cieszenia się. Postać obraca się palcem, a dotknięcie odtwarza jej radość. Wygląd jest zapamiętywany w telefonie na kolejne gry, a postacie stoją przy pulpitach w studiu na ekranie TV.

## Rundy

1. **Szybkie palce** – pytanie dla wszystkich, 4 odpowiedzi. Liczy się poprawność i czas: 200–1000 pkt.
2. **Kto pierwszy, ten lepszy** – czerwony buzzer. Pytanie widać od razu w całości, a odpowiedzi pojawiają się na TV literka po literce. Kto wciśnie buzzer, zatrzymuje pisanie (i zegar) i musi odpowiedzieć z tym, co już widać. Dobrze: +500, źle: −250 i pisanie rusza dalej dla pozostałych.
3. **Tortownica** – pytanie dla wszystkich, jedna próba. Dobrze: +300. Najszybszy z dobrą odpowiedzią dostaje tort: na TV celownik przeskakuje po kolei po wszystkich graczach (także po nim samym – wtedy świeci na żółto), a rzut to wciśnięcie czerwonego przycisku na telefonie. Trafić można też siebie – wtedy przepada premia za odpowiedź i zostaje sama kara −200. Kto przez 10 s nie rzuci, rzuca tam, gdzie akurat jest celownik. Trafiony traci 200 pkt, ma krem na twarzy i przy następnym pytaniu musi najpierw zetrzeć krem palcem z ekranu telefonu.
4. **Zakłady** – najpierw tylko kategoria; każdy stawia 100/250/500/1000 pkt. Dobrze – wygrywasz stawkę, źle – ją tracisz.
5. **Złodziej** – kto pierwszy dobrze odpowie, kradnie 300 pkt wybranemu graczowi (jedna próba na pytanie). Zła odpowiedź kosztuje 150 pkt – inaczej najbardziej opłacałoby się klikać w ciemno od razu, zanim ktokolwiek zdąży przeczytać pytanie.
6. **Wielki finał** – trójka z największą liczbą punktów wspina się po drabinie (start: 2, 1 i 0 szczebel). Najszybsza dobra odpowiedź: +2, dobra: +1, zła: −1. Kto pierwszy dotrze na 10. szczebel, wygrywa. Pozostali typują na telefonach zwycięzcę – trafni dostają tytuł najlepszego kibica.

## Wdrożenie na Railway

**Z GitHuba (polecane):**
1. Wrzuć ten folder do nowego repozytorium na GitHubie.
2. W Railway: *New Project → Deploy from GitHub repo* → wybierz repozytorium. Railway sam wykryje Node i uruchomi `npm start`.
3. W usłudze: *Settings → Networking → Generate Domain*. Dostaniesz adres typu `twoja-gra.up.railway.app`.

**Albo z terminala (Railway CLI):**
```bash
npm i -g @railway/cli
railway login
railway init        # nowy projekt
railway up          # wysyła ten folder i wdraża
railway domain      # tworzy publiczny adres
```

Port ustawia Railway (zmienna `PORT`), nic nie trzeba konfigurować. Ścieżka `/health` zwraca `ok`, jeśli chcesz ustawić healthcheck.

## Jak grać

1. Na telewizorze (laptop przez HDMI, Smart TV z przeglądarką) otwórz `https://twoj-adres/tv` – pojawi się kod pokoju i QR.
2. Kliknij **Włącz dźwięk** (albo cokolwiek na ekranie TV) i **Pełny ekran**. W tle gra muzyka dopasowana do fazy gry – wyłączysz ją przyciskiem **Muzyka** w rogu.
3. Gracze skanują QR albo wchodzą na `https://twoj-adres/play` i wpisują kod.
4. Przed startem możesz ustawić grę – na TV (pod kodem pokoju) albo na telefonie pierwszego gracza (dotknij linijki „Gra: …” nad przyciskiem startu):
   - **długość**: krótka (3 pytania na rundę, finał do 12 pytań, ok. 12 min), normalna (4 pytania, ok. 14 min) albo długa (6 pytań, ok. 19 min),
   - **rundy**: każdą z sześciu można wyłączyć (przynajmniej jedna zostaje). Bez Wielkiego finału gra kończy się podium po ostatniej rundzie.
5. Start wciska TV albo pierwszy gracz z telefonu.

Telefon, który zgaśnie albo się odświeży, wraca do gry automatycznie jako ten sam gracz.

## Uruchomienie lokalnie (bez hostingu)

```bash
npm install
npm start
```
Otwórz `http://localhost:3000/tv` na laptopie. Kod QR sam pokaże adres w sieci lokalnej, więc telefony w tym samym Wi-Fi połączą się bez problemu.

## Pytania

Są w `questions.json` – dopisuj własne w tym samym formacie (`k` to kategoria pokazywana w rundzie Zakłady, `d` to trudność: 1 łatwe, 2 średnie, 3 trudne, `c` to numer poprawnej odpowiedzi od 0):
```json
{"k": "Geografia", "d": 2, "q": "Treść pytania?", "a": ["niebieska", "pomarańczowa", "zielona", "żółta"], "c": 2}
```
Kategorie (1127 pytań: 379 łatwych, 480 średnich, 268 trudnych): Geografia, Historia, Nauka, Przyroda, Sport, Kultura i sztuka, Kuchnia, Gry i technologie, Różności, Film, Piosenki, Znani ludzie, Polska, Kosmos, Ciało człowieka, Bajki i baśnie, Język polski, Wynalazki, Mitologia, Święta i tradycje, Marki, Rozrywka, Świat, Zdrowie, Popkultura. Nową kategorię tworzy się po prostu wpisując nową nazwę w `k`.

Drugi plik, `questions-polqa.json` (6202 pytania: 1969 łatwych, 2564 średnie, 1669 trudnych), powstał z bazy [PolQA](https://huggingface.co/datasets/ipipan/polqa) (otwarte pytania z teleturniejów, licencja CC BY-SA 4.0). Do każdego pytania dopisano trzy błędne odpowiedzi, kategorię i trudność. Pominięto pytania tak/nie, nieaktualne, niejednoznaczne i powtórzenia (także te, które dublowały pytania z `questions.json`), a błędy w danych poprawiono. Źródło jest w `tools/polqa/*.txt` (`kod|trudność|pytanie|poprawna|zła|zła|zła`, kody kategorii w `tools/polqa-build.py`); po zmianach plik JSON odbudowuje `python3 tools/polqa-build.py`. Serwer wczytuje oba pliki razem. Pytania z PolQA są udostępniane na tej samej licencji CC BY-SA 4.0.

Kolejność odpowiedzi serwer losuje w każdej grze (poza odpowiedziami liczbowymi, które zostają rosnąco), więc w pliku poprawna może stać na dowolnym miejscu.

Trudność rośnie z rundami: Szybkie palce to głównie łatwe pytania, Kto pierwszy – średnie, Tortownica, Zakłady i Złodziej – średnie i trudne, finał – przeważnie trudne. Ustawia to pole `diff` każdej rundy w `server.js`. Trudność widać na TV (gwiazdki obok kategorii), a w Zakładach także na telefonie przed postawieniem stawki. Pytanie bez `d` liczy się jako średnie.

Normalna gra zużywa 20 pytań w rundach 1–5 i do 20 w finale (krótka i długa – odpowiednio mniej lub więcej). Pytania nie powtarzają się między grami – także w nowym pokoju i po restarcie serwera:
- serwer pamięta, kiedy każde pytanie ostatnio padło (we wszystkich pokojach) i zapisuje to w pliku `.history.json` (inną ścieżkę ustawia zmienna `HISTORY_FILE`; na Railway plik znika przy nowym wdrożeniu, chyba że podepniesz wolumen),
- przeglądarka TV trzyma własną historię w localStorage i wysyła ją przy zakładaniu pokoju, więc pamięć zostaje nawet po wdrożeniu nowej wersji.

Losowanie bierze najpierw pytania, które jeszcze nie padły, a gdy na danym poziomie się skończą – te najdawniej użyte. Przy obecnej bazie (razem około 7300 pytań) mniej więcej 100 gier mija bez żadnej powtórki (najszybciej kończą się trudne pytania). Kategorie nie powtarzają się w sąsiednich pytaniach.

## Struktura

- `server.js` – serwer (Express + Socket.IO): pokoje, zasady rund, punktacja, liczniki czasu.
- `public/tv.*` – ekran telewizora (interfejs nad sceną).
- `public/stage.js` – scena 3D (three.js): studio, pulpity, postacie i ich animacje, drabiny finału, podium.
- `public/studio.js` – wystrój studia (podłoga, scena z żarówkami, neony, promienie; kolory zmieniają się z rundą), `public/fx.js` – efekty: iskry, dym, fale, monety, fajerwerki, konfetti.
- `public/postac.js` – konfigurowalny model postaci (opcje, palety, gotowe wzory, animacje).
- `public/look.js` – zamiana wyglądu gracza (`{p: wzór, ...zmiany}`) na pełną konfigurację postaci.
- `public/music.js` – muzyka w tle na TV, generowana na żywo (Web Audio), zmienia nastrój z fazą gry.
- `public/creator.js` – kreator postaci na telefonie (podgląd 3D, zakładki, kolory, losowanie).
- `public/play.*` – kontroler na telefon.
- `public/style.css` – wspólny wygląd.

Ekran TV potrzebuje przeglądarki z WebGL (każda współczesna przeglądarka; na starszych Smart TV lepiej podłączyć laptop). Bez WebGL gra działa dalej, tylko zamiast sceny 3D pokazuje kafelki graczy. Poświata neonów wyłącza się sama, jeśli sprzęt nie wyrabia; można ją wymusić adresem `/tv?gfx=hi` albo wyłączyć `/tv?gfx=lo`.

Stan gier jest w pamięci serwera – restart lub nowe wdrożenie kończy trwające gry.
