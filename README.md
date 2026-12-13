# Outfittery

Dein digitaler Kleiderschrank als Web-App für den Mac. Alle Fotos und Daten bleiben lokal in deinem Browser.

## Funktionen
- **Schrank:** Kleidung, Schuhe und Accessoires hochladen (mehrere auf einmal, auch per Drag & Drop aus Fotos). Der Hintergrund wird automatisch im Browser entfernt; bereits ausgeschnittene Sticker (PNG mit Transparenz) bleiben unverändert.
- **Outfits:** Collagen frei zusammenstellen (verschieben, skalieren, drehen, spiegeln, Ebenen, Hilfslinien) oder ein Foto von dir im Outfit hochladen und die getragenen Teile verknüpfen.
- **Dress Me:** Reihen mit Oben, Unten und Schuhen mischen; mit der Pinnadel fixierst du eine Reihe. Leertaste mischt neu.
- **Planer:** Wochenansicht mit Outfit pro Tag, „Getragen“-Haken, optional Wetter (Open-Meteo, Ort in den Einstellungen).
- **Reisen:** Outfits pro Reisetag; die Packliste entsteht automatisch.
- **Statistik:** Nutzungsgrad, Schrankwert, Kosten pro Tragen, lange nicht Getragenes.
- **Backup:** In den Einstellungen als ZIP exportieren und wieder importieren. Beim Einspielen wählst du: *Zusammenführen* (fügt nur hinzu, was fehlt, ohne Doppelte) oder *Alles ersetzen*. So lassen sich auch Mac und iPhone abgleichen. Hast du länger keins gemacht (14 Tage, beim ersten Mal 7 Tage) und seitdem etwas geändert, erinnert dich die App mit einem Hinweis oben auf der Seite.

## Entwickeln
```sh
npm install
npm run dev       # http://localhost:5173
npm run build     # statischer Build in dist/
npm run preview   # Build lokal ansehen
```

## Aufs iPhone holen
1. Die App unter einer HTTPS-Adresse bereitstellen (z. B. GitHub Pages). Eine `localhost`-Adresse vom Mac erreicht das iPhone nicht.
2. Die Adresse in Safari auf dem iPhone öffnen, dann **Teilen → Zum Home-Bildschirm**.
3. Unter *Schrank → Teile hinzufügen* öffnet „Foto aufnehmen“ direkt die Kamera. Auf dem iPhone nutzt die App ein kleineres Freistell-Modell, damit Safari nicht der Speicher ausgeht.
4. Backup: *Einstellungen → Backup erstellen → In Dateien sichern*, am besten nach iCloud Drive.

Die Daten auf iPhone und Mac sind getrennt. Ein Backup lässt sich aber auf dem anderen Gerät wiederherstellen.

## Ins Dock legen (Mac)
1. Den Inhalt von `dist/` auf einen statischen Host legen (z. B. GitHub Pages) oder `npm run preview` lokal starten.
2. Die Adresse in Safari öffnen, dann **Ablage → Zum Dock hinzufügen**.
3. Die App startet danach aus Dock und Launchpad und funktioniert auch offline. Das Freistell-Modell wird beim ersten Freistellen einmalig geladen.

Wichtig: Die Daten gehören zur Adresse, unter der die App läuft. Wechselst du die Adresse (z. B. von localhost zu GitHub Pages), nimm sie per Backup mit.
