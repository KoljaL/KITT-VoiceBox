# Implementierungsplan – K.I.T.T. Voice Box

Dieser Plan beschreibt die schrittweise Umsetzung aller identifizierten Fehlerbehebungen, Performance-Optimierungen, Audio-Verbesserungen sowie UX- und Barrierefreiheits-Erweiterungen für [index.html](./index.html) (inkl. begleitender Aktualisierung von [README.md](./README.md)).

Die Umsetzung ist bewusst in **5 aufeinander aufbauende Phasen** gegliedert, sodass nach jeder Phase eine voll funktionsfähige, testbare Version existiert.

---

## Übersicht der Phasen

| Phase | Fokus | Umfang | Status |
| --- | --- | --- | --- |
| **Phase 1** | Bugfixes & Stabilität | 5 Aufgaben (CSS-Glow, Race Condition, Symmetrie, Reload-Sync, `track.onended`) | ✅ Abgeschlossen (1.1–1.5) |
| **Phase 2** | Render- & Loop-Performance | 3 Aufgaben (`standbyDim`-Cache, Diff-Rendering, Settings-Cache) | ✅ Abgeschlossen (2.1–2.3) |
| **Phase 3** | Audio- & Signalverarbeitung | 4 Aufgaben (Hz-basierte FFT-Bins, Float-RMS, RMS/FFT-Balance, Nachlauf & Soft-Knee) | ✅ Abgeschlossen (3.1–3.4) |
| **Phase 4** | UX, Features & Barrierefreiheit | 4 Aufgaben (`localStorage` + Reset, Mikrofon-Auswahl, Display-Modus/Shortcuts, `reduced-motion` & `pagehide`) | ✅ Abgeschlossen (4.1–4.4) |
| **Phase 5** | Dokumentation & Verifikation | Abnahme-Checkliste & Update von [README.md](./README.md) | ✅ Abgeschlossen (5.1–5.2) |

### Status der Umsetzung

- **Phase 1 – Abgeschlossen:**
  - [x] **1.1** `overflow: hidden` von `.led` entfernt; äußerer LED-Glow in `classic`, `night` und `high-contrast` visuell geprüft.
  - [x] **1.2** `isRequestingMic`-Sperre, `requestToken`-Generation-ID, Ladezustand (`disabled` / `aria-busy`) und sofortige Bereinigung verwaister Streams/AudioContexts implementiert.
  - [x] **1.3** Frequenz-Belegung **Option A** im Mikrofon- und Testmodus auf echte Symmetrie (`lowRaw * 0.55 + highRaw * 0.45` für Links & Rechts) umgestellt; **Option B** bleibt L/M/R-Equalizer.
  - [x] **1.4** `syncUiFromControls()` beim Initialisieren (und bei `pageshow` aus dem BFCache) integriert.
  - [x] **1.5** `ended`-Event-Handler (`handleStreamEnded`) für Audio-Tracks registriert und in `stopAudioStream()` sauber wieder abgemeldet.
- **Phase 2 – Abgeschlossen:**
  - [x] **2.1** `state.standbyDim` eingeführt und über `updateStandbyDim()` nur bei Initialisierung (`syncUiFromControls()`) und Profilwechsel (`applyProfile()`) aktualisiert; `animationLoop()` nutzt direkt `state.standbyDim` ohne `getComputedStyle()` pro Frame.
  - [x] **2.2** Diff-basiertes LED-Rendering in `buildLedMatrix()` (`{ el, lastLevel }`) und `renderColumn()` umgesetzt, sodass `style.setProperty('--level', ...)` nur bei geänderten Werten ausgeführt wird (0 DOM-Style-Writes im Standby).
  - [x] **2.3** In-Memory-`settings`-Cache für alle Regler- und Auswahlwerte eingeführt, über `syncUiFromControls()` sowie alle `change`-/`input`-Handler (inkl. `#selectFreqLayout`) synchronisiert und in `animationLoop()` sowie `computeTargetLevels()` ohne DOM-Reads verwendet.
- **Phase 3 – Abgeschlossen:**
  - [x] **3.1** `AUDIO_CONFIG.fftSize` auf `1024` (512 Bins) erhöht und `computeFrequencyBands(sampleRate, fftSize, binCount)` für `sampleRate`-abhängige Frequenzbänder (`60–250 Hz`, `250–2500 Hz`, `2500–8000 Hz`, jeweils mindestens 1 Bin breit) implementiert und in `state.freqBands` zwischengespeichert.
  - [x] **3.2** `state.timeData` auf `Float32Array` + `getFloatTimeDomainData()` umgestellt (mit sauberem `Uint8Array`/`getByteTimeDomainData()`-Fallback) und `computeRms()` für direkte `[-1, 1]`-Samples optimiert.
  - [x] **3.3** `analyser.minDecibels = -75` und `analyser.maxDecibels = -15` gesetzt sowie die Band-Gewichtungen in Option A und Option B für ruhigen Standby und ausgewogene Aussteuerung zwischen RMS und FFT abgestimmt.
  - [x] **3.4** Exponentiellen, frame-rate-unabhängigen Nachlauf (`smoothSideFollow()`), Reset von `state.delayedSideLevel = 0` bei `#selectMode`-Wechsel sowie weiche Soft-Knee-Sättigung ab `0.75` (`tanh`-Kompression mit exakter `0` und sicherem Vollausschlag `>= 0.99`) in `applyGateAndGain()` umgesetzt.
- **Phase 4 – Abgeschlossen:**
  - [x] **4.1** `DEFAULT_SETTINGS`, `localStorage`-Persistenz (`kitt-voicebox:settings:v1`) mit Validierung/Grenzwert-Clamping in `loadSettings()`/`saveSettings()` sowie den **Zurücksetzen**-Button (`#btnReset`) inkl. Statusmeldung umgesetzt.
  - [x] **4.2** **Audio-Eingang**-Dropdown (`#selectMicDevice`), `refreshAudioDevices()` mit `enumerateDevices()` und `devicechange`-Listener, Live-Gerätewechsel im laufenden Mikrofonbetrieb sowie automatischen Fallback auf das Standard-Mikrofon bei `OverconstrainedError`/`NotFoundError` implementiert.
  - [x] **4.3** **Display-Modus** (`#btnDisplayMode`, `body[data-display-mode="minimal"]`, schwebende Steuerleiste `#displayModeBar` mit „Steuerung einblenden (Esc / F)“ und optionalem Browser-Vollbild) sowie globale Tastenkürzel (`F`, `Esc`, `M`, `T`) mit Schutz für Formularelemente und Modifier-Tasten umgesetzt.
  - [x] **4.4** `prefers-reduced-motion`-Erkennung (CSS-Transitions deaktiviert, Attack/Release auf mindestens `120 ms` / `350 ms` gedämpft), `pagehide`-Ressourcenfreigabe (inkl. BFCache-Wiederherstellung bei `pageshow`) sowie `visibilitychange`-Pause für den Testmodus ergänzt.
- **Phase 5 – Abgeschlossen:**
  - [x] **5.1** [README.md](./README.md) vollständig aktualisiert: echt symmetrische Option A vs. Equalizer Option B, neue Controls (Audio-Eingang, Zurücksetzen, Display-Modus & Vollbild), Tastenkürzel (`F`, `Esc`, `M`, `T`), lokale `localStorage`-Persistenz (`kitt-voicebox:settings:v1`), `sampleRate`-abhängige FFT-Bänder (`fftSize = 1024`, `-75..-15 dB`), Float-RMS mit Soft-Knee, Diff-Rendering, `pagehide`/BFCache und `prefers-reduced-motion`.
  - [x] **5.2** Abnahme-Checkliste über `http://localhost:8000` sowie `file://` vollständig verifiziert (CSS-Glow & Profile, Ausrichtungen & Mobile `< 420 px`, Testmodus & Mikrofon-Race-Condition-Schutz, Option-A-Symmetrie & Option-B-L/M/R-Trennung, RMS/FFT-Balance, Track-`ended`-Abbruch, `localStorage`-Persistenz/Reset, Audio-Gerätewechsel inkl. Fallback, Display-Modus & Tastenkürzel, 0 DOM-Writes/0 `getComputedStyle`-Aufrufe im Standby, `prefers-reduced-motion` sowie Tastaturbedienbarkeit).

---

## Phase 1: Kritische Bugfixes & Stabilität

### 1.1 LED-Glow-Clipping im CSS beheben
- **Problem:** `.led` hat `overflow: hidden;`, wodurch die äußeren `box-shadow`-Werte auf `.led::after` (`--led-glow-color`, `--led-glow-soft`) vollständig abgeschnitten werden.
- **Umsetzung in [index.html](./index.html):**
  - `overflow: hidden;` aus der Regel `.led` entfernen.
  - Prüfen, ob `.led::after` mit `inset: 0` und `border-radius: inherit` sauber bündig abschließt.
  - Visuell in allen drei Profilen (`classic`, `night`, `high-contrast`) prüfen, ob die Glow-Intensität der Nachbar-LEDs harmonisch wirkt (falls zu stark, `--led-glow-color` / `--led-glow-soft` leicht nachjustieren).
- **Akzeptanzkriterium:** Aktive LEDs erzeugen wieder einen sichtbaren äußeren roten Lichtschein; Unterschiede zwischen `classic`, `night` und `high-contrast` sind deutlich erkennbar.

### 1.2 Race Condition & Stream-Leak beim Mikrofonstart verhindern
- **Problem:** Während `await navigator.mediaDevices.getUserMedia(...)` aussteht, ist der Button nicht gesperrt und `state.sourceMode` bleibt `'idle'`. Doppelklicks oder ein paralleler Wechsel in den Testmodus können verwaiste `MediaStream`-Tracks erzeugen.
- **Umsetzung in [index.html](./index.html):**
  - Im `state`-Objekt eine Sperre / Generation-ID ergänzen (z. B. `isRequestingMic: false` und `requestToken: 0`).
  - Beim Start von `toggleMicrophone()`:
    - Falls `state.isRequestingMic === true`, sofort zurückkehren (oder laufende Anfrage per Token invalidieren).
    - `state.isRequestingMic = true`, `const token = ++state.requestToken`, Button über `updateButtons()` deaktivieren (`disabled = true`) oder klaren Ladezustand anzeigen.
  - Nach `await getUserMedia(...)` und `await audioCtx.resume()` prüfen, ob `token !== state.requestToken` (z. B. falls zwischenzeitlich der Testmodus gestartet wurde): In diesem Fall den neuen `stream` und `audioCtx` sofort schließen/stoppen und abbrechen.
  - In `toggleTestMode()` ebenfalls `state.requestToken += 1` hochzählen, damit eine noch offene Mikrofon-Anfrage beim Auflösen verworfen wird.
  - `finally`-Block stellt sicher, dass `state.isRequestingMic = false` und `updateButtons()` zuverlässig ausgeführt werden.
- **Akzeptanzkriterium:** Mehrfaches schnelles Klicken auf „Mikrofon starten“ sowie Wechsel in den Testmodus während des Berechtigungsdialogs hinterlassen keine offenen Audio-Tracks oder falschen Button-Zustände.

### 1.3 Frequenz-Belegung „Option A – Klassisch / Symmetrisch“ korrigieren
- **Problem:** Option A belegt aktuell Links = Tiefen, Mitte = Mitten, Rechts = Höhen und ist damit nicht symmetrisch, sondern nahezu identisch zu Option B.
- **Umsetzung in [index.html](./index.html):**
  - In `computeTargetLevels()` (sowohl im Mikrofon- als auch im Testmodus):
    - **Option A (`A` – Klassisch / Symmetrisch):**
      - Mitte = Sprach-Mitten (`midRaw * 1.15`).
      - Außen (Links **und** Rechts identisch) = gewichtete Kombination aus Tiefen und Höhen, z. B. `const sideRaw = lowRaw * 0.55 + highRaw * 0.45;` (beide äußeren Säulen erhalten denselben Zielwert für echte K.I.T.T.-Symmetrie).
    - **Option B (`B` – Equalizer L/M/R):**
      - Bleibt klassisches 3-Band-Layout: Links = Tiefen, Mitte = Mitten, Rechts = Höhen.
- **Akzeptanzkriterium:** Bei einem reinen Bass- oder hohen Testton schlagen in Option A beide äußeren Säulen symmetrisch aus; in Option B schlägt gezielt nur Links (Bass) bzw. Rechts (Höhen) aus.

### 1.4 UI- und DOM-Synchronisierung beim Laden (`syncUiFromControls`)
- **Problem:** Stellen Browser (z. B. Firefox) beim Reload Formularwerte wieder her, passen `data-align`, `data-profile`, `selectFreqLayout.disabled` und die Wert-Labels nicht zu den tatsächlichen Input-Werten.
- **Umsetzung in [index.html](./index.html):**
  - Eine dedizierte Funktion `syncUiFromControls()` erstellen, die alle UI-Zustände aus den aktuellen Control-Werten ableitet:
    - `selectFreqLayout.disabled = dom.selectMode.value !== 'freq'`
    - `ledMatrix.dataset.align = dom.selectAlign.value`
    - `document.documentElement.dataset.profile` passend zu `dom.selectProfile.value` setzen bzw. entfernen
    - Textlabels `valGain`, `valGate`, `valAttack`, `valRelease` aktualisieren
    - Gecachte Einstellungen & `standbyDim` aktualisieren (siehe Phase 2)
  - `syncUiFromControls()` einmalig bei der Initialisierung (vor dem ersten `renderAll()`) aufrufen.
- **Akzeptanzkriterium:** Nach Ändern mehrerer Regler/Dropdowns und anschließendem Soft-Reload stimmen Anzeige, CSS-Profile, Ausrichtung und Labels exakt mit den Control-Werten überein.

### 1.5 Abbruch eines aktiven Mikrofon-Streams behandeln (`ended`-Event)
- **Problem:** Wird das Mikrofon physisch getrennt oder die Berechtigung entzogen, bleibt die App im Status „Mikrofon aktiv“.
- **Umsetzung in [index.html](./index.html):**
  - Beim Starten des Mikrofons für jeden Audio-Track im `MediaStream` einen `ended`-Handler registrieren (`track.addEventListener('ended', handleStreamEnded)`).
  - In `stopAudioStream()` den Handler sauber wieder entfernen (damit ein manuelles Stoppen nicht die Fehlermeldung triggert).
  - In `handleStreamEnded()`:
    - Nur reagieren, wenn `state.sourceMode === 'mic'`.
    - `await stopAudioStream()`, `state.sourceMode = 'idle'`, `updateButtons()`.
    - Statusmeldung setzen: `setStatus('error', 'Mikrofonverbindung wurde unterbrochen. Bitte Gerät prüfen und erneut starten.')`.
- **Akzeptanzkriterium:** Bei entzogenem Mikrofonzugriff oder getrenntem Gerät wechselt die UI automatisch in den Fehler-/Idle-Zustand und setzt den Button zurück auf „Mikrofon starten“.

---

## Phase 2: Performance-Optimierung des Render-Loops

### 2.1 `standbyDim` cachen statt `getComputedStyle()` pro Frame
- **Umsetzung in [index.html](./index.html):**
  - `state.standbyDim` einführen und über `updateStandbyDim()` nur dann neu einlesen, wenn:
    1. die App initialisiert wird (`syncUiFromControls()`), oder
    2. das Profil über `#selectProfile` geändert wird.
  - In `animationLoop()` direkt `renderAll(state.standbyDim)` übergeben statt `readStandbyDim()` aufzurufen.
- **Akzeptanzkriterium:** `getComputedStyle()` wird im normalen Betrieb 0× pro Sekunde im Render-Loop aufgerufen.

### 2.2 Diff-basiertes LED-Rendering (unnötige DOM-Writes vermeiden)
- **Umsetzung in [index.html](./index.html):**
  - Beim Aufbau in `buildLedMatrix()` pro Segment-Objekt sowohl das DOM-Element als auch den zuletzt gesetzten Wert speichern: `{ el: led, lastLevel: '' }` (oder ein paralleles `Float32Array` pro Säule).
  - In `renderColumn()` den formatierten Wert (`finalLevel.toFixed(3)`) mit `lastLevel` vergleichen und `el.style.setProperty('--level', nextLevel)` **nur bei tatsächlicher Änderung** ausführen.
- **Akzeptanzkriterium:** Im Standby (sobald die LEDs abgeklungen sind) erfolgen 0 DOM-Style-Writes pro Frame.

### 2.3 Reglerwerte im Speicher cachen
- **Umsetzung in [index.html](./index.html):**
  - Ein `settings`-Objekt im Skript anlegen:
    ```js
    const settings = {
      mode: 'rms',
      freqLayout: 'A',
      align: 'center',
      profile: 'classic',
      gain: 1.8,
      gate: 0.06,
      attack: 35,
      release: 180,
      deviceId: '',
    };
    ```
  - Alle `change`-/`input`-Event-Handler (und `syncUiFromControls()`) aktualisieren `settings`.
  - `animationLoop()` und `computeTargetLevels()` lesen ausschließlich aus `settings` statt aus dem DOM (`parseFloat(dom.range...)`).
- **Akzeptanzkriterium:** Während der 60-fps-Animationsschleife finden keine DOM-Reads von Formularfeldern mehr statt.

---

## Phase 3: Audio- & Signalverarbeitungs-Verbesserungen

### 3.1 `sampleRate`-abhängige Frequenzbänder & höhere FFT-Auflösung
- **Problem:** Hart kodierte Bin-Indizes (`1–10`, `10–48`, `48–120`) bei `fftSize = 512` verschieben sich stark je nach Hardware-Samplerate (`44.1 kHz`, `48 kHz`, `96 kHz`) und sind im Bassbereich zu grob.
- **Umsetzung in [index.html](./index.html):**
  - `analyser.fftSize = 1024` (512 Frequenz-Bins, ~`46,9 Hz` pro Bin bei `48 kHz`, gute Balance aus Auflösung und niedriger Latenz).
  - Hilfsfunktion `computeFrequencyBands(sampleRate, fftSize, binCount)`:
    - Rechnet feste Ziel-Frequenzbereiche in gültige Bin-Indizes um (`Math.round(hz / (sampleRate / fftSize))`), geklemmt auf `[1, binCount]`:
      - **Tiefen / Bass:** `60 Hz – 250 Hz`
      - **Sprach-Mitten:** `250 Hz – 2500 Hz`
      - **Höhen / Brillanz:** `2500 Hz – 8000 Hz`
    - Sicherstellen, dass jedes Band mindestens 1 Bin breit ist (`end > start`).
  - Die berechneten Bin-Grenzen einmalig beim Initialisieren des `AudioContext` in `state.freqBands` speichern und in `computeTargetLevels()` verwenden.
- **Akzeptanzkriterium:** Die Bandaufteilung reagiert bei `44.1 kHz`, `48 kHz` und `96 kHz` auf die gleichen physikalischen Frequenzbereiche.

### 3.2 `Float32Array` & `getFloatTimeDomainData()` für präziseren RMS
- **Umsetzung in [index.html](./index.html):**
  - `state.timeData` als `new Float32Array(analyser.fftSize)` statt `Uint8Array` anlegen.
  - Im RMS-Zweig `state.analyser.getFloatTimeDomainData(state.timeData)` verwenden.
  - `computeRms(floatTimeArray)` vereinfachen: Samples liegen direkt im Bereich `[-1, 1]`, kein `(val - 128) / 128` mehr nötig.
  - *Hinweis zur Browser-Kompatibilität:* Alle modernen Browser unterstützen `getFloatTimeDomainData`; bei Bedarf Fallback auf `getByteTimeDomainData` beibehalten.
- **Akzeptanzkriterium:** Leise Sprachsignale werden ohne 8-Bit-Quantisierungsstufen und ohne DC-Offset sauber erfasst.

### 3.3 Ausgewogener Dynamikbereich zwischen RMS und FFT
- **Problem:** Mit den Web-Audio-Standards (`minDecibels = -100`, `maxDecibels = -30`) erzeugt ruhiges Raumrauschen im FFT-Modus bereits relativ hohe Werte, sodass dasselbe Noise-Gate im RMS-Modus gut passt, im FFT-Modus aber zu empfindlich wirkt.
- **Umsetzung in [index.html](./index.html):**
  - Beim Erzeugen des `AnalyserNode` praxisgerechtere dB-Grenzen setzen:
    ```js
    analyser.minDecibels = -75;
    analyser.maxDecibels = -15;
    ```
  - Die Band-Multiplikatoren in Option A und Option B anhand realer Sprache feinabstimmen, sodass ein Wechsel zwischen RMS und FFT bei Standard-Einstellungen (`Gain 1.8×`, `Gate 0.06`) ähnlich aussteuert.
- **Akzeptanzkriterium:** Beim Umschalten zwischen RMS und FFT leuchten die LEDs im ruhigen Raum nicht dauerhaft, und bei normaler Sprechlautstärke wird ein vergleichbarer Ausschlag erreicht.

### 3.4 Frame-Rate-unabhängiger Nachlauf & Soft-Knee-Dynamik
- **Umsetzung in [index.html](./index.html):**
  - **Nachlauf (`delayedSideLevel`):**
    - Lineares `Math.min(1, dtSec * rate)` durch exponentielle Glättung ersetzen:
      ```js
      const sideCoeff = 1 - Math.exp(-dtSec * rate);
      state.delayedSideLevel += (mainLevel - state.delayedSideLevel) * sideCoeff;
      ```
    - Beim Wechsel von `#selectMode` (`rms` ↔ `freq`) `state.delayedSideLevel = 0` zurücksetzen.
  - **Soft-Knee-Kompression in `applyGateAndGain()`:**
    - Hartes Clipping (`Math.min(1, scaled * gain)`) durch eine weiche Sättigungskurve ersetzen, z. B.:
      ```js
      const driven = scaled * gain;
      return Math.tanh(driven * 1.15); // oder sanftes Soft-Knee ab 0.75
      ```
    - Sicherstellen, dass `0` weiterhin exakt `0` ergibt und Vollausschlag (`>= 0.99`) bei kräftiger Sprache problemlos erreicht wird.
- **Akzeptanzkriterium:** Identisches Nachlaufverhalten auf 60-Hz- und 120-Hz-Displays; leise Silben sind gut sichtbar, laute Spitzen bleiben dynamisch statt hart abzuschneiden.

---

## Phase 4: UX-, Feature- & Barrierefreiheits-Erweiterungen

### 4.1 Einstellungen in `localStorage` speichern + Reset-Button
- **Umsetzung in [index.html](./index.html):**
  - Konstante `DEFAULT_SETTINGS` und Storage-Key `kitt-voicebox:settings:v1` definieren.
  - `loadSettings()`:
    - Liest JSON aus `localStorage` in einem `try/catch`-Block (Schutz bei deaktiviertem Storage / Private Mode).
    - Validiert jeden Wert gegen erlaubte Optionen bzw. `min`/`max`-Grenzen der Slider und übernimmt sie in die Controls.
  - `saveSettings()`:
    - Schreibt `settings` (ggf. leicht gedrosselt oder direkt bei `change`/`input`) sicher in `localStorage`.
  - **Reset-Button** (`#btnReset`, „Zurücksetzen“) in der Steuerleiste ergänzen:
    - Setzt alle Controls auf `DEFAULT_SETTINGS`, löscht den Eintrag aus `localStorage`, ruft `syncUiFromControls()` auf und meldet den Reset kurz in der Statuszeile.
- **Akzeptanzkriterium:** Individuelle Regler-, Modus- und Profil-Einstellungen bleiben nach dem Schließen und erneuten Öffnen erhalten und lassen sich per Klick sauber auf Standardwerte zurücksetzen.

### 4.2 Mikrofon-Auswahl (`enumerateDevices`)
- **Umsetzung in [index.html](./index.html):**
  - Im `.controls-grid` ein neues `<select id="selectMicDevice">` („Audio-Eingang“) hinzufügen, standardmäßig mit Option `Standard-Mikrofon` (`value=""`).
  - Hilfsfunktion `refreshAudioDevices()`:
    - Prüft `navigator.mediaDevices && navigator.mediaDevices.enumerateDevices`.
    - Filtert nach `device.kind === 'audioinput'`.
    - Befüllt das Dropdown mit den Gerätenamen (Fallback `Mikrofon 1`, `Mikrofon 2`, falls Browser Labels vor Berechtigung leer lässt).
    - Stellt sicher, dass die aktuell gewählte `settings.deviceId` erhalten bleibt (oder auf `""` zurückfällt, wenn das Gerät nicht mehr existiert).
  - `refreshAudioDevices()` aufrufen:
    - einmalig beim Start (sofern API verfügbar),
    - direkt nach erfolgreicher Mikrofon-Freigabe (erst dann geben Browser die echten Gerätenamen frei),
    - bei `navigator.mediaDevices.addEventListener('devicechange', refreshAudioDevices)`.
  - In `toggleMicrophone()`:
    - Falls `settings.deviceId` gesetzt ist, `{ deviceId: { ideal: settings.deviceId } }` (oder `{ exact }` mit Fallback auf Standardgerät bei `OverconstrainedError`) an `getUserMedia` übergeben.
  - Bei Wechsel von `#selectMicDevice` während `state.sourceMode === 'mic'`: laufenden Stream sauber neu mit dem gewählten Gerät starten.
- **Akzeptanzkriterium:** Nutzer mit mehreren Mikrofonen/Interfaces können das Eingabegerät direkt in der UI auswählen und im laufenden Betrieb wechseln.

### 4.3 Vollbild-/Display-Modus & Tastenkürzel
- **Umsetzung in [index.html](./index.html):**
  - **Display-Modus (Minimal-Ansicht):**
    - Button `#btnDisplayMode` („Display-Modus“) in `.action-buttons` hinzufügen.
    - Aktivierung setzt z. B. `data-display-mode="minimal"` am `<body>`:
      - `.control-panel` wird ausgeblendet, `.voice-box-bezel` wird groß und zentriert dargestellt (ggf. leichte Skalierung auf großen Bildschirmen).
      - Optional zusätzlich Browser-Fullscreen (`document.documentElement.requestFullscreen?.()`) anbieten oder separat schaltbar machen.
      - Ein dezenter, schwebender „Steuerung einblenden (Esc / F)“-Button (erscheint bei Mausbewegung/Fokus) sorgt dafür, dass man den Modus auch auf Touch-Geräten problemlos wieder verlassen kann.
  - **Tastenkürzel (`keydown`-Handler auf `window`):**
    - Ignorieren, wenn `event.target` ein `<input>`, `<select>`, `<textarea>` oder `<button>` ist (oder Modifier-Tasten wie `Ctrl`/`Meta`/`Alt` gedrückt sind).
    - `F`: Display-Modus umschalten.
    - `Escape`: Display-Modus verlassen (falls aktiv).
    - `M`: Mikrofon starten/stoppen.
    - `T`: Testmodus starten/stoppen.
- **Akzeptanzkriterium:** Das LED-Display lässt sich ablenkungsfrei ohne Steuerleiste betreiben und per Tastatur wie auch per Maus/Touch jederzeit wieder verlassen.

### 4.4 Barrierefreiheit (`prefers-reduced-motion`) & `pagehide`
- **Umsetzung in [index.html](./index.html):**
  - **`prefers-reduced-motion`:**
    - In JavaScript `const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')` abfragen und Änderungen per `addEventListener('change', ...)` beobachten.
    - Bei aktivem `reduced-motion`:
      - Minimale Attack-/Release-Werte sanft nach oben begrenzen (z. B. `attack >= 120 ms`, `release >= 350 ms`), um starkes Flackern zu vermeiden.
      - Im CSS unter `@media (prefers-reduced-motion: reduce)` Transitions der Buttons abschalten.
  - **Lebenszyklus-Event (`pagehide` statt `beforeunload`):**
    - Den `beforeunload`-Listener durch `pagehide` ersetzen (`window.addEventListener('pagehide', ...)`), um Ressourcen zuverlässiger auf iOS/Safari freizugeben und den Back-Forward-Cache nicht zu blockieren.
    - Optional zusätzlich `visibilitychange` beobachten: wenn Tab im Hintergrund ist und der Testmodus läuft, unnötige Berechnung pausieren (Mikrofon-Status bleibt erhalten).
- **Akzeptanzkriterium:** Bei aktivierter OS-Option „Bewegung reduzieren“ reagiert die Voice Box deutlich ruhiger ohne schnelles Flackern; Verlassen der Seite gibt Audio-Ressourcen zuverlässig frei.

---

## Phase 5: Dokumentation & Verifikation

### 5.1 Dokumentation aktualisieren
- [README.md](./README.md) um alle Änderungen ergänzen:
  - Beschreibung der echt symmetrischen Option A vs. Equalizer Option B.
  - Neue Controls: Audio-Eingang, Zurücksetzen-Button, Display-Modus & Tastenkürzel (`F`, `Esc`, `M`, `T`).
  - Hinweis auf lokale Speicherung der Einstellungen (`localStorage`), `sampleRate`-abhängige FFT-Bänder (`fftSize = 1024`), Float-RMS und `prefers-reduced-motion`.

### 5.2 Manuelle Test- & Abnahme-Checkliste
Vor Abschluss sollten alle Punkte über einen lokalen Server (`http://localhost:8000`) sowie direkt via `file://` geprüft werden:

1. **Visuell (CSS & Profile):**
   - [x] Äußerer LED-Glow ist sichtbar und wechselt sauber zwischen `classic`, `night` und `high-contrast`.
   - [x] Alle Ausrichtungen (`center`, `top`, `bottom`) und Mobile-Ansicht (`< 420 px`) sind sauber dargestellt.
2. **Audio & Modi:**
   - [x] Testmodus läuft über `file://` und `http://localhost` fehlerfrei.
   - [x] Mikrofon startet/stoppt sauber; Doppelklick während Berechtigungsdialog erzeugt keinen Leak.
   - [x] Option A schlägt bei Bass- und Höhensignalen symmetrisch aus; Option B trennt sauber L/M/R.
   - [x] Umschalten zwischen RMS und FFT liefert bei Standard-Settings konsistente Pegel.
   - [x] Trennen/Entziehen des Mikrofons setzt UI sauber auf Fehler/Idle zurück.
3. **Persistence & Features:**
   - [x] Geänderte Regler und Dropdowns bleiben nach Reload erhalten; „Zurücksetzen“ stellt Standardwerte wieder her.
   - [x] Wechsel des Audio-Eingangsgeräts funktioniert im Idle- und Aktiv-Zustand.
   - [x] Display-Modus & Tastenkürzel (`F`, `Esc`, `M`, `T`) funktionieren, ohne Formular-Eingaben zu stören.
4. **Performance & Barrierefreiheit:**
   - [x] DevTools Performance-Profil zeigt im Standby keine unnötigen Style-Recalculations / DOM-Writes.
   - [x] `prefers-reduced-motion: reduce` (im Browser-DevTools emulierbar) dämpft schnelles Flackern spürbar.
   - [x] Komplette Steuerung ist per Tastatur (`Tab`, `Enter`, Pfeiltasten) bedienbar.
