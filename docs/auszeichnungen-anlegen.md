# Neue Auszeichnungen in PocketBase anlegen

Mit dieser Anleitung legst du eine neue Auszeichnung über das PocketBase-Dashboard an. Du musst dafür keinen Code ausführen und keine Datei hochladen. Voraussetzung: Die Collection `achievement_definitions` ist bereits eingerichtet.

## Beispiel: Drei bombastische Sorten

1. Öffne dein privates **PocketBase-Dashboard** und melde dich als Administrator an.
2. Klicke links auf **Collections** und öffne **`achievement_definitions`**.
3. Klicke auf **New record** beziehungsweise **Neuer Datensatz**.
4. Trage die folgenden Werte ein:

   | Feld | Wert für dieses Beispiel | Bedeutung |
   | --- | --- | --- |
   | `slug` | `drei-bombastische-funde` | Eindeutige technische Kennung. Verwende Kleinbuchstaben, Zahlen und Bindestriche; keine Leerzeichen oder Umlaute. Maximal 80 Zeichen. |
   | `title` | `Bombastisches Trio` | Der Name auf der Auszeichnung. Maximal 80 Zeichen. |
   | `description` | `Dokumentiere drei bombastische Sorten.` | Erklärung für Nutzer. Maximal 300 Zeichen. |
   | `symbol` | `★` | Kurzes Textsymbol in der Medaille, maximal 8 Zeichen. |
   | `active` | **Eingeschaltet** | Nur aktive Auszeichnungen erscheinen in der App. |
   | `rule` | `rarity_count` | Zählt Sorten einer bestimmten Seltenheitsstufe. |
   | `rarity` | `bombastic` | Die zu zählende Stufe. |
   | `threshold` | `3` | So viele unterschiedliche passende Sorten sind erforderlich. |

5. Klicke auf **Create** beziehungsweise **Erstellen**. Wenn PocketBase einen Fehler beim `slug` meldet, prüfe, ob die Kennung bereits verwendet wird.
6. Öffne die App, melde dich an und aktualisiere sie. Im **Profil** erscheint die Auszeichnung mit ihrem Fortschritt oder als freigeschaltet.

## Andere Bedingungen einstellen

Zurzeit gibt es zwei Regeltypen:

| Ziel | `rule` | `rarity` | Beispiel für `threshold` |
| --- | --- | --- | --- |
| Beliebige unterschiedliche Katalogsorten zählen | `collection_count` | Leer lassen | `10` |
| Unterschiedliche Sorten einer Seltenheit zählen | `rarity_count` | `common`, `bombastic` oder `legendary` | `3` |

Die Werte für `rarity` bedeuten: `common` = Gewöhnlich, `bombastic` = Bombastisch, `legendary` = Toxisch legendär. `threshold` muss eine ganze Zahl zwischen 1 und 5000 sein. Jede Sorte zählt einmal, auch wenn sie mehrfach erfasst wurde.

Beispiel für zehn Sorten: `slug` = `zehn-funde`, `title` = `Entdecker`, `rule` = `collection_count`, `rarity` leer, `threshold` = `10` und `active` eingeschaltet. Ergänze eine Beschreibung und ein Symbol und speichere den Datensatz.

Die Einstufung einer Sorte bearbeitest du in der Collection **`catalog_products`** im Feld **`rarity`**. Neue Arten von Bedingungen, zum Beispiel eine Auszeichnung für einen Freundschaftsvergleich, lassen sich mit diesen beiden Regeln nicht anlegen; dafür muss zuerst die App erweitert werden.

## Bearbeiten und prüfen

- Öffne einen vorhandenen Datensatz in `achievement_definitions`, ändere die gewünschten Felder und klicke auf **Save**. Die `slug`-Kennung sollte nach Möglichkeit gleich bleiben, damit die App die Auszeichnung wiedererkennt.
- Schalte `active` aus und speichere, um eine Auszeichnung auszublenden.
- Die Auszeichnung wird aus dem aktuellen Sammlungsstand berechnet. Wird eine benötigte Sorte entfernt oder ihre Seltenheit geändert, kann sie wieder verschwinden. Beim erneuten Erreichen kann die Animation erneut erscheinen.
- Für die Wertung zählen unterschiedliche Katalogsorten mit zentral bestätigter Barcode-Zuordnung. Noch ungeprüfte Zuordnungen zählen erst nach der Bestätigung. Alte reine Katalogeinträge ohne passenden Barcode zählen nicht.
- Zur Anzeige der Auszeichnungen und Animation ist aktuell ein Konto erforderlich. Freunde sehen freigegebene Auszeichnungen nur, wenn die Sammlung geteilt und die Sichtbarkeit aktiviert ist.
- Falls eine neue Auszeichnung nicht erscheint: `active`, Regel, Schwelle und Seltenheit kontrollieren; anschließend App und Verbindung aktualisieren. Falls ein Barcode noch nicht zentral bestätigt ist, in `barcode_reviews` seinen Prüfstatus kontrollieren.
