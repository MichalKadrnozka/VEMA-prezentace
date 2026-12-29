# Vema prezentér

Aplikace pro sestavení obchodní prezentace na míru z knihovny obsahu Vema. Z jedné konfigurace vytvoří upravitelný PowerPoint nebo namluvené video.

## Co můžete vytvořit

- V záložce **Nabídka** vyplňte zákazníka, obchodníka a datum vystavení. Pole **Platnost nabídky do** přijímá konkrétní datum nebo zkratku pro 14, 30 či 60 dní od vystavení. Zadané datum se objeví na titulním snímku a v souhrnu. Zde také volíte sady referencí v pořadí kliknutí.
- V **Modulech** vyhledejte funkci, vyberte modul nebo pomocí šipky vedle jeho názvu otevřete jednotlivé části. Částečný výběr označuje pomlčka.
- Na kartě **Struktura** seřaďte moduly přetažením za úchyt nebo volbou pozice po kliknutí na úchyt, zapněte nebo vypněte úvod, přehled, souhrn a závěr. Můžete přidat poznámku a odkaz na kalkulaci. Export se otevírá jako pravý sloupec přímo v generátoru.
- Vedle editoru je živý náhled. Na telefonu ho otevřete dole. Snímky procházíte šipkami vlevo a vpravo, případně klávesami Page Up a Page Down. Home a End přeskočí na začátek a konec. Esc zavře zvětšený náhled nebo dialog.
- Přes **Exportovat** stáhněte upravitelný PowerPoint 16:9 s poznámkami řečníka nebo vytvořte MP4 s českým komentářem či bez hlasu.
- Administrátor upravuje moduly, odrážky, komentáře, reference a kontakty v **Knihovně obsahu**. Tlačítko **Uložit** zveřejní změny všem uživatelům aplikace.

Delší seznamy odrážek a dalších opakovaných položek se rozdělí do navazujících slidů. Jejich obsah se tak neztratí při exportu.

## Katalog Seyfor Vema v1.4

Roční obrat 248 mil. Kč pochází ze snímku 5 dodané prezentace Seyfor Vema v1.4. Předloha neuvádí rok. Rozhraní používá barvy loga Vemy. Náhled, PPTX a video používají původní paletu prezentace Seyfor Vema v1.4.

Knihovna obsahuje 24 aktivních témat podle snímků 12 až 51. Plánování směn a nepřítomnosti jsou samostatné moduly. Osm starších témat bez vlastní kapitoly zůstává v administraci vypnutých. Číslo v editoru odkazuje na původní snímek.

Čtyři části Mezd jsou pracovní rozdělení snímků 12 až 14. Třetí snímek jsme tematicky rozdělili na komunikaci s bankami a pojišťovnami a vazby na ostatní systémy. Personalistika má popis a ukázku podle snímků 41 a 42. Počty částí jsou nezávislé na stránkování.

V knihovně lze přidávat části a každé nastavit vlastní komentář. U každé položky zvolte odrážku, jednu ze dvou vnořených úrovní nebo odstavec. Na dlouhých stránkách se komentář rozdělí po větách. Pokud věty nestačí, navazující stránka použije vlastní text. Pod náhledem najdete komentář aktuálního snímku. Diagramy odpovídají předloze a zachovávají kontext okolních modulů. Vlastní kapitolu dostanou jen vybrané moduly.

Nastavení nabídky včetně částí, referencí a hlasu zůstává v tomto prohlížeči i po odhlášení. Na serveru se ukládají změny společné knihovny. Existující soubor v externím `DATA_DIR` se při nasazení automaticky nepřepisuje. Před případnou obnovou výchozího obsahu stáhněte stávající knihovnu přes **Knihovna obsahu → Záloha**. Obnova nahradí také kontakty a komentáře.

## Spuštění pro vývoj

Vyžaduje Node.js 20 nebo novější.

```bash
npm install
npm run dev
```

Otevřete [http://localhost:5173](http://localhost:5173). Frontend běží na portu 5173 a API na portu 8787.

Ve vývojovém režimu jsou výchozí hesla `obchodnik` a `admin`. Server je vypíše do konzole. Pro trvalé nebo veřejné nasazení nastavte vlastní hesla; výchozí hesla jsou určena jen pro lokální spuštění.

Pro sestavení a spuštění produkční verze:

```bash
npm run build
npm start
```

Produkční server poslouchá na portu 8787 nebo na portu z proměnné `PORT`.

## Účty a konfigurace

| Proměnná | Použití |
| --- | --- |
| `USER_PASSWORD` | Heslo obchodníka pro sestavení a export prezentací. |
| `ADMIN_PASSWORD` | Heslo administrátora pro správu knihovny obsahu. |
| `SESSION_SECRET` | Tajný klíč pro podepsání přihlašovací cookie. Nastavte jej pro produkci. |
| `SESSION_HOURS` | Doba platnosti přihlášení; výchozí hodnota je 12 hodin. |
| `DATA_DIR` | Umístění sdíleného souboru `content.json`; výchozí je složka `data/`. |
| `OUTPUT_DIR` | Umístění dočasných souborů při generování výstupů. |

Přihlášení používá podepsanou HttpOnly cookie. Oprávnění kontroluje server; účet obchodníka nemůže měnit obsah knihovny. Po deseti chybných pokusech z jedné IP adresy se přihlášení na 15 minut zablokuje. Ukázka konfigurace je v `.env.example`.

Knihovna obsahu je společná pro všechny uživatele jedné instance. Rozpracované údaje nabídky se ukládají jen do místního prohlížeče. `data/content.seed.json` obsahuje výchozí obsah, který může administrátor obnovit z knihovny.

## Export videa

Video se skládá z obrázků slidů, hlasového komentáře a zvukové stopy. Pro jeho vytvoření je potřeba LibreOffice, FFmpeg a Poppler (`pdftoppm`). Jejich umístění lze určit proměnnými `SOFFICE_PATH`, `FFMPEG_PATH`, `FFPROBE_PATH` a `PDFTOPPM_PATH`.

K dispozici jsou tyto hlasové služby:

- **Edge TTS** – české hlasy Vlasta a Antonín, bez API klíče.
- **ElevenLabs** – při nastavení `ELEVENLABS_API_KEY` a `ELEVENLABS_VOICES="Název:id"`.
- **Google Chirp 3 HD Premium** – české hlasy se objeví po nastavení `GOOGLE_TTS_API_KEY`; nabídku lze omezit přes `GOOGLE_TTS_VOICES`.

V dialogu **Exportovat → Video MP4** lze zvolený hlas vyzkoušet na vlastním textu do 500 znaků, bez generování celého videa. Při tvorbě MP4 se komentář odešle vybrané hlasové službě; může obsahovat i název zákazníka. PPTX hlasovou službu nepoužívá. Google API klíč patří pouze do prostředí backendu, nikdy do proměnné `VITE_*`. Podrobnosti nastavení Google Cloud a ceny jsou v [docs/hosting-and-voices.md](docs/hosting-and-voices.md).

## Nasazení

Součástí projektu je Docker image s Node.js, LibreOffice, FFmpeg a Popplerem. Na serveru připojte trvalý disk pro `DATA_DIR` a nastavte vlastní `USER_PASSWORD`, `ADMIN_PASSWORD` a `SESSION_SECRET`.

```bash
docker build -t vema-presenter .
docker run -p 8080:8080 \
  -e PORT=8080 \
  -e USER_PASSWORD='heslo-obchodnika' \
  -e ADMIN_PASSWORD='heslo-administratora' \
  -e SESSION_SECRET='dlouhy-nahodny-retezec' \
  -e DATA_DIR=/data \
  -v vema-data:/data \
  vema-presenter
```

Před veřejným nasazením použijte HTTPS. Příklady pro Caddy a nasazení na Renderu jsou v `deploy/` a `render.yaml`.

## Struktura projektu

```text
src/                  React aplikace, generátor s živým náhledem a knihovna
shared/model.js       sestavení společného modelu prezentace
shared/layout.js      sazba textu a stránkování
shared/modules.js     rozložení modulů, diagramů a ukázek
shared/text.js        společné měření a zalamování textu
server/               přihlášení, ukládání obsahu, PPTX, TTS a video
data/content.json     aktuální knihovna obsahu
data/content.seed.json výchozí obsah pro administrátorskou obnovu
public/brand/         loga
public/references/    volitelné sady referencí
public/seyfor/        grafika a ukázky převzaté z předlohy v1.4
test/deck.test.js     kontrola katalogu, přetečení, pořadí a exportu přes npm test
```
