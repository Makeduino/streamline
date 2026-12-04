<a href="https://makeduino.github.io/datenflusswerkstatt">Datenfluss Werkstatt Web</a>
<p>Vielen Dank an
<a href="https://www.github.com/Makeduino">@Makeduino</a> 
für die Mitarbeit.
</p>

# Datenfluss-Werkstatt

Eine Web-App, mit der sich Formeln und Berechnungen als **Datenflussdiagramm** zusammenklicken lassen – mit den Funktionsnamen und der Syntax von LibreOffice Calc (deutsch). Läuft komplett im Browser, ohne Build-Schritt und ohne Abhängigkeiten.

## Funktionen

- **Diagramm-Editor:** Bausteine aus der Palette anklicken oder per Drag & Drop ins Diagramm ziehen, Ausgänge mit Eingängen verbinden, Bausteine verschieben, Zoomen und Verschieben der Zeichenfläche (Mausrad, Ziehen, auf Touchgeräten Pinch-Zoom).
- **Live-Auswertung:** Jeder Baustein zeigt sofort sein Ergebnis; Fehler (`#DIV/0!`, `#WERT!` …) werden farbig markiert.
- **Funktionsbibliothek** mit deutschen Calc-Namen: Rechnen, Mathematik, Vergleich, Logik, Text, Datum und Suche (z. B. `SUMME`, `RUNDEN`, `WENN`, `SVERWEIS`, `LINKS`, `DATUM`).
- **Tabelle:** Kleine Tabellenkalkulation (A–Z, 50 Zeilen) mit Formeln (`=SUMME(A1:A3)`), Zellbezüge und Bereiche lassen sich als Bausteine ins Diagramm übernehmen.
- **Term ⇄ Diagramm:** Formeln wie `=WENN(A1>=50;"ja";"nein")` in ein Diagramm umwandeln; das Diagramm zeigt außerdem seine Termdarstellung.
- **Eigene Funktionen:** Ein Diagramm als Funktion speichern (Eingaben = Parameter, Ausgabe = Rückgabewert) und in anderen Diagrammen verwenden – auch rekursiv.
- **Datenfluss-Animation:** Kleine Punkte fahren in zeitlich sinnvoller Reihenfolge über die Linien und zeigen den gerade transportierten Wert. Die Geschwindigkeit lässt sich per Regler anpassen.
- **Projektverwaltung:** Rückgängig/Wiederholen, automatisches Speichern im Browser, Speichern/Importieren als Datenfluss-Datei, Tabellenimport aus XLSX und CSV/TSV, Beispiele.
- **Farbschemas:** Hell oder dunkel mit blauen, violetten oder türkisen Akzenten.
- **Toolbar:** Einheitliche Dropdowns für Projekte, Beispiele, Import und Darstellung. Undo/Redo bleiben links; ab dem Dropdown **Design** ist der Steuerungsbereich rechtsbündig angeordnet und bricht bei schmalen Fenstern um.

Der Tabellenimport verarbeitet XLSX-Dateien lokal im Browser und benötigt keine Microsoft-Software oder zusätzliche Bibliothek. Unterstützte Excel-Formeln werden in Datenfluss-Bausteine übersetzt; nicht unterstützte Formeln bleiben mit ihrem gespeicherten Ergebnis in der Tabelle. Jeder Dateiimport öffnet ein neues Projekt. Das bisherige Projekt bleibt im Dropdown **Projekte** erhalten und kann von dort wieder geöffnet werden. Excel ist eine Marke der Microsoft Corporation; dieses unabhängige Projekt ist weder mit Microsoft verbunden noch von Microsoft unterstützt. CSV- und TSV-Dateien werden ebenfalls lokal eingelesen. Der Import übernimmt höchstens 26 Spalten und 50 Zeilen; beim XLSX-Import wird das erste Tabellenblatt verwendet.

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
