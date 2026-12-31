# To-do-Liste: A320neo-Flugsimulator

**Ziel:** ein Airbus A320neo aus Pilotensicht, so realitätsnah wie möglich, auch für Leute ohne Vorwissen. Alles bleibt eine einzige HTML-Datei, die ohne Internet läuft.

**Stand:** Das Spiel läuft. 6 Lektionen, 13 Szenarien und ganze Flüge von Parkposition zu Parkposition zwischen acht Flughäfen sind spielbar. Offen sind nur die Punkte unter „Als Nächstes“. Aktueller Branch: `claude/busy-faraday-gkjpbs`.

## Als Nächstes

- [x] Beschriftungen im Cockpit sitzen in oder sauber über den Knöpfen
- [x] Leiste, Karten und Tasten passen auch auf kleine Fenster und Handys
- [x] Nase und Neigung bleiben nach dem Loslassen stehen, dazu „Leichte“ Steuerung
- [x] Ablesehilfe mit Wert, Ziel, Taste, Lupe und Ring an der genauen Stelle
- [x] Warnungen gross und auf Deutsch, mit Schritten und Weg zum Schalter
- [x] Neues Menü: Flugbahn, Abflugtafel, Bordkarte, Airbus-Schrift B612
- [x] Grafik: Hausfassaden, Lack mit Schmutz, Wellen, Wolken von innen, Leuchten, Feuer, Bewegungsunschärfe
- [x] Hintergrundbild im Menü durch ein fotoechtes Bild ersetzen
- [x] Bergwarnung: freie Sicht aus dem Fenster und Markierung am Berg
- [x] Umschauen im Cockpit durch Ziehen, Pfeile und Tasten statt nur über die Leiste
- [x] Freier Flug: alle wichtigen Hebel und Knöpfe bedienbar, „Zeig mir“ bei jedem Schritt
- [x] Klappenschritt vor dem Start hängt nicht mehr nach mehrmals F
- [x] Tiefere Männerstimme für dich am Funk und für deine Durchsagen
- [ ] Flug speichern und später weiterfliegen
- [x] Leben am Flughafen: Fluggastbrücke, Treppe und Bus, Tankwagen, Gepäckwagen, Verpflegung, Schlepper, Einweiser und Einsteigen
- [x] Flugzeug neu gebaut: echte Rumpfform, Cockpitscheiben um die Nase, gebogene Flügelspitzen, Triebwerke mit Tiefe
- [x] Menschliche Stimmen für Copilot, Turm, Radar, Funk und Kabine, Computerstimme für das Flugzeug
- [x] Menschliche Stimme für den Fluglehrer (148 Sätze)
- [x] Eigene Durchsagen: Text schreiben oder eigene Stimme aufnehmen, per Knopf oder automatisch abspielen
- [x] Andere Flugzeuge gewähren dir beim Rollen Vorfahrt
- [ ] Durchsagen und Geräusche in der Kabine
- [ ] Enteisen vor dem Start bei Schnee
- [x] Wegpunkt-Namen auf der Karte ohne Überlappung
- [ ] Die 14 Schalter ohne Funktion anschliessen

## Erledigt

- [x] Neue, lebendigere Stimme für den Captain George Benjamin Bradshaw
- [x] Lotsen und Kabine jederzeit rufen, beide rufen auch von selbst an
- [x] Essen und Getränke im Cockpit
- [x] Warnung „Zu schnell“ sagt genau, was hilft, und wiederholt sich nicht mehr endlos
- [x] Beim Triebwerksstart zeigt der Schritt live, was noch fehlt und wie weit der Start ist
- [x] Anzeige „Du steuerst“ oder „Autopilot fliegt“ mit genauem Zeitpunkt zum Wechseln
- [x] Alle Knöpfe drückbar, jeder zeigt eine Antwort
- [x] Landeführung: für jeden Moment eine klare Anweisung mit Knopf, auch wenn man zu hoch oder schon vorbei ist
- [x] Reiseflughöhe passt zur Strecke, der Sinkflug beginnt rechtzeitig
- [x] Flugzeuge stehen nie im Gebäude oder auf der Wiese, Beton und gelbe Leitlinie an jedem Platz
- [x] Notschub (A.FLOOR) schaltet sich mit genug Fahrt wieder ab, vorher blieb Vollgas an
- [x] Direkter Download auf GitHub mit einem Klick
- [x] Schalter und Drehknöpfe auf Konsole und Decke bewegen sich sichtbar, auch Parkbremse und MASTER
- [x] Foto-Cockpit, Spielablauf, Oberfläche und Ton
- [x] Autobremse bremst beim Startabbruch
- [x] Hinweise an den Schaltern ohne rohe Zahlen
- [x] Englische Warnungen mit eigener Computerstimme
- [x] Tasten T (Schubregelung), L (Landescheinwerfer) und V (Bremsklappen)

## 1. Beladung und Flugrechner

- [x] Passagiere, Fracht und Treibstoff vor dem Flug wählen
- [x] Startgeschwindigkeiten und Verbrauch danach berechnen und anzeigen
- [x] Buchstaben und Zahlen am Flugrechner (MCDU) zum Tippen bringen
- [x] Seite INIT: Strecke, Gewicht und Reiseflughöhe eingeben
- [x] Seite PERF: V1, VR, V2 und FLEX-Temperatur (Start mit weniger Schub) eingeben
- [x] Verbrauchte Treibstoffmenge ab der echten Startmenge zählen, statt ab einem festen Wert

## 2. Ablauf am Boden

- [x] Flug an der Parkposition beginnen, wahlweise kalt und dunkel
- [x] Pushback (Zurückschieben durch ein Schleppfahrzeug)
- [x] Rollen zur Startbahn mit Karte oder Wegweisung
- [x] Nach der Landung weiterrollen, statt dass der Flug beim Anhalten endet
- [x] Parken und Triebwerke abstellen
- [x] Checklisten für jede Flugphase mit dem Copiloten

## 3. Wetter

- [x] Windrichtung, Windstärke und Böen im freien Flug einstellen
- [x] Schnee im freien Flug auswählbar machen
- [x] Passende Startbahn zum Wind vorschlagen

## 4. Funk und Verkehr

- [x] Freigaben für Pushback, Rollen, Start, Höhen und Landung
- [x] Antworten auswählen, statt nur zuzuhören
- [x] Andere Flugzeuge in der Luft und am Boden

## 5. Schalter und Systeme

- [x] Flugsteuerungscomputer ELAC, SEC und FAC abschaltbar machen
- [x] Direct Law (Steuerung ohne Schutzfunktionen) und mechanische Notsteuerung
- [x] Zweiter Autopilot und EXPED-Taste
- [x] Triebwerksenteisung mit echter Wirkung
- [x] Bodenwarngerät GPWS, Evakuierung und Frachtraum-Feuerlöscher
- [x] Taste T.O CONFIG prüft die Startbereitschaft

## 6. Welt und Ansicht

- [x] Aussenansicht
- [x] Verkehrsflugzeuge mit Triebwerken, Fenstern und Türen
- [x] Weitere Flughäfen: Memmingen, Stuttgart und Linz (die Datei hat jetzt rund 25 MB)

## Kleinigkeit

- [x] Anzeige oben rechts auf Knoten und Fuss voreinstellen, passend zu den Lektionen

## Bewusst vereinfacht

- Funk auf Deutsch und mit fertigen Antworten, keine freie Sprache
- Abflug- und Anflugwege sind vereinfacht, keine echten Karten
- Andere Flugzeuge: bis zu sieben gleichzeitig, mit einfachen Abläufen
- Einige Nebenschalter haben keine Wirkung (zum Beispiel Flugschreiber, Sauerstoff, Frachtraumheizung). Der Hinweis am Schalter sagt das.

## Bei jedem Punkt

1. `npm test` und `node tools/fluege.mjs` und `node tools/linienflug.mjs` müssen fehlerfrei laufen.
2. `npm run build` ausführen, damit `dist/index.html` aktuell ist.
3. Punkt hier abhaken und den Stand hochladen.

## Regeln

- **Kosten:** Nichts ausgeben ohne Rückfrage. Von höchstens 50 Higgsfield-Credits sind rund 13 verbraucht.
- **Sprache:** Einfaches Deutsch, Fachwörter sofort erklären.
- **Ehrlich bleiben:** Nur acht Flughäfen (München, Salzburg, Innsbruck, Zürich, Friedrichshafen, Memmingen, Stuttgart, Linz). Startzeiten der Systeme sind verkürzt. Hinweis: „Nicht für echte Navigation“.
- **Achsen:** x = Osten, z = Süden, y = oben. Im Flugzeug: x rechts, y oben, −z vorn.
- Keine Tests abschalten, nur damit alles grün ist.

## Quellen, die genannt werden müssen

- Gelände: Terrain Tiles (AWS, Mapzen)
- Luftbilder: Sentinel-2 cloudless 2016 von EOX (CC BY 4.0, „contains modified Copernicus Sentinel data 2016“), basemap.at (CC BY 4.0), swisstopo SWISSIMAGE, Bayerische Vermessungsverwaltung DOP20 (CC BY 4.0), LGL Baden-Württemberg DOP20 (dl-de/by-2-0)
- Flughäfen: OurAirports (gemeinfrei), OpenStreetMap (ODbL)
- Nachtlichter: NASA Black Marble (gemeinfrei)
- Cockpit-Fotos: mit Higgsfield (Nano Banana 3) erzeugt, keine echten Aufnahmen
