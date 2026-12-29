# Karat

Ein ruhiges Edelstein-Würfelspiel für den Browser: allein gegen Computergegner, zusammen an einem Gerät oder online mit zwei bis fünf Personen.

## Aufbau

- `spiel.html`: das ganze Spiel (Aussehen und Ablauf)
- `config.js`: Adresse des Online-Servers. Der Schlüssel darin ist öffentlich gedacht, geheime Schlüssel gehören nicht hierher.
- `build.sh`: baut aus `spiel.html` die fertige `index.html`
- `supabase/functions/karat`: Regeln, Würfel und Räume auf dem Server
- `supabase/migrations`: Datenbanktabelle

Nach einer Änderung an `spiel.html` einmal `sh build.sh` ausführen.

## Online-Räume

Der Server würfelt und prüft jeden Zug. Räume, in denen drei Tage nichts passiert, werden gelöscht. Gespeichert werden der gewählte Name und der Spielstand.

## Konto (freiwillig)

Anmeldung mit E-Mail und Passwort und einem Benutzernamen, den es nur einmal gibt, dazu Google, sobald es in Supabase eingeschaltet ist. Mit Konto werden online beendete Spiele, Siege und der Bestwert gezählt (Tabelle `stats`, nur für das eigene Konto lesbar). Wer sein Konto löscht, löscht auch die Statistik.
