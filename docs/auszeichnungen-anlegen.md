# Auszeichnungen in PocketBase anlegen

Öffne im PocketBase-Dashboard **Collections → auszeichnungen → New record**. Ein Datensatz entspricht einer Auszeichnung.

Die bisherigen Datensätze wurden aus `achievement_definitions` übernommen. Sobald die aktualisierte Serverdatei `friends-lib.js` auf dem Raspberry Pi läuft, liest die App die Auszeichnungen aus `auszeichnungen`.

## Beispiel: Bombastisches Trio

1. Trage unter **kennung** `bombastisches-trio` und unter **name** `Bombastisches Trio` ein.
2. Wähle **bedingung → Seltenheit sammeln** und **seltenheit → Bombastisch**.
3. Setze **anzahl** auf `3`. **sorten** bleibt leer.
4. Wähle bei Bedarf **medaillenfarbe → Grün** und schalte **aktiv** ein.
5. Speichere und öffne das Profil in der App.

## Welche Bedingung passt?

| Bedingung | Was du einträgst | Beispiel |
| --- | --- | --- |
| **Sorten sammeln** | `anzahl` | Beliebige 10 unterschiedliche Sorten |
| **Seltenheit sammeln** | `anzahl` und `seltenheit` | 3 bombastische Sorten |
| **Bestimmte Sorten sammeln** | `sorten` und `anzahl`. Optional auch `seltenheit`. | Original und Mango Loco auswählen. Bei Anzahl 1 genügt eine, bei Anzahl 2 zählen beide. |

Jede Katalogsorte zählt einmal und braucht eine zentral bestätigte Barcode-Zuordnung. Bei bestimmten Sorten kannst du die Katalogeinträge über die Verknüpfung auswählen.

## Alle Felder

| Feld | Mögliche Werte und Wirkung |
| --- | --- |
| `kennung` | Eindeutiger Name für die Wiedererkennung. Bis zu 80 Kleinbuchstaben, Zahlen und Bindestriche. Bei bestehenden Auszeichnungen möglichst beibehalten. |
| `name` | Anzeigename, bis zu 80 Zeichen. |
| `beschreibung` | Optionaler Text auf der Karte und beim Freischalten, bis zu 300 Zeichen. |
| `symbol` | Optionales Zeichen auf der Medaille, bis zu 8 Zeichen. Leer ergibt ◆. |
| `aktiv` | **Ein** wertet die Auszeichnung aus. **Aus** blendet sie aus. |
| `bedingung` | Eine der drei Bedingungen aus der Tabelle oben. |
| `anzahl` | Ganze Zahl von 1 bis 5000. So viele passende Sorten sind nötig. |
| `seltenheit` | **Gewöhnlich**, **Bombastisch** oder **Toxisch legendär**. Bei **Seltenheit sammeln** erforderlich. Bei **Bestimmte Sorten sammeln** optionaler zusätzlicher Filter. Bei **Sorten sammeln** leer lassen. |
| `sorten` | Katalogeinträge für **Bestimmte Sorten sammeln** auswählen. Bei den anderen Bedingungen leer lassen. |
| `medaillenfarbe` | **Grau**, **Grün** oder **Gold**. Leer ergibt Grau. |
| `reihenfolge` | Kleinere Zahlen erscheinen zuerst. Leer entspricht 0. Bei Gleichstand entscheidet die Kennung. |
| `vorher_verbergen` | **Ein** zeigt die Auszeichnung erst beim Erreichen. **Aus** zeigt vorher den Fortschritt im eigenen Profil. |
| `nur_fuer_mich` | **Ein** hält die Auszeichnung im eigenen Profil. Bei **Aus** können bestätigte Freunde die erreichte Auszeichnung sehen, wenn Sammlung und Abzeichen mit ihnen geteilt werden. |

Wenn die Auszeichnung ausbleibt, prüfe **aktiv**, die Bedingung und die Anzahl. Bei einer Sortenauswahl darf die Anzahl höchstens so groß sein wie die Zahl der passenden ausgewählten Sorten. Den Barcode-Prüfstatus findest du in `barcode_reviews`.
