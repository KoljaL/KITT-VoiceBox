# K.I.T.T. Voice Box – LED Display

Eine interaktive, browserbasierte Nachbildung der ikonischen **K.I.T.T. Voice Box** aus *Knight Rider* – umgesetzt als eigenständige Single-File-Webanwendung ohne externe Abhängigkeiten.

Die Anwendung reagiert in Echtzeit auf ein Live-Mikrofonsignal oder auf eine integrierte synthetische Sprachhüllkurve und visualisiert den Pegel bzw. das Frequenzspektrum über **53 rote LED-Segmente** in drei vertikalen Säulen.

---

## Idee & Konzept

Die **K.I.T.T. Voice Box** ist eines der bekanntesten Visualisierungs-Interfaces der Popkultur: drei vertikale rote LED-Balken, die beim Sprechen symmetrisch aus der Mitte heraus nach oben und unten ausschlagen.

Dieses Projekt bringt diesen Effekt als leichtgewichtige, lokal laufende Web-App in jeden modernen Browser:

- **Zero Dependencies:** Alles steckt in einer einzigen Datei ([index.html](./index.html)) – reines HTML5, CSS3 und Vanilla JavaScript mit der nativen Web Audio API.
- **100 % lokal & datenschutzfreundlich:** Es werden keine Audiodaten aufgenommen, gespeichert oder an externe Server gesendet. Die gesamte Signalverarbeitung erfolgt direkt im Browser; Benutzereinstellungen werden ausschließlich lokal im `localStorage` gespeichert.
- **Sofort testbar:** Ein lokaler Testmodus simuliert realistische Sprachmuster, sodass sich Optik, Profile, Display-Modus und Dynamik-Einstellungen auch ganz ohne Mikrofon ausprobieren lassen.
- **Authentisches, performantes & barrierefreies Verhalten:** Float-RMS, `sampleRate`-abhängige FFT-Bänder, exponentieller Attack-/Release-Filter mit Soft-Knee-Sättigung, Diff-basiertes GPU-Rendering (0 DOM-Writes im Standby) sowie `prefers-reduced-motion`-Unterstützung sorgen für ein reaktionsschnelles, stimmiges LED-Verhalten.

---

## Schnellstart

### Mit Mikrofon (empfohlen)

Browser erlauben den Mikrofonzugriff (`getUserMedia`) aus Sicherheitsgründen nur in einem sicheren Kontext (`https://` oder `http://localhost`), **nicht** beim direkten Öffnen über `file://`.

Starte daher im Projektverzeichnis einen lokalen Webserver, z. B.:

```bash
# Variante 1: Python 3
python3 -m http.server 8000

# Variante 2: Node.js
npx serve .
```

Öffne anschließend `http://localhost:8000` im Browser und klicke auf **„Mikrofon starten“**.

### Ohne Webserver (Testmodus)

Du kannst [index.html](./index.html) auch direkt per Doppelklick im Browser öffnen und **„Testmodus starten“** wählen. Alle Modi, Farbprofile und Regler funktionieren dort ebenfalls live.

---

## Funktionsübersicht

### 1. LED-Display & Design

- **53 dynamisch erzeugte LED-Segmente** in drei vertikalen Säulen:
  - **Links:** 16 LEDs (`56 px` breit, mobil `44 px`)
  - **Mitte:** 21 LEDs (`68 px` breit, mobil `54 px`)
  - **Rechts:** 16 LEDs (`56 px` breit, mobil `44 px`)
- **Symmetrischer Ausschlag:** Jede Säule schlägt ausgehend vom Mittelpunkt gleichzeitig nach oben und unten aus. Die Kante des Ausschlags wird weich eingeblendet (Teil-Intensität am Randsegment).
- **Standby-Glimmen & äußerer Lichtschein:** Auch ohne Eingangssignal glimmen die LEDs – zur Mitte hin etwas stärker als an den Rändern – dezent vor. Aktive Segmente strahlen ungeclippt über ihre Kanten hinaus einen roten Lichtschein ab.
- **Bezel & Glas-Effekt:** Dunkles Gehäuse mit rot getöntem Radialverlauf, mehrschichtigen Schatten, Glasreflexion und einem performant umgesetzten Lichtschein (Radialgradient statt rechenintensivem CSS-`blur`).
- **Responsiv & barrierefrei:** Skaliert unterhalb von `420 px` Bildschirmbreite automatisch herunter, ist vollständig per Tastatur (`Tab`, `Enter`, Pfeiltasten) bedienbar, bietet Fokusindikatoren (`:focus-visible`), ARIA-Attribute (`role="img"`, `role="status"`, `aria-live="polite"`, `aria-pressed`, `aria-busy`) und respektiert `prefers-reduced-motion: reduce` (deaktiviert UI-Transitions und hebt minimale Attack-/Release-Zeiten auf `>= 120 ms` bzw. `>= 350 ms` an, um schnelles Flackern zu dämpfen).

### 2. Audioquellen & Audio-Eingang

| Quelle | Beschreibung |
| --- | --- |
| **Mikrofon** | Greift über `navigator.mediaDevices.getUserMedia` auf das gewählte Mikrofon zu (`autoGainControl`, `noiseSuppression` und `echoCancellation` bleiben aktiviert, damit interne Mikrofone – insbesondere unter macOS in Chrome und Firefox – einen praxistauglichen Sprachpegel liefern). |
| **Testmodus** | Generiert eine synthetische Sprachhüllkurve aus überlagerten Sinuswellen für Silben, Phrasen und Sprechpausen – ideal für Demos, Entwicklung und Tests ohne Mikrofon. |

- **Audio-Eingang (`#selectMicDevice`):** Listet verfügbare Mikrofone über `enumerateDevices()` auf und aktualisiert die Auswahl automatisch nach erteilter Berechtigung sowie bei eingesteckten oder entfernten Geräten (`devicechange`). Ein Gerätewechsel im laufenden Mikrofonbetrieb startet den Stream nahtlos neu; ist ein gespeichertes Gerät nicht mehr verfügbar (`OverconstrainedError` / `NotFoundError`), erfolgt automatisch ein Fallback auf das Standard-Mikrofon.
- **Sauberer Lifecycle:** Beide Modi schließen sich gegenseitig aus. Ein Sperr- und Token-Mechanismus (`isRequestingMic`, `requestToken`) verhindert doppelte Streams bei schnellen Mehrfachklicks während des Berechtigungsdialogs, und ein `ended`-Listener auf den Audio-Tracks erkennt getrennte oder entzogene Mikrofone automatisch.

### 3. Reaktions-Modi & Frequenz-Belegungen

#### Lautstärke (`RMS / Pegel`) – Standard
- Berechnet im Zeitbereich den präzisen **Root Mean Square (RMS)** direkt aus 32-Bit-Gleitkomma-Samples (`Float32Array` via `getFloatTimeDomainData`, mit `Uint8Array`/`getByteTimeDomainData`-Fallback) und normiert ihn logarithmisch über **dBFS** (`-55 dBFS .. -12 dBFS` → `0..1`), sodass normale Sprache bereits mit Standard-Gain und -Gate dynamisch ausschlägt.
- Die **mittlere Säule** bildet den Hauptpegel (`100 %`) ab.
- Die **äußeren Säulen** folgen dem Hauptpegel über einen exponentiellen, frame-rate-unabhängigen Nachlauf (`smoothSideFollow`) und sind auf `75 %` skaliert – das erzeugt das charakteristische, organische K.I.T.T.-Schwingen auf 60-Hz- wie auf 120-Hz-Displays gleichermaßen.

#### Frequenz (`Spektrum / FFT`)
- Analysiert das Frequenzspektrum über `getByteFrequencyData` mit **`fftSize = 1024`** (512 Frequenz-Bins) sowie praxistauglichen dB-Grenzen (`minDecibels = -80`, `maxDecibels = -20`) für ruhigen Standby und eine ausgewogene Aussteuerung gegenüber dem dBFS-RMS-Modus.
- Die Frequenzbänder werden über `computeFrequencyBands()` **`sampleRate`-abhängig** berechnet, sodass Hardware mit `44.1 kHz`, `48 kHz` oder `96 kHz` identische physikalische Frequenzbereiche erfasst:
  - **Tiefen / Bass:** `60–250 Hz`
  - **Sprach-Mitten:** `250–2500 Hz`
  - **Höhen / Brillanz:** `2500–8000 Hz`
- Im Frequenz-Modus wird die Auswahl **„Frequenz-Belegung“** freigeschaltet:
  - **Option A – Klassisch / Symmetrisch:** Bietet echte K.I.T.T.-Symmetrie. Die **mittlere Säule** bildet die Sprach-Mitten ab (`midBalanced × 1.05` im Mikrofonmodus, `mid` im Testmodus), während **beide äußeren Säulen** denselben symmetrischen Zielwert aus einer gewichteten Kombination von Tiefen und Höhen erhalten (`(low × 0.55 + high × 0.45) × 0.85`).
  - **Option B – Equalizer (L/M/R):** Klassische 3-Band-Aufteilung von links nach rechts – **Links** = Tiefen (`×0.75`), **Mitte** = Sprach-Mitten (`×0.95`), **Rechts** = Höhen (`×1.25`) im Mikrofonmodus (im Testmodus direkt auf L/M/R abgebildet).

### 4. Optische Einstellungen, Display-Modus & Tastenkürzel

#### Ausrichtung der äußeren Säulen
Steuert über `data-align` am LED-Matrix-Container die vertikale Positionierung der 16er-Seitensäulen relativ zur 21er-Mittelsäule:
- **Mittig** (`center`, Standard)
- **Bündig oben** (`top`)
- **Bündig unten** (`bottom`)

#### Farb- & Glühprofile
Gesteuert über `data-profile` am `<html>`-Element und CSS Custom Properties:

| Profil | Attribut | Charakteristik | Standby-Glimmen | Glow-Stärke |
| --- | --- | --- | --- | --- |
| **Klassisches K.I.T.T.-Rot** | *(Standard)* | Warmes, kräftiges Rot mit ausgewogenem Leuchten | `0.16` | `1.0` |
| **Nachtmodus (gedimmt)** | `night` | Dunkleres Rot, deutlich reduzierter Lichtschein | `0.10` | `0.55` |
| **Kontrastreich** | `high-contrast` | Sehr dunkle inaktive Segmente, heller Kern (`#ffc4a8`), starker Glow | `0.08` | `1.25` |

#### Display-Modus (Minimal-Ansicht) & Vollbild
Über **„Display-Modus“** (`#btnDisplayMode`) wird `data-display-mode="minimal"` am `<body>` gesetzt: Die Steuerleiste verschwindet, und das LED-Bezel wird groß und zentriert dargestellt (auf größeren Bildschirmen automatisch auf `1.22×` bzw. `1.4×` skaliert). Bei Mausbewegung, Touch oder Tastaturfokus erscheint am unteren Rand eine dezente, schwebende Steuerleiste (`#displayModeBar`) mit **„Steuerung einblenden (Esc / F)“** und – sofern vom Browser unterstützt – einem separaten **„Vollbild“**-Schalter (`#btnFullscreen`).

#### Tastenkürzel

| Taste | Aktion |
| --- | --- |
| `F` | Display-Modus ein- oder ausschalten |
| `Esc` | Display-Modus verlassen (und ggf. Browser-Vollbild beenden) |
| `M` | Mikrofon starten oder stoppen |
| `T` | Testmodus starten oder stoppen |
| `A` | Automatik-Modus ein- oder ausschalten |
| `R` | Anlernphase („Neu einmessen“) jederzeit starten |

*Hinweis:* Tastenkürzel (außer `Esc` zum Verlassen des Display-Modus) werden automatisch ignoriert, wenn der Fokus auf einem Eingabe-, Auswahlfeld oder Button liegt oder Modifier-Tasten (`Ctrl`, `Meta`, `Alt`) gedrückt sind.

### 5. Automatik-Modus, Intensitätsregler, manuelle Dynamik & Persistenz

#### Selbstkalibrierender Automatik-Modus (Standard: Ein)
- **Zweistufige Engine (`CALIBRATING` → `TRACKING`):**
  - **Anlernphase (Standard `3,5 s`, konfigurierbar):** Erfasst Grundrauschen (`P20`) und Sprachspitzen (`P92`) parallel für RMS und FFT in vorallozierten Ringpuffern (`Float32Array(256)`, 0 Heap-Allokationen pro Frame) und berechnet daraus Basiswerte für Noise-Gate, Gain, Attack und Release rund um den visuellen Sweet-Spot (`82 %`). Bei Stille wartet die Kalibrierung auf ein Sprachsignal (bis max. `10 s` Timeout mit sauberem Fallback).
  - **Sanfte Langzeit-Adaption (ohne Pumpen):** Im anschließenden Tracking-Betrieb passt sich `speechPeak` ausschließlich während aktiver Sprache asymmetrisch an (`tauUp = 3,5 s`, `tauDown = 12,0 s`). In Sprechpausen bleibt `speechPeak` eingefroren, sodass Hintergrundrauschen niemals hochgezogen wird; der Noise-Floor adaptiert nur sehr langsam (`tauNoise = 8,0 s`).
- **Jederzeit neu einmessen (`#btnRecalibrate` / Taste `R`):** Die Anlernphase lässt sich jederzeit neu auslösen – während des laufenden Betriebs sofort, im Standby vorgemerkt für den nächsten Start.
- **Einstellbare Anlernphase-Parameter:** Über den einklappbaren Bereich **„Anlernphase-Parameter“** lassen sich Anlerndauer (`1,5–10,0 s`), Min. Sprachzeit (`0,4–4,0 s`), Max. Wartezeit/Timeout (`4,0–20,0 s`), Ziel-Aussteuerung/Sweet-Spot (`50–95 %`), Rausch-Perzentil (`P5–P40`) und Sprach-Perzentil (`P75–P98`) direkt anpassen.
- **Nahtloser Übergang Automatik → Manuell:** Bei aktiver Automatik zeigen die vier Dynamik-Labels live die wirksamen Automatik-Werte an (`Auto · …`, gedrosselt auf ~4 Updates/s). Sobald einer der vier Einzelregler (`Gain`, `Gate`, `Attack`, `Release`) bewusst bewegt wird, übernimmt die App die aktuellen Automatik-Werte als manuelle Basis und pausiert die Automatik.

#### Intensitätsregler & Dynamikparameter
Alle Parameter wirken in Echtzeit (sowohl im Mikrofon- als auch im Testmodus):

| Parameter | Bereich | Schrittweite | Standard | Wirkung |
| --- | --- | --- | --- | --- |
| **Intensität** | `25 %` – `200 %` | `5 %` | `100 %` | Mehrdimensionaler Ausdrucks-Multiplikator im Automatik- wie im Manuell-Modus: skaliert effektiven Gain (intern bis `7.5×` mit Soft-Knee), verschiebt das Gate fein, regelt die Mitnahme der 16er-Außensäulen (`55 %–92 %`) und moduliert das Release-Nachglühen. |
| **Empfindlichkeit (Gain)** | `0.5×` – `5.0×` | `0.1` | `1.8×` | Verstärkt das normalisierte Signal nach dem Noise-Gate; ab `0.75` greift eine weiche **Soft-Knee-Sättigung** (`tanh`-Kompression statt hartem Clipping). |
| **Noise-Gate (Schwellwert)** | `0.00` – `0.40` | `0.01` | `0.06` | Unterdrückt Grundrauschen unterhalb des Schwellwerts und skaliert den restlichen Dynamikbereich neu auf `0..1`. |
| **Attack (Anstieg)** | `5 ms` – `200 ms` | `5 ms` | `35 ms` | Zeitkonstante für steigende Pegel – kleinere Werte reagieren knackiger auf Sprachimpulse (bei `prefers-reduced-motion: reduce` mindestens `120 ms`). |
| **Release (Abfall)** | `40 ms` – `600 ms` | `10 ms` | `180 ms` | Zeitkonstante für fallende Pegel – größere Werte lassen die LEDs sanfter nachleuchten (bei `prefers-reduced-motion: reduce` mindestens `350 ms`). |

- **Lokale Speicherung (`localStorage`):** Sämtliche Einstellungen (Audio-Eingang, Modus, Frequenz-Belegung, Ausrichtung, Profil, Automatik-Modus, Intensität, Dynamikregler sowie die Parameter der Anlernphase) werden automatisch lokal unter dem Schlüssel `kitt-voicebox:settings:v1` gespeichert und beim nächsten Öffnen validiert und auf gültige Bereiche geklemmt wiederhergestellt. Die eigentliche Mikrofon-Einmessung startet beim Aktivieren der Audioquelle stets frisch.
- **Zurücksetzen (`#btnReset`):** Setzt alle Controls auf die Standardwerte (`DEFAULT_SETTINGS`) zurück, löscht den Eintrag aus dem `localStorage`, aktualisiert die UI, wechselt im aktiven Mikrofonbetrieb bei Bedarf auf das Standard-Mikrofon zurück und stößt bei aktiver Automatik eine frische Anlernphase an.

### 6. Statuszeile & Fehlerbehandlung

Die Statusleiste unterhalb der Regler informiert live über den aktuellen Zustand:
- **Bereit / Laden (`idle`):** Grauer Indikatorpunkt (inkl. Ladehinweis `Mikrofon startet …` / `Audio-Eingang wird gewechselt …` sowie Bestätigung beim Zurücksetzen).
- **Einmessen (`calibrating`):** Pulsierender bernsteinfarbener Punkt (unter `prefers-reduced-motion: reduce` ohne Puls-Animation) mit Fortschrittsanzeige (`Automatik lernt Pegel an (65 %) …`) oder Sprach-Wartehinweis.
- **Mikrofon aktiv (`active`):** Rot leuchtender Punkt (inkl. Einmess-Zusammenfassung oder Hinweis beim Geräte-Fallback).
- **Testmodus aktiv (`test`):** Bernsteinfarbener Punkt.
- **Fehler (`error`):** Rot hervorgehobene Meldung bei:
  - Aufruf über `file://` oder fehlender `mediaDevices`-API
  - Verweigerter Mikrofon-Berechtigung (`NotAllowedError`)
  - Nicht vorhandenem Mikrofon (`NotFoundError`)
  - Unerwartet unterbrochener Mikrofonverbindung (`ended`-Event auf Audio-Tracks)
  - Sonstigen Initialisierungsfehlern

### 7. PWA-Installation, animiertes Favicon & dynamische Dev-Versionierung

- **Installierbare Progressive Web App (PWA):** Mit [manifest.webmanifest](./manifest.webmanifest), [sw.js](./sw.js) und Apple-/Android-Meta-Tags lässt sich die App auf iOS („Zum Home-Bildschirm“), Android, macOS und Windows speichern und im Standalone-Modus sowie offline nutzen. Unterstützende Browser blenden zusätzlich den Button **„App installieren“** ein.
- **SVG-Iconset & animiertes Favicon:** Alle Icons basieren auf Vektor-Vorlagen der K.I.T.T.-VoiceBox auf dunklem Hintergrund ([icons/favicon.svg](./icons/favicon.svg), [icons/icon.svg](./icons/icon.svg), [icons/icon-maskable.svg](./icons/icon-maskable.svg), [icons/icon-monochrome.svg](./icons/icon-monochrome.svg)) samt gerenderten PNG-Fallbacks (`32 px`, `180 px`, `192 px`, `512 px`) für maximale Gerätekompatibilität. Das Favicon pulsiert animiert (reines CSS im SVG sowie Live-Canvas-Animation im Tab für Chromium/Safari, die bei aktivem Mikrofon/Testmodus direkt die VoiceBox spiegelt und `prefers-reduced-motion: reduce` respektiert).
- **GitHub Pages & dynamische Dev-Versionierung:**
  - Die Basisversion steht in [VERSION](./VERSION). Das Skript [scripts/update-version.mjs](./scripts/update-version.mjs) erzeugt daraus automatisch eine dynamische SemVer-Dev-Version im Format `<basis>-dev.<commitAnzahl>+<shortSha>` (z. B. `0.1.0-dev.2+17fae37`), schreibt [version.json](./version.json) inklusive ISO-Zeitstempel des letzten Commits und aktualisiert die Cache-Version in [sw.js](./sw.js).
  - Der GitHub-Actions-Workflow [.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml) baut und veröffentlicht die PWA bei jedem Push auf `main` automatisch auf GitHub Pages (alle Pfade sind relativ gehalten). In den Repository-Einstellungen unter *Settings → Pages* genügt als Quelle **„GitHub Actions“**.
  - Unten rechts blendet die App dezent die aktuelle Dev-Version sowie das Datum des letzten Commits ein (bei Hosting über `*.github.io` zusätzlich mit leichtgewichtigem GitHub-API-Fallback, falls Pages klassisch direkt aus einem Branch statt über Actions ausgeliefert wird).

---

## Technische Dokumentation & Architektur

### Projektstruktur

```text
KITT-VoiceBox/
├── index.html                          # Anwendung (CSS, HTML, JavaScript inkl. PWA- & Favicon-Integration)
├── manifest.webmanifest                # Web-App-Manifest (relative Pfade für GitHub Pages)
├── sw.js                               # Service Worker (Offline-Cache & dynamische Cache-Versionierung)
├── version.json                        # Generierte Dev-Versions- & Commit-Metadaten
├── VERSION                             # Basisversion für die dynamische Dev-Versionierung
├── .nojekyll                           # Deaktiviert Jekyll-Verarbeitung auf GitHub Pages
├── icons/                              # SVG-Iconset (VoiceBox auf dunklem Hintergrund) & PNG-Fallbacks
│   ├── favicon.svg                     # Animiertes SVG-Favicon
│   ├── icon.svg                        # Master-App-Icon (SVG)
│   ├── icon-maskable.svg               # Maskable-Icon (SVG, 80%-Safe-Zone)
│   ├── icon-monochrome.svg             # Monochromes Icon (Safari mask-icon / Android monochrome)
│   └── *.png                           # Generierte PNG-Fallbacks (32, 180, 192, 512 px)
├── scripts/
│   ├── update-version.mjs              # Erzeugt version.json, aktualisiert sw.js & baut _site/
│   └── generate-icons.sh               # Rendert PNG-Fallbacks aus den SVG-Vorlagen via rsvg-convert
├── .github/workflows/
│   └── deploy-pages.yml                # Automatisches GitHub-Pages-Deployment inkl. Dev-Versionierung
├── README.md                           # Projektbeschreibung und Dokumentation
├── IMPLEMENTATION_PLAN.md              # Phasenplan & Umsetzungsstatus
└── IMPLEMATION_AUTOMATIC_MODE.md       # Spezifikation des Automatik-Modus
```

### Signal- und Render-Pipeline

Die gesamte Aktualisierung läuft in einer einzigen `requestAnimationFrame`-Schleife (`animationLoop`), gekapselt in einer IIFE (`(() => { 'use strict'; ... })()`):

```text
Audioquelle (Mikrofon via Web Audio API  ODER  Testmodus-Synthesizer)
        │
        ▼
Signalanalyse (computeTargetLevels – liest ausschließlich aus settings-Cache)
  ├── RMS-Modus:  Float32-RMS (computeRms) + exponentieller Nachlauf (smoothSideFollow)
  └── FFT-Modus:  sampleRate-abhängige Bänder (60–250 / 250–2500 / 2500–8000 Hz, fftSize 1024)
                  Option A (symmetrisch) oder Option B (Equalizer L/M/R)
        │
        ▼
Dynamik-Vorverarbeitung (applyGateAndGain)
  └── Noise-Gate + Normierung + Gain + Soft-Knee-Sättigung ab 0.75 (tanh)
        │
        ▼
Zeitliche Glättung (smoothValue)
  └── Exponentieller Attack-/Release-Filter: coeff = 1 - exp(-dtMs / tau)
      (mit Dämpfung >= 120 ms / >= 350 ms bei prefers-reduced-motion: reduce)
        │
        ▼
Diff-basiertes LED-Rendering (renderAll → renderColumn)
  └── Berechnung pro Segment aus Distanz zur Mitte + gecachtem state.standbyDim
      → Aktualisierung der CSS-Variable --level (0.000 .. 1.000) nur bei Änderung
```

### Wichtige Implementierungsdetails

- **Keine Doppelglättung, dBFS-Dynamik & zuverlässiger Audio-Graph:** Beim `AnalyserNode` werden `smoothingTimeConstant = 0`, `fftSize = 1024`, `minDecibels = -80` und `maxDecibels = -20` gesetzt, während der RMS-Pegel logarithmisch (`-55 .. -12 dBFS`) normiert wird. Der `AudioContext` wird synchron im Benutzer-Event erzeugt/entsperrt und der `AnalyserNode` über einen stummen `GainNode` (`gain = 0`) an `audioCtx.destination` gekoppelt, damit der Audio-Graph ohne Rückkopplung aktiv bleibt.
- **Konsole / Debug-Telemetrie (`[KITT-VoiceBox]`):** Status-, Modus-, Geräte-, Automatik- (`[Auto]`) und Einstellungsänderungen sowie gedrosselte Pegel-Logs (`[Level]`, inkl. `auto`-Phase, `intensity`, `effGate`, `effGain`, Roh-RMS, dBFS, normiertem Pegel, Ziel-/LED-Pegeln und Diagnosehinweis bei unterdrückten Signalen) werden per `console.log` ausgegeben und lassen sich zur Laufzeit über `window.__kittDebug` (`enabled`, `levelIntervalMs`) steuern.
- **Zero-DOM-Overhead im Render-Loop:** Alle Regler- und Auswahlwerte liegen im In-Memory-Objekt `settings`, und `--standby-dim` wird nur bei Initialisierung sowie Profilwechsel über `updateStandbyDim()` ausgelesen (0× `getComputedStyle()` und 0 DOM-Reads pro Frame). `renderColumn()` vergleicht jeden neuen Wert mit `segment.lastLevel`, sodass im Standby 0 DOM-Style-Writes stattfinden.
- **Stabile Frame-Zeiten:** `dtMs` wird pro Frame auf maximal `64 ms` begrenzt (`Math.min(64, now - state.lastFrameTime)`), sodass es nach Tab-Wechseln oder kurzen Hängern nicht zu abrupten Sprüngen kommt. Im Hintergrund-Tab pausiert `visibilitychange` automatisch den Testmodus-Loop.
- **GPU-optimiertes LED-Leuchten:** Jedes `.led`-Element hat ein statisches Hintergrund-Styling für den ausgeschalteten Zustand und ein `::after`-Pseudoelement für den aktiven Zustand (ohne `overflow: hidden`, damit der äußere Glow sichtbar bleibt). Im Render-Loop wird ausschließlich `--level` geändert, was über `opacity: clamp(0, var(--level), 1)` und `will-change: opacity` ohne Layout-Reflows gerendert wird.
- **Sauberes Aufräumen & BFCache-Unterstützung:** Beim Stoppen des Mikrofons (`stopAudioStream`), bei unerwartetem Track-Abbruch (`ended`) sowie beim Verlassen der Seite (`pagehide` statt `beforeunload`) werden `requestAnimationFrame` abgebrochen, der `MediaStreamAudioSourceNode` getrennt, alle Mikrofon-Tracks inkl. Event-Listenern gestoppt und der `AudioContext` geschlossen. Bei Rückkehr aus dem Back-Forward-Cache synchronisiert `pageshow` UI, Geräteliste und Render-Loop automatisch.

### Code-Gliederung in [index.html](./index.html)

| Bereich | Inhalt |
| --- | --- |
| `<style>` – Design-Variablen & Profile | CSS Custom Properties für `:root` (Classic), `[data-profile='night']` und `[data-profile='high-contrast']`. |
| `<style>` – Bezel & LED-Matrix | Gehäuseoptik, Ausrichtungs-Modi (`data-align`), ungeclippte LED-Segmente und `--level`-Leuchtschicht. |
| `<style>` – Steuerleiste, Display-Modus & A11y | Control-Panel, Responsive Grid, Minimal-Ansicht (`data-display-mode="minimal"`), `#displayModeBar`, Statuszustände, `@media (max-width: 420px)` und `@media (prefers-reduced-motion: reduce)`. |
| `<body>` | Semantisches Markup mit `#voiceBoxBezel`, leerem `#ledMatrix`-Container, `.control-panel` und `#displayModeBar`. |
| `<script>` – Konfiguration & Matrix | `COLUMN_CONFIG`, `AUDIO_CONFIG`, `DEFAULT_SETTINGS`, `buildLedMatrix()` (53 Segmente mit `lastLevel`-Cache per `DocumentFragment`). |
| `<script>` – Audio & Analyse | `computeFrequencyBands()`, `computeRms()` (Float32 + Byte-Fallback), `averageBand()`, `applyGateAndGain()` (Soft-Knee), `smoothValue()`, `smoothSideFollow()`, `computeTargetLevels()`. |
| `<script>` – Rendering & Loop | `updateStandbyDim()`, `renderColumn()`, `renderAll()`, `animationLoop()`. |
| `<script>` – Geräte, Lifecycle & UX | `refreshAudioDevices()`, `startMicrophone()`, `toggleMicrophone()`, `stopAudioStream()`, `handleStreamEnded()`, `toggleTestMode()`, `setDisplayMode()`, `toggleFullscreen()`, `loadSettings()`, `saveSettings()`, `resetSettings()`, `syncUiFromControls()`, `bindEvents()`. |

---

## Anpassung & Erweiterung

Da der Code klar modularisiert ist, lassen sich Anpassungen direkt in [index.html](./index.html) vornehmen:

- **LED-Anzahl pro Säule ändern:** In `COLUMN_CONFIG` die Werte für `count` (aktuell `16 / 21 / 16`) anpassen – die symmetrische Mittelpunktsberechnung in `renderColumn()` skaliert automatisch mit.
- **Eigene Farbprofile hinzufügen** (z. B. ein gelbes *K.A.R.R.*-Profil): Einen neuen `[data-profile='...']`-Block mit den `--led-*`- und `--bezel-*`-Variablen im `<style>`-Bereich anlegen, eine passende `<option>` in `#selectProfile` ergänzen und den Profilnamen in `ALLOWED_OPTIONS.profile` aufnehmen.
- **Frequenzbänder & Dynamik feinjustieren:** In `AUDIO_CONFIG` lassen sich `bandsHz` (`60–250 Hz`, `250–2500 Hz`, `2500–8000 Hz`), `fftSize` (`1024`), `minDecibels`/`maxDecibels` (`-80`/`-20`), `rmsMinDb`/`rmsMaxDb` (`-55`/`-12`), `softKneeStart` (`0.75`) sowie die Mindestwerte für `prefers-reduced-motion` zentral anpassen.

---

## Browser-Kompatibilität

Erfordert einen aktuellen Desktop- oder Mobilbrowser mit Unterstützung für:
- Web Audio API (`AudioContext`, `AnalyserNode`, `getFloatTimeDomainData` mit `getByteTimeDomainData`-Fallback)
- Media Capture and Streams API (`navigator.mediaDevices.getUserMedia` & `enumerateDevices`) – nur für den Mikrofon-Modus
- CSS Custom Properties, `clamp()` und `prefers-reduced-motion`
- Optional: `localStorage` (Einstellungs-Persistenz) und Fullscreen API (Browser-Vollbild im Display-Modus)

Kompatibel mit aktuellen Versionen von Chrome, Edge, Firefox und Safari.
