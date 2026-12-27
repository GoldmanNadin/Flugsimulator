# To-do-Liste: A320neo-Flugsimulator

**Ziel:** ein Airbus A320neo aus Pilotensicht, so realitätsnah wie möglich, auch für Leute ohne Vorwissen. Alles bleibt eine einzige HTML-Datei, die ohne Internet läuft.

**Stand:** Das Spiel läuft. 6 Lektionen, 13 Szenarien und freier Flug zwischen fünf Flughäfen sind spielbar. Aktueller Branch: `claude/busy-faraday-gkjpbs`.

Die Reihenfolge ist ein Vorschlag: oben steht, was am meisten Realismus bringt oder für spätere Punkte gebraucht wird.

## Erledigt

- [x] Foto-Cockpit, Spielablauf, Oberfläche und Ton
- [x] Autobremse bremst beim Startabbruch
- [x] Hinweise an den Schaltern ohne rohe Zahlen
- [x] Englische Warnungen mit englischer Stimme, falls vorhanden
- [x] Tasten T (Schubregelung), L (Landescheinwerfer) und V (Bremsklappen)

## 1. Beladung und Flugrechner

- [ ] Passagiere, Fracht und Treibstoff vor dem Flug wählen
- [ ] Startgeschwindigkeiten und Verbrauch danach berechnen und anzeigen
- [ ] Buchstaben und Zahlen am Flugrechner (MCDU) zum Tippen bringen
- [ ] Seite INIT: Strecke, Gewicht und Reiseflughöhe eingeben
- [ ] Seite PERF: V1, VR, V2 und FLEX-Temperatur (Start mit weniger Schub) eingeben
- [ ] Verbrauchte Treibstoffmenge ab der echten Startmenge zählen, statt ab einem festen Wert

## 2. Ablauf am Boden

- [ ] Flug an der Parkposition beginnen, wahlweise kalt und dunkel
- [ ] Pushback (Zurückschieben durch ein Schleppfahrzeug)
- [ ] Rollen zur Startbahn mit Karte oder Wegweisung
- [ ] Nach der Landung weiterrollen, statt dass der Flug beim Anhalten endet
- [ ] Parken und Triebwerke abstellen
- [ ] Checklisten für jede Flugphase mit dem Copiloten

## 3. Wetter

- [ ] Windrichtung, Windstärke und Böen im freien Flug einstellen (jetzt immer 260 Grad, 5 Knoten)
- [ ] Schnee im freien Flug auswählbar machen
- [ ] Passende Startbahn zum Wind vorschlagen

## 4. Funk und Verkehr

- [ ] Freigaben für Pushback, Rollen, Start, Höhen und Landung
- [ ] Antworten auswählen, statt nur zuzuhören
- [ ] Andere Flugzeuge in der Luft und am Boden (jetzt nur im Szenario „Zusammenstoss verhindern“)

## 5. Schalter und Systeme

- [ ] Flugsteuerungscomputer ELAC, SEC und FAC abschaltbar machen
- [ ] Direct Law (Steuerung ohne Schutzfunktionen) und mechanische Notsteuerung
- [ ] Zweiter Autopilot und EXPED-Taste
- [ ] Triebwerksenteisung mit echter Wirkung (jetzt löscht sie nur die Warnung)
- [ ] Bodenwarngerät GPWS, Evakuierung und Frachtraum-Feuerlöscher
- [ ] Taste T.O CONFIG prüft die Startbereitschaft

## 6. Welt und Ansicht

- [ ] Aussenansicht
- [ ] Weitere Flughäfen (Auswahl offen; die Datei wird dadurch grösser)

## Kleinigkeit

- [ ] Anzeige oben rechts auf Knoten und Fuss voreinstellen, passend zu den Lektionen (jetzt km/h und Meter)

## Bei jedem Punkt

1. `npm test` und `node tools/fluege.mjs` müssen fehlerfrei laufen.
2. `npm run build` ausführen, damit `dist/index.html` aktuell ist.
3. Punkt hier abhaken und den Stand hochladen.

## Regeln

- **Kosten:** Nichts ausgeben ohne Rückfrage. Von höchstens 50 Higgsfield-Credits sind rund 13 verbraucht.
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
