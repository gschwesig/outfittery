# Feedback-Runde 1: Bilder-Fallback, Wunschliste mit Einfügen, Erkennung

Stand: 2026-12-16. Anlass: Feedback einer Testerin (Safari auf dem Mac).

## Warum

- Bei der Testerin waren nach dem Zuklappen des MacBooks alle Bilder im Schrank kaputt (Safari-Platzhalter „?“), die Namen standen noch da. Nicht reproduzierbar beim Entwickler. Verdacht: WebKit verliert nach dem Ruhezustand den Zugriff auf Blobs aus IndexedDB oder die Verbindung zur Datenbank.
- Sie wünscht sich eine Wunschliste: Teile, die man noch kaufen will, direkt mit dem eigenen Schrank kombinieren.
- Sie wünscht sich eine automatische Erkennung beim Hochladen (Art des Teils, Farbe, Namensvorschlag) wie bei Vinted, damit das Erfassen schneller geht.
- Zusätzlich (Entwickler): Bilder aus der Zwischenablage einfügen, auch am iPhone, vor allem die „Motiv kopieren“-Sticker aus der Fotos-App.

## Ziele / Nicht-Ziele

Ziele:
1. Kaputte Bilder reparieren sich selbst, ohne dass laufende Arbeit (Editor, Hinzufügen) verloren geht.
2. Wunschliste als eigener Menüpunkt, Teile mit Produktlink, in Dress Me und im Outfit-Editor zuschaltbar, per „Gekauft“ in den Schrank.
3. Bilder per Einfügen (⌘V bzw. Knopf „Einfügen“) überall dort, wo man Bilder hinzufügt: Schrank, Wunschliste, Foto-Outfit.
4. Erkennung auf dem Gerät: Kategorie, Art des Teils, Farbe und Namensvorschlag; alles bleibt ein änderbarer Vorschlag.

Nicht-Ziele: Bild automatisch aus einem Shop-Link holen (bräuchte einen eigenen Server; später evtl. als Cloudflare Worker). Cloud-KI. Ein eigenes Datenbankfeld-Index für die Wunschliste.

Anti-Ziele: Fotos verlassen das Gerät. Die Erkennung überschreibt, was der Nutzer schon eingetippt hat. Der Fallback lädt die Seite neu und verwirft Bearbeitetes.

## Ansätze (gewählt jeweils der erste)

Erkennung:
- **A, auf dem Gerät mit Marqo-FashionSigLIP (gewählt).** In einer Studie vom 30.11.2026 ("The Photo Gap", arXiv 2611.41388) das beste von sieben Modellen auf echten Handyfotos (R@10 46,6 gegenüber 35,7 bei Marqo-FashionCLIP). Offline, kostenlos, privat. Nachteil: einmaliger Download, Speicher auf dem iPhone. Plan B: MobileCLIP2-S0 (43 MB).
- B, Cloud-KI: beste Erkennung, aber Server, Kosten, Fotos verlassen das Gerät.
- C, nur Farbe und Form: zu ungenau für die Kategorie.

Wunschliste-Bild:
- **Link-Feld plus Bild per Einfügen/Datei (gewählt).** Funktioniert bei jedem Shop, kein Server.
- Bild automatisch aus dem Link: GitHub Pages kann fremde Seiten nicht lesen (CORS), große Shops blocken Bots.

Fallback:
- **Bild einzeln neu aus der Datenbank laden (gewählt).** Repariert nur, was kaputt ist; nichts geht verloren.
- Ganze Ansicht neu rendern: würde Editor-Zustände verwerfen.

## Design

### 1. Bilder-Fallback (1.5.1, Patch, ohne Ankündigung)

- Bilder aus der Datenbank tragen ihre Herkunft: `data-src="items:12:image"` (Tabelle, id, Feld). Gesetzt von `sticker()`, `outfitThumb()`, Detailansichten im Schrank und bei Outfits, Planer.
- Ein `error`-Listener (Capture-Phase am Dokument) fängt kaputte Bilder mit `data-src` ab: Datensatz frisch lesen; schlägt das fehl, Datenbank schließen, neu öffnen, nochmal. Das Bild wird als Kopie im Arbeitsspeicher neu verknüpft (nicht mehr an IndexedDB gebunden). Höchstens ein Versuch pro Bild, damit nichts in einer Schleife hängt.
- Kommt die Seite nach mehr als 5 Minuten im Hintergrund zurück (`visibilitychange`), werden alle sichtbaren `data-src`-Bilder vorsorglich frisch aus der Datenbank verknüpft. Laufende Bearbeitung bleibt unangetastet.
- Fehler werden mit `console.warn('[bilder] …')` protokolliert, damit man es in der Safari-Konsole sieht, falls es wieder passiert.

### 2. Wunschliste und Einfügen (1.6.0, angekündigt)

Daten: `Item` bekommt `wish?: true` und `link?: string`. Kein neuer Index, keine Schema-Version (es wird im Speicher gefiltert). Backups tragen die Felder automatisch mit.

Wo Wunschteile auftauchen:
- Neuer Menüpunkt „Wunschliste“ (`#/wunschliste`) nach „Schrank“: Raster wie im Schrank, Hinzufügen über dieselbe Seite (`#/wunschliste/neu`) mit zusätzlichem Link-Feld.
- Detail: Link anklickbar („Zum Shop“), Knopf „Gekauft“ verschiebt das Teil in den Schrank (`wish` weg, Kaufdatum heute vorbelegt).
- Dress Me und Outfit-Editor: Schalter „Wunschliste einbeziehen“ (aus per Standard), Wunschteile tragen ein kleines Etikett „Wunsch“.
- Nicht im Schrank, nicht in der Statistik, nicht in der Teile-Auswahl beim Foto-Outfit. Auf der Packliste: nur wenn ein geplantes Outfit eines enthält, dann mit dem Etikett „noch kaufen“.

Einfügen (Schrank, Wunschliste, Foto-Outfit):
- `paste`-Ereignis auf dem Dokument: Bilddateien aus `clipboardData` werden hinzugefügt; Text, der wie eine URL aussieht, landet auf der Wunschliste im Link-Feld des zuletzt hinzugefügten Teils (oder als Vorbelegung für das nächste).
- Knopf „Einfügen“ (vor allem iPhone): `navigator.clipboard.read()`, nimmt den ersten Bildtyp (PNG bevorzugt, damit die Transparenz von iPhone-Motiven erhalten bleibt). Safari zeigt beim Tippen eine „Einfügen“-Blase, das ist Apples Vorgabe. Ist nichts Passendes in der Zwischenablage: freundlicher Hinweis.
- Bilder mit Transparenz werden wie bisher ohne Freistellen übernommen.

### 3. Erkennung (1.7.0, angekündigt)

- Bibliothek `@huggingface/transformers`, Modell `Marqo/marqo-fashionSigLIP`, nur der Bild-Encoder, quantisiert (die kleinste Variante, die auf den Testbildern nicht schlechter klassifiziert). Lädt beim ersten Gebrauch, wird im Service Worker in einem eigenen Cache gehalten wie das Freistell-Modell.
- Die Text-Einbettungen für die Begriffe („a photo of a blouse“ …) werden einmal mit einem Skript vorberechnet und als JSON in die App gelegt. Kein Text-Encoder auf dem Gerät.
- Begriffsliste: Art des Teils (Bluse, T-Shirt, Top, Hemd, Pullover, Strickjacke, Hoodie, Jeans, Hose, Shorts, Rock, Kleid, Jacke, Mantel, Blazer, Sneaker, Stiefel, Pumps, Sandalen, Ballerinas, Handtasche, Rucksack, Gürtel, Mütze, Schal, Sonnenbrille, Kette, Ohrringe, Ring …), jede mit Kategorie.
- Farbe: aus den Pixeln des freigestellten Bildes (nicht transparente Pixel, häufigster Farbcluster), abgebildet auf deutsche Farbnamen (Schwarz, Weiß, Grau, Beige, Braun, Rot, Rosa, Orange, Gelb, Grün, Blau, Hellblau, Dunkelblau, Lila); deutlich zwei Farben → „Bunt“ nur wenn keine dominiert.
- Vorschlag: Name „Blaue Bluse“ (Adjektiv richtig gebeugt), Kategorie vorausgewählt, darunter zwei Alternativen zum Antippen. Felder, die der Nutzer schon geändert hat, werden nie überschrieben.
- Läuft nach dem Freistellen, nacheinander, damit das iPhone nicht zwei Modelle gleichzeitig im Speicher hat. Schlägt das Laden fehl (Speicher, offline), bleibt alles wie heute.
- Abschaltbar in den Einstellungen („Teile automatisch erkennen“), an per Standard.

## Dem Bauenden überlassen

Genaue Quantisierung und Dateiauswahl des Modells, Formulierung der Prompts, Farb-Schwellenwerte, CSS-Details. Die Prüfung, ob Erkennung und Freistellen zusammen auf einem echten iPhone laufen, macht der Entwickler (steht schon auf der Liste der offenen iPhone-Tests).
