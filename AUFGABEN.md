# Aufgabenliste: A320-Flugsimulator fertig bauen

Diese Datei ist für ChatGPT (oder jede andere Person oder KI, die weiterbaut). Sie enthält das Ziel, den genauen Stand und alle offenen Aufgaben in der richtigen Reihenfolge.

**Repository:** `GoldmanNadin/Flugsimulator`, Branch `claude/ecstatic-ptolemy-4sn0yv` (nicht `main`).

## Text zum Einfügen in ChatGPT

> Du baust einen A320-Flugsimulator im Browser fertig. Lies zuerst `AUFGABEN.md` im Branch `claude/ecstatic-ptolemy-4sn0yv` des Repositorys `GoldmanNadin/Flugsimulator` ganz durch. Arbeite die Aufgaben 1 bis 12 der Reihe nach ab. Mach nach jeder Aufgabe einen Test, zeig mir ein Bild oder sag mir in einfachen Worten, was jetzt geht, und lade den Stand hoch. Antworte auf Deutsch und ohne Fachwörter. Gib kein Geld und keine Credits aus, ohne mich zu fragen.

## Ziel

- Ein Airbus A320neo, den man **selbst aus Pilotensicht fliegt**, so echt wie möglich.
- Für Leute, die **noch nie in einem Cockpit** waren: Flugschule, Erklärungen in einfachem Deutsch, Hilfe auf Knopfdruck.
- **Realistische Szenarien** (Start, Landung, Seitenwind, Nebel, Triebwerksausfall und so weiter).
- Das Cockpit soll **wie ein echtes Foto** aussehen, nicht wie billiges 3D. **Keine Person im Bild.**
- Vorlage für das Aussehen: fotorealistisches Cockpit in der Dämmerung, dunkelblaue Tafeln, bernsteinfarben leuchtende Beschriftung, echte Wolken draussen. Unten eine Leiste mit Flugplan, Legende, Stick, Cockpit, Captain, FCU, Overhead, Pedestal, −, +, 1×, Ton, Pause. Links ein Stick-Kreis, rechts Knöpfe für Parkbremse, Vollgas, Leerlauf, Räder, Klappen + und −, AP 1, Anflug, Bremse.
- Ergebnis: **eine einzige HTML-Datei**, die ohne Internet und ohne Installation läuft.

## Stand

**Das Spiel lässt sich noch nicht starten.** Es fehlen `index.html`, die Oberfläche und der Spielablauf. Die Bausteine darunter sind da.

| Baustein | Datei | Stand |
|---|---|---|
| Flugphysik, Fahrwerk, Wind | `src/plane.js`, `src/air.js`, `src/ground.js`, `src/math.js` | fertig, getestet |
| Autopilot, Route, Copilot | `src/auto.js`, `src/nav.js`, `src/geo.js`, `src/copilot.js` | fertig, getestet |
| Strom, Hydraulik, Pannen, Warnungen | `src/systems.js` | fertig, getestet |
| Landschaft, Himmel, Wolken, Flughäfen | `src/world.js`, `src/terrain.js`, `src/sky.js`, `src/clouds.js`, `src/airport.js`, `src/models.js` | fertig, im Browser angesehen |
| Bildschirme des A320 | `src/displays.js` | fertig, im Browser angesehen |
| Cockpit-Fotos | `assets/foto/*.webp`, `assets/foto/flaechen.json` | fertig, noch nicht eingebaut |
| Schalter und ihre Funktionen | `src/cockpit.js` | Funktionen fertig, Aussehen noch altes 3D |
| Erklärung zu jedem Schalter | `src/info.js` | fertig |
| Tastatur, Maus, Touch, Gamepad | `src/steuerung.js` | geschrieben, nie ausprobiert |
| Triebwerksgeräusch, Warntöne | `src/ton.js` | geschrieben, nie ausprobiert |
| 6 Lektionen, 13 Szenarien | `src/schule.js` | Texte und Regeln geschrieben, nie durchgespielt |
| Oberfläche, Ablauf, Startseite | `src/ui.js`, `src/spiel.js`, `src/main.js`, `index.html` | **fehlt** |
| Sprachansagen | `assets/ton/` | **fehlt** |

25 automatische Tests laufen fehlerfrei. `vite build` wurde noch nie ausgeführt.

```bash
npm install
npm test
npx vite
```

`probe.html`, `probe2.html` und `probe3.html` sind Prüfseiten: Welt, Welt mit Cockpit, nur Cockpit. `probe2.html` zeigt, wie alle Bausteine zusammengesteckt werden.

## Aufgaben

### Teil A: Foto-Cockpit

**1. Kleine Bildfehler beheben** (`tools/platten.py`)
- Über den Tasten CSTR, WPT, VOR.D, NDB, ARPT, FD und LS stehen noch Reste von grünem Fantasietext aus dem alten Bild. Ursache: Der korrigierte Streifen `fcu2.jpg` wird oben und unten zu knapp eingesetzt (Funktion `tafelA`, erste `feather`-Zeile, Rand 46 oben und 60 unten).
- Unter dem Schlitz des Fahrwerkshebels ist ein verwischter Fleck.
- Die ausgeschnittenen Hebel `schub.webp`, `bremse.webp` und `klappe.webp` haben ausgefranste Ränder. Sauber freistellen.
- Aufruf: `python3 tools/platten.py assets/foto/original assets/foto` (braucht numpy, scipy, Pillow).
- Fertig, wenn beim Heranzoomen keine falsche Schrift und keine Flecken mehr zu sehen sind. Ausnahme: Auf `b.webp` und unten auf der Mittelkonsole von `a.webp` ist die Schrift Fantasie. Dort den Zoom begrenzen.

**2. Neues Modul `src/foto.js`: Fotos statt 3D**
- Jedes Foto ist eine grosse Fläche vor der Kamera, fest mit dem Flugzeug verbunden. Umsehen heisst: Kamera dreht sich am selben Punkt. Zoomen heisst: kleinerer Blickwinkel. Der Bildrand darf nie sichtbar werden.
- Die Fenster sind durchsichtig. Dahinter wird die echte Landschaft aus `world.js` mit genau derselben Blickrichtung gezeichnet.
- `a.webp` = Kapitänssitz (Hauptansicht), `b.webp` = Mitte (Übersicht), `c.webp` = Decke, `d.webp` = Mittelkonsole, `l.webp` = Blick aus dem linken Seitenfenster (gespiegelt für rechts).
- Kamerawerte, Blickwinkel und der Punkt „geradeaus“ stehen in `flaechen.json`. „Geradeaus“ bei `a` (2600, 640) ist geschätzt: am Boden prüfen, ob die Pistenmitte dorthin läuft und der Horizont natürlich liegt.
- Ansichten wechseln mit kurzer Überblendung.
- Grosse Bilder auf schwachen Geräten verkleinern.

**3. Bildschirme einsetzen**
- Die Zeichenflächen aus `displays.js` (PFD, ND, EWD, SD, MCDU, ISIS, FCU, Uhr) auf die schwarzen Bildschirme legen. Die Ecken stehen in `flaechen.json`. Hell addieren, damit die Spiegelungen im Glas bleiben. Seitenverhältnis erhalten.
- Die FCU-Anzeige ist im Foto zweigeteilt (`fcuLinks`, `fcuRechts`) und muss dafür neu aufgeteilt werden. Dazu die QNH-Fenster und die drei Uhrenfenster.

**4. Schalter anklickbar machen und bewegen**
- Klickflächen für `a` stehen in `flaechen.json`. Die Namen sind die Kennungen aus `cockpit.js`; gedrückt wird mit `K.act(id, …)`.
- Für Decke und Mittelkonsole passt das 3D-Modell aus `cockpit.js` genau auf die Fotos (gleiche Kamera). Alle festen 3D-Teile weglassen und nur Trefferflächen, Leuchtfelder, Beschriftung und Bildschirme darüberlegen. Beschriftung bernsteinfarben mit leichtem Leuchten.
- Drehknöpfe: runden Ausschnitt aus dem Foto drehen. Kippschalter: „aus“ zeigt nach unten wie im Foto, „ein“ ist derselbe Ausschnitt gespiegelt. Hebel: ausgeschnittene Teile verschieben. Sidestick: Bildbereich leicht verbiegen.
- Die Beschriftung der Schubhebel-Rasten (TO GA, FLX MCT, CL, 0, REV) läge in `cockpit.js` unter den Trimmrädern. Sie gehört neben die Schlitze auf die schwarze Fläche.
- Fertig, wenn Autopilot, Klappen, Fahrwerk, Schub, Lichter und Triebwerksschalter per Klick gehen und sich sichtbar bewegen.

**5. Licht**
- Die Fotos sind Dämmerung. Am Tag heller und kühler, in der Nacht dunkel mit leuchtender Schrift. Standard-Szenarien gern bei Sonnenaufgang oder Sonnenuntergang.
- Alte 3D-Teile in `cockpit.js` danach löschen.

### Teil B: Spiel

**6. Spielablauf** (`src/spiel.js`, `src/main.js`, `index.html`)
- Laden mit Fortschrittsbalken, Szenario starten (Felder `at`, `w`, `hour`, `day`, `events` in `schule.js`), feste Rechenschritte für die Physik, Pause, 1× bis 8× Zeitraffer.
- „30 Sekunden zurückspulen“ nach einem Fehler.
- Landebewertung: Sinkrate, Abstand zur Pistenmitte, Aufsetzpunkt, Tempo.
- Absturz- und Ergebnisseite in ruhigem Ton. Pause bei Tab-Wechsel. Fortschritt im Browser speichern.

**7. Oberfläche** (`src/ui.js`)
- Startmenü: Flugschule, Szenarien, Freier Flug, Einstellungen.
- Leiste und Knöpfe wie in der Vorlage (siehe Ziel).
- Lehrerkarte mit den Schritten aus `LESSONS` und den Knöpfen „Zeig mir“ (blickt hin und markiert den Schalter) und „Copilot, mach das“.
- Beim Zeigen auf einen Schalter Name und Erklärung aus `info.js`.
- Einfache Anzeige in km/h und Metern, abschaltbar. Klick auf einen Bildschirm vergrössert ihn.
- Muss auf Computer, Tablet und Handy funktionieren.

**8. Ton einbauen und Sprache**
- `ton.js` anschliessen und anhören: Triebwerke, Wind, Warntöne.
- Sprachansagen **kostenlos** mit der eingebauten Vorlesestimme des Browsers (`speechSynthesis`, Deutsch). Alle Texte liefert `stepLines()` und `LINES` in `schule.js`. Fehlt eine Stimme, reicht der Text auf dem Bildschirm.
- Falls doch Tondateien: `assets/ton/<id>.mp3`, Warnstimmen als `gpws-<id>.mp3`.

### Teil C: Prüfen und ausliefern

**9. Alles einmal durchspielen**
- Alle 6 Lektionen und alle 13 Szenarien von Anfang bis Ende. Jede Aufgabe muss lösbar sein, jeder Text zum Bild passen.
- Einmal ganz ohne Hilfe von Hand starten, eine Runde fliegen und landen.
- Eine Person ohne Vorwissen die erste Lektion machen lassen.

**10. Leistung:** flüssig auf einem normalen Laptop (Ziel: 60 Bilder pro Sekunde), automatische Qualitätsstufe, keine Fehler in der Konsole.

**11. Bauen:** `npm run build`. Die Datei in `dist/` muss per Doppelklick ohne Internet laufen. In `vite.config.js` den Ordner `assets/foto/` als `virtual:foto` einpacken wie `geo` und `ton`, aber **ohne** den Unterordner `original` (27 MB). Die Funktion `pack` kann keine Unterordner und muss ihn überspringen.

**12. Aufräumen:** Prüfseiten `probe*.html` löschen, `README.md` mit Anleitung, Tastenliste und Quellen schreiben.

## Regeln

- **Kosten:** Nichts ausgeben ohne Rückfrage. Von höchstens 50 Higgsfield-Credits sind rund 13 verbraucht. Für diese Liste sind keine weiteren nötig.
- **Sprache:** Einfaches Deutsch, Fachwörter sofort erklären.
- **Ehrlich bleiben:** Nur fünf Flughäfen (München, Salzburg, Innsbruck, Zürich, Friedrichshafen). Startzeiten der Systeme sind verkürzt. Hinweis: „Nicht für echte Navigation“.
- **Achsen:** x = Osten, z = Süden, y = oben. Im Flugzeug: x rechts, y oben, −z vorn.
- Keine Tests abschalten, nur damit alles grün ist.

## Quellen, die genannt werden müssen

- Gelände: Terrain Tiles (AWS, Mapzen)
- Luftbilder: Sentinel-2 cloudless 2016 von EOX (CC BY 4.0, „contains modified Copernicus Sentinel data 2016“), basemap.at (CC BY 4.0), swisstopo SWISSIMAGE, Bayerische Vermessungsverwaltung DOP20 (CC BY 4.0), LGL Baden-Württemberg DOP20 (dl-de/by-2-0)
- Flughäfen: OurAirports (gemeinfrei), OpenStreetMap (ODbL)
- Nachtlichter: NASA Black Marble (gemeinfrei)
- Cockpit-Fotos: mit Higgsfield (Nano Banana 3) erzeugt, keine echten Aufnahmen
