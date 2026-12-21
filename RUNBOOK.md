# Runbook

Betrieb von Wägwiiser: Website und API. Für alle, die den Server betreuen, auch für die
zweite Admin-Person (Abschnitt 11). Befehle laufen, wo nicht anders vermerkt, auf dem VPS
im Verzeichnis `/opt/waegwiiser/deploy`.

## 1. Überblick

| Teil    | Wo                                         | Adresse                   |
| ------- | ------------------------------------------ | ------------------------- |
| Website | Cloudflare Workers (statische Dateien)     | https://st-justus.ch      |
| API     | eigener VPS, Docker Compose: `api` + Caddy | https://api.st-justus.ch  |
| Login   | MiData (hitobito) per OpenID Connect       | https://db.scout.ch       |
| Backup  | restic, verschlüsselt, auf Object Storage  | siehe `deploy/backup.env` |
| Monitor | healthchecks.io (Backup), Uptime-Check     | siehe Abschnitt 9         |

Die Datenbank ist eine SQLite-Datei: `deploy/data/waegwiiser.db`. Ab Phase 3 liegen die
hochgeladenen Fotos in `deploy/data/uploads/`. Beides ist im Backup.

Die Website funktioniert auch, wenn die API ausfällt. Nur der Admin-Bereich (und später die
dynamischen Inhalte) fehlen dann.

## 2. Zugangsdaten

Alle Zugangsdaten liegen im **gemeinsamen Passwort-Tresor** der Abteilung, Ordner
„Wägwiiser“. Nie im Repository, nie per Chat oder E-Mail weitergeben.

| Eintrag im Tresor              | Inhalt                                                      |
| ------------------------------ | ----------------------------------------------------------- |
| VPS                            | Anbieter-Login, Server-IP, SSH-Schlüssel der Admins         |
| Cloudflare                     | Login (Website, DNS von st-justus.ch)                       |
| Domain-Registrar               | Login für st-justus.ch                                      |
| MiData OAuth-App               | Client-ID und Client-Secret (Produktion und pbs.puzzle.ch)  |
| `deploy/.env`                  | ganze Datei, inklusive `BETTER_AUTH_SECRET`                 |
| `deploy/backup.env`            | ganze Datei: restic-Passwort, S3-Schlüssel, Healthcheck-URL |
| Object Storage                 | Login beim Speicher-Anbieter                                |
| healthchecks.io / Uptime-Check | Logins der Monitoring-Dienste                               |

**Das restic-Passwort ist das wichtigste Geheimnis:** Ohne es sind alle Backups wertlos.

## 3. Einrichtung von null

Voraussetzung: ein VPS mit Ubuntu 24.04 LTS, eine öffentliche IPv4 (und IPv6) und SSH-Zugang.

1. **Server absichern**
   ```sh
   apt update && apt -y upgrade
   apt -y install unattended-upgrades restic curl git
   ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw enable
   ```
   SSH nur mit Schlüssel (`PasswordAuthentication no` in `/etc/ssh/sshd_config`).
2. **Docker** nach der offiziellen Anleitung installieren (docs.docker.com, „Install Docker
   Engine on Ubuntu“), inklusive Compose-Plugin.
3. **DNS** (Cloudflare → st-justus.ch → DNS): `A api` → IPv4 des VPS, `AAAA api` → IPv6.
   **Proxy aus** (graue Wolke), sonst kann Caddy kein Zertifikat holen.
4. **Code holen**
   ```sh
   git clone https://github.com/pfadiflums/Waegwiiser.git /opt/waegwiiser
   cd /opt/waegwiiser/deploy
   ```
5. **Konfiguration**: `cp .env.example .env`, ausfüllen (jede Variable ist dort erklärt),
   `chmod 600 .env`. Ebenso `cp backup.env.example backup.env` und `chmod 600 backup.env`.
   Danach beide Dateien in den Tresor legen.
6. **Datenverzeichnis** (die API läuft als Benutzer 1000 im Container):
   ```sh
   mkdir -p data && chown 1000:1000 data
   ```
7. **Starten**
   ```sh
   docker compose up -d --build
   docker compose logs -f api      # "API listening on port 3000 (production)"
   curl https://api.st-justus.ch/api/health    # {"ok":true,"db":true}
   ```
   Beim Start werden die Datenbank-Migrationen ausgeführt und die Admin-Person aus
   `ADMIN_MIDATA_ID`/`ADMIN_EMAIL` angelegt.
8. **MiData-App** (Abschnitt 10) einrichten, dann einloggen auf
   https://st-justus.ch/admin/login.
9. **Backup** einrichten (Abschnitt 6) und **Monitoring** (Abschnitt 9).

## 4. Deploy und Update

**API** (nach einem Merge auf `main`):

```sh
cd /opt/waegwiiser && git pull
cd deploy && ./backup.sh            # Sicherung vor dem Update
docker compose up -d --build
docker compose ps                   # api: "healthy"
```

Migrationen laufen automatisch beim Start. **Zurück zur vorherigen Version:** auf den
vorherigen Commit wechseln (`git checkout <commit>`) und `docker compose up -d --build`.
Hat das Update die Datenbank migriert, zusätzlich den Stand von vor dem Update
zurückspielen (Abschnitt 7), denn Migrationen laufen nur vorwärts.

**Server-Updates**: Sicherheitsupdates installiert `unattended-upgrades` selbst. Einmal im
Monat: `apt update && apt -y upgrade`, bei Bedarf neu starten. Die Container starten von
selbst wieder (`restart: unless-stopped`). Basis-Images aktualisieren:
`docker compose pull caddy && docker compose build --pull api && docker compose up -d`.

**Website**: Cloudflare baut und veröffentlicht bei jedem Push auf `main` selbst.
Einstellungen (Cloudflare → Workers & Pages → Projekt → Settings → Build):

| Einstellung       | Wert                          |
| ----------------- | ----------------------------- |
| Root directory    | `/` (Repository-Wurzel)       |
| Build command     | `npm ci && npm run build:web` |
| Deploy command    | `npx wrangler deploy`         |
| Umgebungsvariable | `NODE_VERSION` = `24`         |

`wrangler.jsonc` in der Wurzel zeigt auf `apps/web/dist/Waegwiiser/browser`.

## 5. Benutzer einladen

Nur eingeladene Personen können sich einloggen. Wer in MiData ist, aber nicht eingeladen
wurde, bekommt „Du bist noch nicht freigeschaltet“.

```sh
docker compose exec api node scripts/invite.ts \
  --midata-id 12345 --email vorname.name@example.ch --name "Pfadiname" \
  [--stufe woelfe] [--stufe biber] [--admin]
```

Einfacher geht es im Admin-Bereich unter „Benutzer“ (nur für Admins): einladen, Stufen
ändern und den Zugang entziehen. Wer den Zugang verliert, ist sofort abgemeldet.

Die MiData-ID ist die Zahl in der Profil-URL (`https://db.scout.ch/de/people/12345`).
Beim ersten Login übernimmt die API Name und E-Mail aus MiData.

## 6. Backup

- **Was**: jede Nacht ein konsistenter Schnappschuss der Datenbank (SQLite-Backup-API im
  laufenden Container, nie eine Dateikopie), dazu `data/uploads/`.
- **Wohin**: restic, verschlüsselt, in einen Object-Storage-Bucket ausserhalb des VPS.
  Vorschlag: Infomaniak Swiss Backup (S3, Daten in der Schweiz); jeder S3-kompatible
  Anbieter funktioniert.
- **Aufbewahrung**: 14 tägliche, 8 wöchentliche, 12 monatliche Stände. Sonntags prüft
  `restic check` eine Stichprobe von 10 %.
- **Überwachung**: healthchecks.io bekommt nach jedem Lauf ein Signal. Bleibt es aus oder
  meldet der Lauf einen Fehler, geht eine E-Mail an beide Admins.

Einrichten (einmalig):

```sh
cd /opt/waegwiiser/deploy
set -a; . ./backup.env; set +a
restic init                         # legt das Repository an
./backup.sh                         # erster Lauf von Hand
cat > /etc/cron.d/waegwiiser-backup <<'EOF'
30 2 * * * root /opt/waegwiiser/deploy/backup.sh >> /var/log/waegwiiser-backup.log 2>&1
EOF
```

Stände anzeigen: `set -a; . ./backup.env; set +a; restic snapshots`.

## 7. Wiederherstellen

```sh
cd /opt/waegwiiser/deploy
./restore.sh                        # neuester Stand
./restore.sh 1a2b3c4d               # bestimmter Stand (ID aus "restic snapshots")
```

Das Skript holt den Stand, stoppt die API, legt die aktuellen Daten als
`data.before-restore-<Zeit>` beiseite, spielt Datenbank und Uploads zurück, startet die API
und wartet auf `/api/health`. Wenn alles stimmt, den beiseitegelegten Ordner löschen.

**Totalausfall des VPS:** neuen Server nach Abschnitt 3 bis Schritt 6 aufsetzen, die beiden
`.env`-Dateien aus dem Tresor holen, `./restore.sh`, dann DNS auf die neue IP umstellen.

**Wiederherstellung üben**, einmal pro Quartal, mit beiden Admins: `./restore.sh` auf dem
Server ausführen (oder auf einem Test-Server), einloggen, Stichprobe prüfen und das Datum
hier eintragen.

| Datum      | Wer | Ergebnis                                                       |
| ---------- | --- | -------------------------------------------------------------- |
| 2026-12-11 | –   | Ablauf lokal mit Docker getestet (Backup → Änderung → Restore) |

## 8. Geheimnisse wechseln

Nach jedem Wechsel den neuen Wert in den Tresor legen.

| Geheimnis            | Vorgehen                                                                                                                    | Folge                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32`, in `.env` eintragen, `docker compose up -d`                                                      | alle werden ausgeloggt     |
| MiData Client-Secret | in MiData neu erzeugen, in `.env` eintragen, `docker compose up -d`                                                         | keine                      |
| restic-Passwort      | `restic key add`, neues Passwort in `backup.env`, `restic key list`, alten Schlüssel mit `restic key remove <id>` entfernen | keine, alte Stände bleiben |
| S3-Zugangsschlüssel  | beim Anbieter neuen Schlüssel anlegen, in `backup.env` eintragen, `./backup.sh` testen, alten Schlüssel löschen             | keine                      |
| SSH-Schlüssel        | neuen Schlüssel in `~/.ssh/authorized_keys` eintragen, Login testen, alten entfernen                                        | keine                      |

Wechseln, wenn jemand mit Zugriff die Abteilung verlässt oder ein Geheimnis offengelegt
wurde.

## 9. Überwachung

- **Uptime-Check** (Empfehlung: Better Stack oder UptimeRobot, Gratisplan): alle 5 Minuten
  `https://api.st-justus.ch/api/health` (erwartet HTTP 200 und `"ok":true`) und
  `https://st-justus.ch`. Alarm per E-Mail an beide Admins.
- **Backup**: healthchecks.io-Check „waegwiiser-backup“, Periode 1 Tag, Gnadenfrist 2 Stunden.
- **Zertifikat**: Caddy erneuert es selbst. Der Uptime-Check meldet, wenn es abläuft.

Fehlersuche:

```sh
docker compose ps                   # läuft alles, ist api "healthy"?
docker compose logs --tail 200 api
docker compose logs --tail 200 caddy  # Zertifikatsprobleme
df -h                               # Platz auf der Festplatte
```

## 10. MiData-App einrichten

In MiData (bei der eigenen Abteilung → „API-Keys“ bzw. „OAuth-Applikationen“) eine
Applikation anlegen:

- Name: Wägwiiser
- Redirect-URI: `https://api.st-justus.ch/api/auth/callback/midata`
- Scopes: `openid`, `name`, `email`

Client-ID und Secret in `deploy/.env` und den Tresor. Zum Ausprobieren zuerst dasselbe auf
der Integrationsumgebung `https://pbs.puzzle.ch` (dann `MIDATA_ISSUER=https://pbs.puzzle.ch`).

## 11. Zweite Admin-Person

Name: _noch offen_

Damit der Betrieb nicht an einer Person hängt, braucht die zweite Admin-Person:

- Zugriff auf den Tresor-Ordner „Wägwiiser“
- einen eigenen SSH-Schlüssel auf dem VPS
- Zugang zu Cloudflare, healthchecks.io und dem Uptime-Check (Alarme an beide)
- eine Einladung als Admin (`--admin`, Abschnitt 5)
- einmal gemeinsam: ein Update (Abschnitt 4) und eine Wiederherstellung (Abschnitt 7)
