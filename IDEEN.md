# Ideen und offene Punkte

Stand: 29.12.2026, erster Prototyp.

## Entscheidungen im Prototyp (vorläufig, gern ändern)

- **Bedürfnisse:** fünf Bereiche nach Maslow mit Alltagsnamen (Körper, Sicherheit, Zugehörigkeit, Anerkennung, Entfaltung). Maslows Fachbegriff steht jeweils darunter.
- **Ursachen nach Lebensbereich:** zweite Achse neben den Bedürfnissen, angelehnt an die neun GNH-Domänen, plus „Ich selbst“ und „Sonstiges“. So sieht man nicht nur *welches* Bedürfnis fehlt, sondern *wo* die Ursache liegt (Arbeit, Wohnen, Gesellschaft …). Das ist der Teil, der sich über viele Personen sammeln lässt.
- **Schwelle 7 von 10** für „ausreichend erfüllt“, analog zu den „sufficiency cut-offs“ des GNH-Index. Die Zahl ist gesetzt, nicht begründet.
- **Vorgeschlagen werden** alle Bereiche unter 7 (höchstens 3); bei Gleichstand der grundlegendere nach Maslow. Andere Bereiche sind trotzdem wählbar.
- Die erste Frage im Gespräch ist fest (schnell, gleich für Demo und KI); danach fragt die KI.

## Umgesetzt am 29.12.2026 (zweite Runde)

- Gründe sortieren sich erst nach dem Loslassen des Reglers neu.
- Passwort beim Start, danach automatisches Speichern ab der Auswertung.
- Verlauf über die Zeit.
- Erinnerungen, Uhrzeiten und Tage einstellbar; Android-App mit lokalen Benachrichtigungen.

## Offen

- Exposé zum Bruttonationalglück einbeziehen (lag beim Start nicht vor).
- Feinere Ebene unter Maslow, z. B. die 13 Bedürfnisse nach Desmet & Fokkinga (in [VisBed](https://github.com/DocJacktheRipper/VisualisiereBeduerfnisse) vorhanden) als vierter Schritt.
- Gemeinsame, anonyme Auswertung vieler Check-ins: Welche Ursachen und Lebensbereiche tauchen am häufigsten auf? Dafür Export-Format und Einwilligung klären.
- Kurzbefragung nach dem Check-in (Nutzen, Verständlichkeit).
- Gefühlsliste und vorbereitete Gründe fachlich prüfen.
- Spracheingabe.
- Erinnerungen auf einem echten Android-Gerät testen (Akkusparmodus, Neustart, genaue Uhrzeit).

## Umgesetzt am 29.12.2026 (dritte Runde)

- Entsperren per Fingerabdruck in der Android-App (am Gerät noch zu testen).
- Keine Mindestlänge mehr für das Passwort.
- Eigene OpenAI-kompatible API mit freiem Modell; Spracheingabe (Browser oder Transkriptions-API), nur auf Wunsch.
