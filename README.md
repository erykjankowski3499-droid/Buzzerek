# Buzz! ze znajomymi

Teleturniej w stylu Buzz z PS2: telewizor pokazuje pytania, a telefony są kontrolerami (czerwony buzzer + 4 kolory).
Gracze dołączają kodem pokoju albo skanując kod QR z ekranu.

Rundy: **Szybkie palce** → **Kto pierwszy, ten lepszy** → **Bitwa na torty**. Od 1 do 8 graczy.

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
2. Kliknij **Włącz dźwięk** i **Pełny ekran**.
3. Gracze skanują QR albo wchodzą na `https://twoj-adres/play` i wpisują kod.
4. Start wciska TV albo pierwszy gracz z telefonu.

Telefon, który zgaśnie albo się odświeży, wraca do gry automatycznie jako ten sam gracz.

## Uruchomienie lokalnie (bez hostingu)

```bash
npm install
npm start
```
Otwórz `http://localhost:3000/tv` na laptopie. Kod QR sam pokaże adres w sieci lokalnej, więc telefony w tym samym Wi-Fi połączą się bez problemu.

## Pytania

Są w `questions.json` – dopisuj własne w tym samym formacie (`c` to numer poprawnej odpowiedzi od 0):
```json
{"q": "Treść pytania?", "a": ["niebieska", "pomarańczowa", "zielona", "żółta"], "c": 2}
```
Jedna gra zużywa 18 pytań; pokój pamięta użyte pytania, więc kolejne gry ich nie powtarzają, dopóki starczy bazy.

## Struktura

- `server.js` – serwer (Express + Socket.IO): pokoje, zasady rund, punktacja, liczniki czasu.
- `public/tv.*` – ekran telewizora.
- `public/play.*` – kontroler na telefon.
- `public/style.css` – wspólny wygląd.

Stan gier jest w pamięci serwera – restart lub nowe wdrożenie kończy trwające gry.
