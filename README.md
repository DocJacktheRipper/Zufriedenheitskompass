# Zufriedenheitskompass (Arbeitstitel)

Prototyp, um Zufriedenheit ganzheitlich zu erfassen, ähnlich wie Bhutans Bruttonationalglück, aber für einzelne Menschen, und dabei die **Ursachen für Unzufriedenheit** zu sammeln.

Keine Diagnose, kein Ersatz für Beratung oder Therapie. Technik und Teile des Codes stammen aus [VisBed („Visualisiere Bedürfnisse“)](https://github.com/DocJacktheRipper/VisualisiereBeduerfnisse).

> **Mit KI erstellt:** Code, Tests und Dokumentation dieses Repositorys sind mit Hilfe von KI entstanden, mit [Claude Code](https://claude.com/claude-code) (Anthropic). Idee, Konzept und Anforderungen stammen vom Projektautor, der die Ergebnisse geprüft und getestet hat. Commits mit KI-Beteiligung tragen die Zeile `Co-Authored-By: Claude`. Mehr dazu unter [Entstehung](#entstehung).

<p align="center"><img src="docs/demo.gif" alt="Demo: ein Check-in vom Gefühl über die Bedürfnisse bis zu den Gründen, danach der Verlauf" width="390"></p>

## Ablauf: vom Groben ins Feine

1. **Wie geht es dir gerade?** Gefühle auswählen (angenehm und unangenehm, eigenes möglich), Stärke je 1–10.
2. **Bedürfnisse** nach Maslow, je 1 (fehlt sehr) bis 10 (voll erfüllt): Körper, Sicherheit, Zugehörigkeit, Anerkennung, Entfaltung.
3. **Woran liegt es?** Die App schlägt die am schlechtesten erfüllten Bereiche vor (alle unter 7, höchstens 3; sonst den niedrigsten). Je Bereich ein Gespräch: Der Chatbot fragt, warum der Wert nicht gut ist. Daneben Vorschläge möglicher Gründe zum Antippen (wie bei VisBed), eigene Gründe, und für jeden Grund ein Regler 1–10 „wie stark“. Jeder Grund gehört zu einem **Lebensbereich** (angelehnt an die neun GNH-Domänen), änderbar.
   **Aus deinem Verlauf:** Ist die App entsperrt, stehen über den Vorschlägen bis zu drei Gründe, die man früher für denselben Bereich festgehalten hat (häufigste zuerst, mit Anzahl); weitere lassen sich in Dreierschritten nachladen. Das passiert nur lokal, nichts davon geht an die KI. Übernommene Gründe tragen `origin: "history"` und die Kennzeichnung „aus dem Verlauf“, damit sich in der Auswertung trennen lässt, was neu genannt und was aus Gewohnheit wieder gewählt wurde.
4. **Auswertung:** Bereiche über der Schwelle (wie die „sufficiency cut-offs“ im GNH-Index), Durchschnitt, Gefühlslage, Gründe je Bereich und summiert je Lebensbereich. Export als JSON.

**Verlauf:** Gefühlslage über die Zeit, häufigste Gefühle, jeder Bedürfnisbereich als kleines Liniendiagramm, Gründe je Lebensbereich und wiederkehrende Gründe; Zeitraum 7/30/90 Tage oder alles, auch als Tabelle. Punkte antippen öffnet den Check-in.

**Erinnerungen:** Uhrzeiten (bis zu 6) und Wochentage frei wählbar, mit Vorlagen. In der Android-App plant das System die Benachrichtigungen (Plugin `@capacitor/local-notifications`), sie kommen auch bei geschlossener App; Antippen startet einen neuen Check-in. Im Browser nur, solange die Seite offen ist.

## Starten

Benötigt Node.js 22.12 oder neuer, für die Android-App (Capacitor) Node.js 24.

```sh
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests der Kernlogik und der Prompts
npm run check    # Typprüfung
npm run build    # statische Web-App nach dist/
npm run demo-gif # docs/demo.gif neu erzeugen (Demo-Modus, Beispieldaten)
```

**KI:** Ohne Einstellung läuft eine Demo (vorbereitete Gründe, feste Nachfragen, nichts verlässt das Gerät). Mit Mistral wie bei VisBed: Schlüssel unter „Einstellungen“ eintragen oder beim Entwickeln in `.env` (`MISTRAL_API_KEY`); dann reicht der Entwicklungsserver die Anfragen weiter, der Schlüssel bleibt auf dem Server. Standard: `mistral-small-latest` für Vorschläge, `mistral-large-latest` für das Gespräch (genauer, aber langsamer; in den Einstellungen änderbar).

**Eigene API:** In den Einstellungen lässt sich statt Mistral jede OpenAI-kompatible Schnittstelle eintragen, mit freier Adresse (bis einschließlich `/v1`), Schlüssel (optional) und Modell, etwa OpenAI, OpenRouter, Groq, Ollama oder LM Studio. Kann das Modell kein `json_schema`, fragt die App automatisch mit `json_object` und schließlich nur per Anweisung. Der Server muss Anfragen aus dem Browser erlauben (CORS). Schlüssel werden wie bei Mistral nur auf Wunsch und verschlüsselt gemerkt.

**Spracheingabe:** Standardmäßig aus; erst wenn sie in den Einstellungen gewählt ist, erscheint im Gespräch ein 🎤. Entweder über die Spracherkennung des Browsers (Chrome/Edge schicken die Aufnahme an Google bzw. Microsoft; in der Android-App nicht verfügbar) oder über die eingestellte API (`/audio/transcriptions`, bei Mistral `voxtral-mini-latest`, sonst `whisper-1`, änderbar).

**Android:** wie bei VisBed: `npm run android` → `release/Kompass.apk` (Java und SDK unter `~/Android`). Beim ersten Einschalten der Erinnerung fragt Android, ob die App Benachrichtigungen senden darf.

**Bauen ohne eigene Einrichtung (GitHub Actions):** Auf GitHub unter *Actions* → „Android-APK bauen“ → *Run workflow*. Nach etwa 5 Minuten liegt die APK unten auf der Seite des Laufs unter *Artifacts* (als ZIP, 30 Tage). Der Workflow läuft nur von Hand, nicht bei jedem Push.

**Signatur:** Alle Builds (GitHub und lokal) sollen mit demselben Schlüssel signiert sein, sonst lässt sich eine neue APK nicht über die installierte App installieren. Gradle nimmt ihn aus den Umgebungsvariablen `ANDROID_KEYSTORE_FILE` und `ANDROID_KEYSTORE_PASSWORD` (Alias `androiddebugkey`), ohne sie den Debug-Schlüssel des Rechners. Auf GitHub stehen dafür zwei Secrets im Repository (*Settings* → *Secrets and variables* → *Actions*): `ANDROID_KEYSTORE_BASE64` (`base64 -w0 app-signing.jks`) und `ANDROID_KEYSTORE_PASSWORD`. Der Schlüssel gehört nie ins Repository.

## Speichern

Beim Start fragt die App nach dem Passwort (beim ersten Mal: festlegen; überspringbar). Ist sie entsperrt, wird jeder Check-in ab der Auswertung automatisch gespeichert, auch spätere Änderungen. Verschlüsselt im Browser bzw. in der App (AES-GCM-256, Schlüssel per PBKDF2 aus dem Passwort, automatische Sperre nach 5 Minuten im Hintergrund). Code aus VisBed übernommen.

**Datenformat und spätere Änderungen:** Jeder Check-in trägt `version` (derzeit 1, `CHECKIN_VERSION` in `src/core/saved.ts`). Einträge, die eine App-Version nicht versteht (aus einer neueren Version oder beschädigt), werden nicht angezeigt, aber unverändert mitgespeichert; ebenso unbekannte Felder im Tresor. Ist der ganze Tresor in einem unbekannten Format, fragt die App nicht nach einem neuen Passwort und überschreibt nichts. Bei einer neuen Version: Migration beim Einlesen ergänzen und mit einem alten Datensatz testen.

Die Länge des Passworts bestimmt die Person selbst (mindestens ein Zeichen). In der Android-App lässt sich zusätzlich der Fingerabdruck einrichten (beim Festlegen/Entsperren oder in den Einstellungen): Das Passwort liegt dann im Android-Keystore und wird nur nach dem Fingerabdruck freigegeben (`@capgo/capacitor-native-biometric`, `BIOMETRY_CURRENT_SET`). Kommt ein neuer Fingerabdruck dazu, wird es ungültig, und die App fragt einmal nach dem Passwort.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/core/` | Datenmodell und Logik ohne Oberfläche: `emotions.ts`, `needs.ts` (Maslow-Bereiche mit vorbereiteten Gründen), `domains.ts` (Lebensbereiche/GNH), `checkin.ts` (Fokus, Schwelle, Auswertung), `vault.ts` |
| `src/providers/` | `demo.ts`, `mistral/` (Prompts, API, Streaming); Schnittstelle in `types.ts` |
| `src/ui/` | Svelte-Komponenten, je Schritt eine |
| `tests/` | Tests für Kernlogik, Demo und Prompts |

Ein Check-in ist reines JSON (`src/core/types.ts`) und lässt sich so exportieren und später über viele Personen auswerten.

## Entstehung

Dieses Repository wurde mit Hilfe von KI erstellt: Der Code, die Tests, das Demo-GIF und diese Dokumentation sind im Dialog mit Claude Code (Anthropic) entstanden. Idee, Forschungsfrage, Konzept und alle inhaltlichen Entscheidungen kommen vom Projektautor; er hat die Ergebnisse geprüft und ausprobiert. Die Commits sind entsprechend mit `Co-Authored-By: Claude` gekennzeichnet.

Die KI-Funktionen der App selbst (Vorschläge und Gespräch über Mistral oder eine eigene API) sind davon unabhängig und in der App als KI-gestützt gekennzeichnet.
