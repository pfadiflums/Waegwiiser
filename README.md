# Wägwiiser

Website der Pfadi St. Justus Flums. Eine statische Angular-Website ohne
Backend: alle Inhalte stehen im Code. Ein neues Backend samt Admin-Bereich ist
in Arbeit und wird später angebunden.

## Inhalt

- [Über das Projekt](#über-das-projekt)
- [Tech-Stack](#tech-stack)
- [Erste Schritte](#erste-schritte)
- [Skripte](#skripte)
- [Projektstruktur](#projektstruktur)
- [Routen](#routen)
- [Design-System](#design-system)
- [Code-Konventionen](#code-konventionen)
- [Bewusste Entscheidungen](#bewusste-entscheidungen)
- [CI](#ci)
- [Mitwirkende](#mitwirkende)

## Über das Projekt

Wägwiiser umfasst die Startseite, die Stufen, die Abteilung, das Pfadihaus und
die rechtlichen Seiten. Die Seitenregeln in `apps/web/src/styles.css` hängen an
`.public-app`, dem Wurzelelement des Layouts.

Dazu kommt eine kleine API (`apps/api`: Hono, SQLite, Better Auth) mit Login
über MiData. Einloggen können sich nur eingeladene Personen. Der Admin-Bereich
unter `/admin` wird schrittweise ausgebaut.

## Tech-Stack

| Technologie  | Version |
| ------------ | ------- |
| Angular      | 22.1.2  |
| TypeScript   | 6.0.3   |
| Tailwind CSS | 4.2.4   |
| RxJS         | 7.8.2   |
| Node.js      | 24      |
| Hono         | 4       |
| Better Auth  | 1.7.30  |
| Drizzle ORM  | 0.45    |

## Erste Schritte

### Voraussetzungen

- Node.js 24 (siehe `.nvmrc`; die CI und das API-Image nutzen dieselbe Version)
- npm (das Projekt nutzt `package-lock.json`; `angular.json` pinnt npm als
  Paketmanager)

### Installation

```bash
git clone https://github.com/pfadiflums/Waegwiiser.git
cd Waegwiiser
npm install
cp apps/api/.env.example apps/api/.env
npm run dev
```

Danach läuft die Website auf http://localhost:4200 und die API auf
http://localhost:3000. Der Admin-Bereich ist unter http://localhost:4200/admin erreichbar;
lokal gibt es dort einen „Dev-Login“ ohne MiData, wahlweise als Admin oder als Leitung einer
Stufe (z. B. „Leitung Wolfsstufe“, darf nur die Wölfe bearbeiten). Nur die Website: `npm start`.

Betrieb, Deployment und Backups der API beschreibt [RUNBOOK.md](RUNBOOK.md).

### Umgebungen

`apps/web/src/environments/environment.ts` gilt für Production, beim Entwicklungs-Build
wird sie über `fileReplacements` durch `environment.development.ts` ersetzt.
Die Struktur beider Dateien gibt `environment.interface.ts` vor.

| Feld           | Bedeutung                                                                   |
| -------------- | --------------------------------------------------------------------------- |
| `production`   | Schaltet das Konsolen-Banner in `main.ts` ab                                |
| `apiUrl`       | Adresse der API (`https://api.st-justus.ch`)                                |
| `devLogin`     | Zeigt den „Dev-Login“ (nur im Entwicklungs-Build)                           |
| `stufenSource` | Stufenseiten aus den statischen Daten (`static`, Production) oder der `api` |

## Skripte

Das Repository ist ein npm-Workspace: die Website liegt in `apps/web`, die API in
`apps/api`. Die Befehle laufen im Hauptverzeichnis.

| Befehl                                | Zweck                                         |
| ------------------------------------- | --------------------------------------------- |
| `npm run dev`                         | Website und API zusammen starten              |
| `npm start`                           | Nur die Website auf Port 4200                 |
| `npm run build`                       | Production-Build aller Apps                   |
| `npm run build:web`                   | Nur die Website, nach `apps/web/dist/`        |
| `npm run lint`                        | ESLint über alle Apps                         |
| `npm run format`                      | Prettier über das ganze Projekt               |
| `npm run format:check`                | Prettier nur prüfen, nichts schreiben         |
| `npm test`                            | Unit-Tests aller Apps                         |
| `npm run images:optimize -w apps/web` | Bilder in responsive WebP-Varianten umwandeln |

## Projektstruktur

```
apps/web/src/
├── app/
│   ├── core/               Titel-Strategie
│   ├── feature/public/     Seiten
│   ├── layout/             public-layout
│   └── shared/
│       ├── components/     navbar, footer, hero-decoration
│       ├── data/           Feste Inhalte, z.B. die Stufen-Liste
│       └── utils/          Hilfsfunktionen, z.B. für responsive Bilder
├── environments/
├── index.html
├── main.ts
└── styles.css              Tailwind-Theme, Typografie, Layout-Container
```

## Routen

| Route                          | Seite                                          | Stand                 |
| ------------------------------ | ---------------------------------------------- | --------------------- |
| `/home`                        | Startseite                                     | fertig                |
| `/stufe/:slug`                 | Stufen-Detail                                  | Text noch Platzhalter |
| `/abteilung/abteilungsleitung` | Abteilungsleitung                              | fertig                |
| `/abteilung/abteilungskomitee` | Abteilungskomitee                              | fertig                |
| `/abteilung/altpfader`         | Altpfader                                      | Text noch Platzhalter |
| `/pfadihaus`                   | Pfadihaus mit Galerie, Karte und Belegungsplan | fertig                |
| `/impressum`                   | Impressum                                      | fertig                |
| `/datenschutz`                 | Datenschutz                                    | fertig                |
| `/admin/login`                 | Login mit MiData                               | fertig                |
| `/admin`                       | Admin-Bereich (nur eingeloggt)                 | im Aufbau             |

## Design-System

Alle Tokens stehen im `@theme`-Block in `apps/web/src/styles.css` und sind damit als
Tailwind-Utilities verfügbar.

| Token             | Wert      | Verwendung                         |
| ----------------- | --------- | ---------------------------------- |
| `--color-primary` | `#ebc531` | Pfadi-Gelb, Überschriften, Akzente |
| `--color-accent`  | `#4251d5` | Links, Buttons                     |
| `--color-dark`    | `#373841` | Schriftfarbe                       |
| `--color-app-bg`  | `#f7f5ee` | Seitenhintergrund                  |
| `--color-biber`   | `#eac04a` | Stufenfarbe                        |
| `--color-woelfe`  | `#1380a3` | Stufenfarbe                        |
| `--color-pfader`  | `#b78e60` | Stufenfarbe                        |
| `--color-pios`    | `#bf2e26` | Stufenfarbe                        |

Die Klasse `.container` in `apps/web/src/styles.css` setzt Breite und seitliches Padding
für alle öffentlichen Seiten und bringt eigene Breakpoints mit.

### Stufen

`apps/web/src/app/shared/data/stufen.ts` ist die einzige Quelle für Name, Slug und Farbe
der vier Stufen. Die Startseite rendert daraus die Kacheln, die Detailseite
Name, Farbe und einen Platzhaltertext. Der `slug` ist zugleich das URL-Segment.

### hero-decoration

`<app-hero-decoration />` platziert Foto und Blob im Hero-Bereich. Die
Komponente positioniert sich absolut, deshalb muss die Seite drei Dinge
mitbringen:

- Der umschliessende `.container` braucht `relative` und
  `max-[1900px]:overflow-x-hidden`, sonst scrollt der Blob horizontal aus dem
  Viewport.
- Die Hero-Section darüber braucht `relative z-2` und genug `mb-*`, damit der
  folgende Inhalt unter der Dekoration durchläuft.
- Der Inhalt danach braucht `relative z-3`.

```html
<div class="container bg-app-bg relative flex flex-col max-[1900px]:overflow-x-hidden">
  <section class="pt-20 mb-112.5 relative z-2">...</section>
  <app-hero-decoration />
  <section class="relative z-3">...</section>
</div>
```

Über `topClass` lässt sich der vertikale Versatz anpassen, falls ein Hero höher
oder tiefer sitzt. Dabei immer beide Breakpoints angeben, etwa
`topClass="top-30 max-md:top-40"`.

Unterhalb von `md` wird das Foto nicht geladen: Ein `<picture>` mit
Media-Query liefert es erst ab `md` aus, darunter bleibt ein 1×1-Platzhalter.

### Bilder

Fotos liegen als WebP in mehreren Breiten unter `apps/web/public/assets/images/`
(`<name>-640.webp`, `<name>-1024.webp`, …). Ein neues Bild als PNG oder JPEG
dort ablegen und konvertieren:

```bash
npm run images:optimize -w apps/web                       # alle PNG/JPEG unter public/assets/images
npm run images:optimize -w apps/web -- pfad/zum/bild.png  # nur bestimmte Dateien (relativ zu apps/web)
```

Das Skript (`apps/web/scripts/optimize-images.mjs`, mit `sharp`) skaliert nie hoch und
gibt am Ende Breiten und Originalgrösse aus. Diese Werte als `ResponsiveImage`
(`shared/utils/responsive-image.ts`) in der Komponente eintragen, daraus
entstehen `srcset`, `width` und `height`. Danach das Original löschen.

## Code-Konventionen

Das Projekt folgt den Angular-Standards ab Version 20 beziehungsweise 22:

- Standalone Components, kein `standalone: true` (seit v20 Standard)
- Kein explizites `changeDetection: ChangeDetectionStrategy.OnPush` (seit v22
  Standard); wer bewusst davon abweicht, setzt `Eager`
- Signals für Zustand, `computed()` für Abgeleitetes, `input()` und `output()`
  statt Dekoratoren, `viewChild()` statt `@ViewChild`
- `inject()` statt Constructor Injection
- Host-Bindings im `host`-Objekt, nicht über `@HostBinding` oder `@HostListener`
- Natives Control Flow (`@if`, `@for`, `@switch`)
- Class- und Style-Bindings statt `ngClass` und `ngStyle`
- Alle Feature-Routen per `loadComponent` lazy geladen
- `effect()` nur für die Synchronisation mit der Aussenwelt, nicht zum Nachladen
  von Daten

## Bewusste Entscheidungen

### Markenfarben vor Kontrastwerten

Die Website erfüllt WCAG 2.1 AA mit einer bewussten Ausnahme: den Markenfarben
als Schriftfarbe auf hellem Grund.

| Verwendung                                      | Kontrast        | AA   |
| ----------------------------------------------- | --------------- | ---- |
| `text-primary` (`#ebc531`) auf `--color-app-bg` | 1.53:1          | nein |
| `text-biber` (`#eac04a`) auf `--color-app-bg`   | 1.59:1          | nein |
| Stufenfarbe als Überschrift (Biber / Pfader)    | 1.59:1 / 2.73:1 | nein |
| Kachelbeschriftung auf Wölfe / Pios             | 2.57:1 / 2.01:1 | nein |

Wiedererkennung und Markenidentität wiegen hier schwerer als der Kontrastwert.
Diese Werte bitte nicht korrigieren, wenn ein Audit-Werkzeug wie Lighthouse
oder AXE sie meldet.

Alles Übrige ist umgesetzt: Tastaturbedienbarkeit, Fokus-Indikatoren,
`lang="de-CH"`, ein eigener Titel pro Route, Skip-Link, ARIA-Zustände in der
Navigation, Titel für alle iframes sowie ausreichende Kontraste bei allen
Texten, die keine Markenfarbe tragen.

### Offene Punkte

- Keine Unit-Tests im Projekt. Vor dem Aufbau sollte entschieden werden, ob auf
  den neuen Vitest-Builder gewechselt wird
  (`ng update @angular/cli --name migrate-karma-to-vitest`).
- Noch nicht auf Zoneless umgestellt: `app.config.ts` nutzt weiterhin
  `provideZoneChangeDetection`, `zone.js` steht noch in den Polyfills.

## CI

`.github/workflows/pr-validation.yml` läuft bei jedem Pull Request auf `main`
und `develop`. Sie prüft zuerst, dass `package-lock.json` nur auf
registry.npmjs.org verweist, und führt dann Lint, Formatierungsprüfung, Tests und
einen Production-Build aus. Ausserdem prüft sie, dass `openapi.json` und die daraus
erzeugten TypeScript-Typen der Website aktuell sind. Entwickelt
wird auf `develop`, `main` erhält die Änderungen per Pull Request.

## Mitwirkende

- Mitja Kurath v/o Fox — Entwicklung ([mitjakurath.ch](https://mitjakurath.ch))
