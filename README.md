<p align="center"><img src="img/logo.png" alt="Streamline Logo" width="180"></p>

# Streamline

Eine Web-App, mit der sich Formeln und Berechnungen als **Datenflussdiagramm** zusammenklicken lassen – mit den Funktionsnamen und der Syntax von LibreOffice Calc (deutsch). Läuft komplett im Browser, ohne Build-Schritt und ohne Abhängigkeiten.

Zusammenarbeit von <a href="https://www.github.com/MayPrinting">@MayPrinting</a> und mir <a href="https://www.github.com/Makeduino">@Makeduino</a>, basierend auf <a href="https://www.github.com/Makeduino/streamline_legacy">Streamline Legacy</a> und der <a href="https://www.github.com/MayPrinting/datenflusswerkstatt">Datenflusswerkstatt von Mayprinting</a>, die zusammengeführt und ergänzt sowie verbessert wurden, um die besten Features von beiden zu erhalten.

Die Website ist über Github Pages online: <a href="https://makeduino.github.io/streamline">Streamline Web-App</a>

## Funktionen

- **Diagramm-Editor:** Bausteine aus der Palette anklicken oder per Drag & Drop ins Diagramm ziehen, Ausgänge mit Eingängen verbinden, Bausteine verschieben, Zoomen und Verschieben der Zeichenfläche (Mausrad, Ziehen, auf Touchgeräten Pinch-Zoom).
- **Live-Auswertung:** Jeder Baustein zeigt sofort sein Ergebnis; Fehler (`#DIV/0!`, `#WERT!` …) werden farbig markiert.
- **Funktionsbibliothek** mit deutschen Calc-Namen: Rechnen, Mathematik, Vergleich, Logik, Text, Datum und Suche (z. B. `SUMME`, `RUNDEN`, `WENN`, `SVERWEIS`, `LINKS`, `DATUM`).
- **Tabelle:** Kleine Tabellenkalkulation (A–Z, 50 Zeilen) mit Formeln (`=SUMME(A1:A3)`), Zellbezüge und Bereiche lassen sich als Bausteine ins Diagramm übernehmen.
- **Term ⇄ Diagramm:** Formeln wie `=WENN(A1>=50;"ja";"nein")` in ein Diagramm umwandeln; das Diagramm zeigt außerdem seine Termdarstellung.
- **Eigene Funktionen:** Ein Diagramm als Funktion speichern (Eingaben = Parameter, Ausgabe = Rückgabewert) und in anderen Diagrammen verwenden – auch rekursiv.
- **Datenfluss-Animation:** Kleine Punkte fahren in zeitlich sinnvoller Reihenfolge über die Linien und zeigen den gerade transportierten Wert. Die Geschwindigkeit lässt sich per Regler anpassen.
- **Projektverwaltung:** Rückgängig/Wiederholen, automatisches Speichern im Browser, Speichern/Öffnen als JSON-Datei, Beispiele.
- **Animation:** Schritt-für-Schritt oder fortlaufend, mit Geschwindigkeitsregler; Werte werden auf den Linien als Blasen angezeigt (abschaltbar).
- **Testaufruf** für eigene Funktionen, Ergebnis- und Term-Karten mit Kopierfunktion, Ausfüllen (↓ →) in der Tabelle.
- **Hell- und Dunkelmodus.**

## Design „DIN 66001“

Über das Dropdown **Design** in der Toolbar lässt sich zwischen dem Standarddesign und einer Darstellung nach DIN 66001 (Sinnbilder für Programmablaufpläne) umschalten. Im DIN-Design gilt:

| Baustein | Sinnbild |
| --- | --- |
| Eingabe, Ausgabe, Zellbezug, Bereich | Parallelogramm (Ein-/Ausgabe) |
| Funktion | Rechteck (Operation) |
| Eigene Funktion | Rechteck mit Doppelstrichen (Unterprogramm) |
| `WENN` | Raute (Verzweigung) mit „ja“ / „nein“ |
| Verteiler | Kreis (Übergangsstelle) |

Erzwungen werden außerdem:

- einheitliche Sinnbildgröße und Einrasten auf einem Raster,
- rechtwinklige Ablauflinien mit Pfeilspitze, Hauptrichtung von oben nach unten,
- ein Ausgang je Sinnbild (bei mehreren Verbrauchern wird automatisch ein Verteiler eingefügt),
- automatisches Ausrichten des Diagramms beim Umschalten, beim Umwandeln von Termen und bei Verstößen.

Berechnete Werte erscheinen als Kommentar (offene Klammer) neben dem Sinnbild.

> **Hinweis:** Funktionsgraphen mit mehreren Eingängen sind in der Norm nicht vorgesehen und wurden sinngemäß umgesetzt. Grenzstellen (Anfang/Ende) werden nicht automatisch ergänzt. Das Projekt erhebt keinen Anspruch auf vollständige Normkonformität.

## PDF-Export

Der Button **PDF** exportiert das aktuelle Diagramm als Vektor-PDF (A4 quer), ohne zusätzliche Bibliothek. Im DIN-Design enthält es einen Zeichnungsrahmen mit Heftrand und Schriftfeld (Benennung, Datum, Blatt); der Druck erfolgt immer schwarz auf weiß.

## Starten

Es gibt nichts zu installieren:

1. Repository klonen oder herunterladen.
2. `index.html` im Browser öffnen (oder das Verzeichnis mit einem beliebigen statischen Webserver ausliefern, z. B. `python3 -m http.server`).

```
.
├── index.html
├── css/
│   └── style.css
├── img/
│   ├── logo.png
│   └── favicon.png
└── js/
    ├── functions.js   # Funktionsbibliothek (Calc-Funktionen, deutsch)
    └── app.js         # Editor, Auswertung, DIN-Design, PDF-Export, Animation
```

## Bedienung

| Aktion | Bedienung |
| --- | --- |
| Baustein hinzufügen | In der Palette anklicken oder ins Diagramm ziehen |
| Verbinden | Vom rechten bzw. unteren Ausgangspunkt zum Eingangspunkt eines anderen Bausteins ziehen |
| Verschieben / Zoomen | Hintergrund ziehen, Mausrad oder Pinch |
| Löschen | `Entf` |
| Rückgängig / Wiederholen | `Strg+Z` / `Strg+Y` |
| Formel in der Tabelle | Zelle auswählen, in der Formelzeile mit `=` beginnen |

Formelsyntax wie in der deutschen Calc-Version: Argumente werden mit `;` getrennt, das Dezimalzeichen ist `,`, Wahrheitswerte heißen `WAHR` und `FALSCH`.

## Technik

Reines HTML, CSS und JavaScript ohne Frameworks. Der Zustand wird im `localStorage` des Browsers gesichert; das PDF wird direkt aus dem Diagrammmodell erzeugt.
