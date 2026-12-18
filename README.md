# schraenk

Dein digitaler Kleiderschrank als Web-App für den Mac. Alle Fotos und Daten bleiben lokal in deinem Browser.

## Funktionen
- **Einführung:** Beim ersten Start einer leeren App führt eine Tour durch die App: Sie hebt die echten Knöpfe und Menüpunkte hervor und erklärt sie direkt daneben (Schrank, Outfits, Dress Me, Planer, Reisen, Statistik, Installation als App, Backup). Über *Einstellungen → Einführung ansehen* lässt sie sich jederzeit wieder öffnen.
- **Neuigkeiten:** Nach einem größeren Update zeigt die App einmal, was neu ist, und führt dabei zu der Stelle, an der das Neue zu finden ist. Alle Änderungen stehen unter *Einstellungen → Neuigkeiten*, dort auch die Versionsnummer.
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

## Versionen
Die App folgt [Semantic Versioning](https://semver.org/lang/de/). Die Versionsnummer steht in `package.json`, die Änderungen stehen in `src/changelog.ts`. Der Build bricht ab, wenn beide nicht zusammenpassen.

| Art | Beispiel | Wann | Neuigkeiten-Fenster |
|---|---|---|---|
| Major | 2.0.0 | Grundlegend anders, z. B. ein Backup-Format, das ältere Versionen nicht lesen können | ja (`announce: true`) |
| Minor | 1.4.0 | Neue Funktionen | ja (`announce: true`) |
| Patch | 1.3.1 | Fehlerbehebungen, Feinschliff | nein, nur in den Einstellungen |

Neue Version veröffentlichen:
1. Oben in `src/changelog.ts` einen Eintrag anlegen (Texte für Nutzerinnen und Nutzer, nicht technisch). Gibt es für eine Änderung eine Stelle in der App, `route` und `target` angeben, dann zeigen die Neuigkeiten direkt dorthin. Neue Elemente bekommen dafür ein `data-tour`-Attribut.
2. `version` in `package.json` gleich setzen, `npm run build` prüft das.
3. Committen, mit `git tag vX.Y.Z` markieren, dann `git push --follow-tags`. Jeder Push auf `main` geht sofort live.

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

## Lizenz
schraenk ist freie Software unter der [GNU Affero General Public License 3.0](LICENSE) (`AGPL-3.0-or-later`). Die Freistellung nutzt [@imgly/background-removal](https://github.com/imgly/background-removal-js), das selbst unter der AGPL steht.

Beim Build entsteht `dist/THIRD_PARTY_LICENSES.txt` mit Namen, Version und Lizenztext jedes Pakets, das im Bundle landet, und den Modellen, die die App zur Laufzeit lädt. Die App verlinkt die Datei unter *Einstellungen → Über schraenk*. Kommt ein neues Modell dazu, gehört es in `MODELS` in `scripts/third-party-licenses.ts`.
