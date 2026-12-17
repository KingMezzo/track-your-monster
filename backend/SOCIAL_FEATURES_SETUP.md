# Neue Freundesfeatures auf dem Raspberry Pi einrichten

## Monatsliga

Die Monatsliga baut auf der bestehenden Freundesfunktion und der Barcode-Prüfung auf. Vor der Veröffentlichung des Frontends die Migration `backend/pb_migrations/1797600000_monthly_league.js` auf der bestehenden PocketBase-Instanz ausführen. Anschließend `league-lib.js` und die aktualisierte `friends-lib.js` gemeinsam im vorhandenen Hook-Ordner bereitstellen. Der bestehende Endpunkt in `friends.pb.js` bleibt dort liegen. Beide neuen Collections werden mit gesperrten API-Regeln angelegt.

Für die Migration die Datei `1797600000_monthly_league.js` in den bestehenden Ordner `/mnt/ssd/track-your-monster/pb_hooks/social-migration/` hochladen. Im Arcane-Terminal des PocketBase-Containers `/bin/sh` öffnen und die folgenden drei kurzen Befehle einzeln eingeben. Sie setzen die geprüften Containerpfade `/pb/pb_hooks`, `/pb/pb_data` und `/pb/pocketbase` voraus:

```sh
cd /pb
```

```sh
cd pb_hooks/social-migration
```

```sh
../../pocketbase migrate up --dir=../../pb_data --migrationsDir=.
```

Bei einer Fehlermeldung stoppen und die Meldung prüfen. Nach Erfolg im Dashboard `league_collections` und `league_seasons` prüfen, anschließend beide Hook-Dateien bereitstellen und den Container neu starten.

Der erste Abgleich nach Aktivierung oder Gerätewechsel übernimmt den vorhandenen Sammlungsstand als Ausgangspunkt. Saison und Wertungswochen verwenden UTC. Das persönliche Saisonergebnis wird beim nächsten Abruf oder vor einer Änderung des Teilnehmerkreises festgeschrieben.

Diese Anleitung ergänzt die **bestehende** Track-your-Monster-Installation um Seltenheitsstufen, Abzeichen und die Freundesliga. Du brauchst Zugriff auf das PocketBase-Dashboard, FileBrowser und Portainer.

**Was musst du tun?** Du erstellst ein Backup, stellst eine JavaScript-Migration für PocketBase bereit und führst sie aus, ersetzt zwei Dateien und überprüfst das Ergebnis. Danach kannst du Sorten und Abzeichen im PocketBase-Dashboard bearbeiten. **Die SQL-Konsole wird dafür nicht verwendet.** Die Migration ist eine `.js`-Datei und kein SQL-Befehl; ihren Inhalt nicht in die SQL-Konsole einfügen.

**Wichtig:** Das ursprüngliche Installationsskript startet PocketBase mit `--automigrate=false` und einem schreibgeschützten Container. Deshalb reicht ein Neustart nach dem Hochladen der Migration nicht aus. Ob und wie der Migrationsordner deiner inzwischen eingerichteten Installation eingebunden ist, muss zuerst geprüft werden. Der genaue Befehl und der Weg dorthin hängen davon ab. Führe bis zu dieser Klärung keinen Migrationsbefehl aus.

Die Dateien liegen auf deinem PC im Projektordner unter `backend/`. Die Pfade unter `/mnt/ssd/track-your-monster/` gehören zum Raspberry Pi. Die Konto- und Freundesfunktion muss bereits eingerichtet sein; im Dashboard müssen unter anderem `catalog_products` und `friend_profiles` vorhanden sein.

## 1. Backup erstellen

1. Öffne das private PocketBase-Dashboard und melde dich als Administrator an.
2. Öffne **Einstellungen → Backups** und erstelle ein Backup. Warte, bis es in der Liste erscheint.
3. Lade es zusätzlich herunter oder stelle sicher, dass du auf eine vorhandene Sicherung zugreifen kannst.

## 2. Migrationsordner in Portainer prüfen

Eine Migration ist eine Datei, die PocketBase beim Start ausführt und damit die Datenbank erweitert.

1. Öffne **Portainer** und wähle deine Raspberry-Pi-Umgebung.
2. Klicke links auf **Containers** und dann auf den bestehenden PocketBase-Container von Track your Monster.
3. Suche auf der Containerseite den Abschnitt **Volumes** oder **Mounts**. Dort stehen Quellpfade auf dem Pi und Zielpfade im Container.
4. Suche nach den Einträgen für den Pi-Ordner `/mnt/ssd/track-your-monster/pb_hooks` und für die PocketBase-Daten `pb_data`. Notiere jeweils den **Zielpfad im Container**. Ein eigener Mount für `pb_migrations` ist für den unten beschriebenen Weg nicht erforderlich.
5. Wenn die Zielpfade `/pb/pb_hooks` und `/pb/pb_data` lauten, fahre mit Schritt 3 fort. Falls einer fehlt oder anders lautet, halte an und teile die angezeigten Pfade mit.

**Ergebnis dieses Schritts:** Du hast nur die Konfiguration angesehen. Du hast noch keine Datei hochgeladen, keinen SQL-Befehl ausgeführt und den Container nicht geändert.

## 3. Migration ausführen

**Dieser Schritt verwendet FileBrowser und die Konsole in Portainer.** Es ist keine SQL-Konsole und kein Windows-Terminal nötig. Die Migration wird genau einmal mit PocketBase ausgeführt. PocketBase merkt sich erfolgreich ausgeführte Migrationen.

1. Öffne **FileBrowser** und gehe zum Pi-Ordner `/mnt/ssd/track-your-monster/pb_hooks/`.
2. Erstelle darin einen neuen Ordner mit dem Namen `social-migration`.
3. Lade von deinem PC **nur diese eine Datei** in den neuen Ordner hoch: `backend/pb_migrations/1797400000_social_features.js`. Der vollständige Pfad auf dem Pi lautet danach `/mnt/ssd/track-your-monster/pb_hooks/social-migration/1797400000_social_features.js`. Lade keine älteren Migrationen in diesen Ordner.
4. Öffne in **Portainer → Containers** deinen Track-your-Monster-PocketBase-Container. Kontrolliere unter **Volumes / Mounts**, welcher Pfad **im Container** zum Pi-Ordner `/mnt/ssd/track-your-monster/pb_hooks` gehört.
5. Die nächsten Befehle gelten, wenn dieser Zielpfad genau `/pb/pb_hooks` ist und die PocketBase-Datei unter `/pb/pocketbase` liegt, wie im ursprünglichen Installationsskript. Ist der Zielpfad anders oder fehlt der Mount, **hier stoppen** und den tatsächlichen Pfad mitteilen. Die Befehle nicht auf Verdacht ausführen.
6. Klicke beim Container auf **Console**, wähle `/bin/sh` und klicke **Connect**. Führe diesen Prüfungsbefehl aus:

   ```sh
   cd /pb
   ```

   ```sh
   ls pocketbase
   ```

   ```sh
   cd pb_hooks/social-migration
   ```

   ```sh
   ls 1797400000_social_features.js
   ```

7. Wenn beide Dateien angezeigt werden und keine Fehlermeldung erscheint, führe diesen Befehl aus:

   ```sh
   ../../pocketbase migrate up --dir=../../pb_data --migrationsDir=.
   ```

   Falls der Datenpfad des laufenden Containers nicht `/pb/pb_data` ist, hier ebenfalls stoppen und den tatsächlichen Pfad mitteilen. Bei einer Fehlermeldung den Wortlaut aufbewahren und vor dem nächsten Schritt klären.
8. Schließe die Portainer-Konsole. Die Migration ist auf der Datenbank ausgeführt; ein Neustart allein hätte sie nicht ausgeführt.

Nach erfolgreicher Ausführung im Dashboard prüfen:

1. In `catalog_products` existiert das Feld `rarity`.
2. In `friend_profiles` existieren `shareAchievements` und `leagueEnabled`.
3. Die Collection `achievement_definitions` existiert und enthält drei erste Abzeichen.

Bei einem Fehler oder fehlenden Feldern stoppen und die Fehlermeldung beziehungsweise Container-Logs prüfen. Erst danach mit den Hook-Dateien weitermachen.

Die Migration legt nur die neuen Felder und die Abzeichen-Collection an. Bereits vorhandene Bootstrap-Migrationen und `friends.json` müssen dafür nicht erneut importiert werden.

## 4. Serverdateien mit FileBrowser ersetzen

1. Öffne im FileBrowser auf dem Pi den vorhandenen Ordner `/mnt/ssd/track-your-monster/pb_hooks/`.
2. Ersetze dort diese beiden Dateien durch die aktuellen Versionen aus dem Projekt:
   - `backend/pb_hooks/catalog.pb.js`
   - `backend/pb_hooks/friends-lib.js`
3. Stelle sicher, dass beide Dateien wie die bestehenden Hooks für den PocketBase-Container lesbar sind.
4. Starte den Track-your-Monster-PocketBase-Container in Portainer neu und kontrolliere die Logs. Die vorhandene `friends.pb.js` bleibt an ihrem Platz.

## 5. Seltenheit für Sorten im Dashboard einstellen

1. Öffne im Dashboard die Collection `catalog_products`.
2. Öffne eine Sorte und wähle im Feld `rarity` einen Wert aus:

| Datenbankwert | Anzeige in der App |
| --- | --- |
| `common` | Gewöhnlich, grau |
| `bombastic` | Bombastisch, grün |
| `legendary` | Toxisch legendär, goldgelb |
| leer | Nicht eingestuft |

3. Speichere den Datensatz und wiederhole das für weitere Sorten. Die Migration stuft vorhandene Sorten nicht automatisch ein.

## 6. Abzeichen im Dashboard bearbeiten oder hinzufügen

Mit der Migration `1797700000_achievement_options.js` kommen fünf optionale Felder hinzu. Die aktualisierten Dateien `friends-lib.js` und das Frontend werten sie aus:

| Feld | Einstellung |
| --- | --- |
| `catalogIds` | Katalogkennungen durch Komma oder Leerzeichen trennen. Mit `threshold = 2` und `original, mango-loco` müssen beide Sorten vorliegen. Leer bedeutet alle Sorten, die zur Regel passen. |
| `badgeTier` | Medaillenstil unabhängig von der Regel wählen. Leer übernimmt den bisherigen Stil. |
| `sortOrder` | Kleinere Zahlen erscheinen zuerst. |
| `hideUntilEarned` | Im eigenen Profil erst nach Freischaltung anzeigen. |
| `privateBadge` | Nur im eigenen Profil anzeigen, auch wenn Abzeichen mit Freunden geteilt werden. |

Öffne im Dashboard `achievement_definitions`. Du kannst vorhandene Datensätze bearbeiten oder über **New record** einen neuen anlegen:

- `slug`: eindeutige Kennung aus Kleinbuchstaben, Zahlen und Bindestrichen, zum Beispiel `drei-funde`.
- `title` und `description`: Name und Erklärung in der App.
- `symbol`: kurzes Textsymbol, zum Beispiel `★`.
- `active`: einschalten, damit das Abzeichen angezeigt und ausgewertet wird.
- `rule`: `collection_count` für die Anzahl unterschiedlicher Katalogsorten oder `rarity_count` für Sorten einer bestimmten Seltenheit.
- `rarity`: bei `rarity_count` die gewünschte Stufe auswählen; bei `collection_count` leer lassen.
- `threshold`: benötigte Anzahl, zum Beispiel `3`.

Beispiel: Für ein Abzeichen bei drei bombastischen Sorten `rule = rarity_count`, `rarity = bombastic` und `threshold = 3` setzen. Speichern und das Profil in der App neu laden. Neue Abzeichen mit diesen beiden Regeltypen benötigen keine Codeänderung; ein neuer Regeltyp muss programmiert werden.

## 7. App veröffentlichen und prüfen

Die neuen Frontend-Dateien müssen gemeinsam über den üblichen Veröffentlichungsweg der App bereitgestellt werden. Erst danach sind die neuen Ansichten für Nutzer sichtbar. Falls eine installierte App noch die alte Version zeigt, sie schließen und erneut öffnen.

Mit zwei Testkonten prüfen:

1. Eine Sorte im Katalog öffnen: Sie zeigt Details; das Hinzufügen führt zur Barcode-Erfassung.
2. Die eingestellte Seltenheit im Katalog kontrollieren. Im eigenen Profil die Abzeichen prüfen.
3. Eine Sammlung freigeben und im Profil die Sichtbarkeit der Abzeichen aktivieren. Das bestätigte Freundeskonto muss sie anschließend sehen können. Sichtbarkeit wieder ausschalten und prüfen, dass sie privat sind.
4. Bei beiden Konten die Teilnahme an der Freundesliga aktivieren und die Rangliste prüfen. Danach bei einem Konto die Teilnahme oder Sammlungsfreigabe ausschalten: Es darf nicht mehr in der Liga erscheinen.
5. Den Vergleich öffnen und die drei Filter am Automaten ausprobieren.

Bei Problemen zuerst Container-Logs und Dateipfade kontrollieren. Die App-Meldung und den betreffenden Logeintrag festhalten; kein altes Schema erneut importieren, um einen Fehler auf Verdacht zu beheben.

## So funktionieren die Daten

Abzeichen werden aus dem aktuellen Sammlungsstand berechnet. Eine Änderung an Sammlung, Seltenheit oder Definition kann die Vitrine verändern. Das eigene Profil verwendet die lokale Sammlung; Freunde sehen Abzeichen anhand der freigegebenen Kopie. Ohne Verbindung können die Stände abweichen. Eine dauerhafte Freischalthistorie und frei wählbare Top-3-Abzeichen gibt es noch nicht.

Die Liga zählt unterschiedliche bekannte Katalogsorten aus der geteilten Sammlung. Bestehende Einträge zählen vorerst mit. Freigabe und Ligateilnahme sind standardmäßig ausgeschaltet. Beim Entzug der Sammlungsfreigabe erscheint das Konto nicht mehr in der Liga; die Ligaeinstellung bleibt für eine spätere Freigabe gespeichert. Barcode-Eingabe und Scan beweisen weder Besitz noch Konsum.


## Update: Barcode-Prüfung und Freischaltanimation

Das frühere Update muss bereits eingerichtet sein. Das folgende Update benötigt eine **weitere Migration** und einen **neuen Hook**. Die SQL-Konsole wird nicht verwendet.

1. In PocketBase unter Einstellungen → Backups ein neues Backup erstellen.
2. In FileBrowser `/mnt/ssd/track-your-monster/pb_hooks/social-migration/` öffnen und vom PC `backend/pb_migrations/1797500000_barcode_reviews.js` hochladen. Bestehende erfolgreich ausgeführte Migrationen dürfen dort bleiben; keine alten Bootstrap-Dateien hinzufügen.
3. In Arcane den bestehenden Track-your-Monster-Container öffnen, dessen Terminal mit `/bin/sh` starten. Bei den bereits geprüften Containerpfaden `/pb/pb_hooks` und `/pb/pb_data` diese zwei Befehle nacheinander eingeben:

   ```sh
   cd /pb
   ```

   ```sh
   cd pb_hooks/social-migration
   ```

   ```sh
   ../../pocketbase migrate up --dir=../../pb_data --migrationsDir=.
   ```

4. Im PocketBase-Dashboard muss jetzt die Collection `barcode_reviews` erscheinen. Ihre API-Regeln gesperrt lassen.
5. In FileBrowser im Ordner `/mnt/ssd/track-your-monster/pb_hooks/` die aktuelle `friends-lib.js` ersetzen und die neue Datei `barcode-reviews.pb.js` hochladen. Beide stammen aus `backend/pb_hooks/` auf deinem PC.
6. Den bestehenden Track-your-Monster-Container in Arcane neu starten und dessen Logs auf Fehler prüfen.
7. Das neue Frontend aus diesem Branch veröffentlichen. Die installierte App schließen und neu starten.

### Einen Vorschlag prüfen

1. Sobald ein angemeldeter Nutzer eine unbekannte gescannte Dose einer Sorte zuordnet und zur Sammlung hinzufügt, sendet die App die Zuordnung automatisch. Übertragen werden Barcode und gewählte Sorte; keine Notizen oder Trinkmengen. Ohne Anmeldung oder Verbindung bleibt sie lokal und wird nach Anmeldung beziehungsweise Wiederverbindung nachgereicht. Über dem Dosenbild steht **Wird geprüft**.
2. Öffne im PocketBase-Dashboard `barcode_reviews` und filtere nach `status = pending`.
3. Prüfe Barcode und `catalogId` gegen eine verlässliche Produktquelle. `owner` und `barcode` nicht verändern. Bei falscher Sorte ablehnen, statt einen fremden Vorschlag auf Verdacht umzuschreiben.
4. Setze `status` auf `approved` und speichere. Der neue Hook trägt die Zuordnung automatisch in `catalog_barcodes` ein. Bei Konflikten mit einer bestehenden Zuordnung erscheint ein Fehler; diesen zuerst klären.
5. Zum Ablehnen `status = rejected` setzen und speichern. Der persönliche Sammlungseintrag bleibt erhalten, zählt aber für dieses Konto nicht zur Wertung.
6. Die App neu starten, damit sie den Katalog und Freundesdaten aktualisiert. Eine bestätigte Zuordnung zählt anschließend für Liga und Abzeichen. Bekannte zentrale Barcodes werden bei angemeldeten Konten automatisch privat zur Wertung registriert; auch unbekannte Zuordnungen werden automatisch eingereicht. Nach Bestätigung verschwindet das Badge beim nächsten Katalogupdate. Der Barcode wird künftig direkt erkannt.

**Geänderte Wertung:** Ein alter Eintrag nur aus dem Katalog hat keinen Barcode-Nachweis und zählt jetzt nicht mehr. Die Sorte bleibt in der persönlichen Sammlung. Ein Scan beziehungsweise eine Barcode-Eingabe mit zentral bekannter Zuordnung ist für die Wertung erforderlich. Mengen und Trinkverlauf zählen weiterhin nicht. Bestätigt ist die Zuordnung des Barcodes zur Sorte, kein Besitz oder Konsum.

**Animation:** Beim ersten Start nach diesem Update werden schon erfüllte Abzeichen ohne Animation übernommen. Neu erreichte Abzeichen erscheinen danach einzeln in einem schließbaren Dialog. Bei reduzierter Bewegung entfällt die Bewegung. Fällt eine Bedingung weg, verschwindet das Abzeichen; beim erneuten Erreichen darf die Animation wieder erscheinen. Der Anzeigestand wird pro Konto und Gerät gespeichert, nicht als dauerhafte Errungenschaft.


### Update: automatische Einreichung und Status am Bild

Für diese Vereinfachung ist keine neue Migration nötig. In FileBrowser die aktuelle `backend/pb_hooks/friends-lib.js` nach `/mnt/ssd/track-your-monster/pb_hooks/friends-lib.js` hochladen und ersetzen. Den bestehenden PocketBase-Container in Arcane neu starten. Anschließend die aktualisierten Frontend-Dateien gemeinsam veröffentlichen.

Bereits gescannte Barcodes bleiben beim Zusammenführen gleicher Sorten erhalten. Die manuelle Einsendung entfällt. Unbekannte Zuordnungen werden automatisch übermittelt; bekannte zentrale Zuordnungen landen direkt mit Status `approved` in der privaten Erfassung. Unter Freundesliga entfällt die bisherige Beschreibung der Gesamtwertung.
