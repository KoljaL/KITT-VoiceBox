# Konzept & Implementierungsplan – Automatik-Modus & Intensitätsregler (`AUTO_MODE_PLAN.md`)

Dieses Dokument beschreibt das Fachkonzept, das Signalverarbeitungs-Modell (DSP), die UI/UX-Integration sowie den schrittweisen Implementierungsplan für einen **selbstkalibrierenden Automatik-Modus** inklusive **Intensitätsregler** für die K.I.T.T. Voice Box in [index.html](./index.html) (mit begleitender Dokumentation in [README.md](./README.md)).

---

## 1. Zielsetzung & Funktionsidee

Mikrofone, Raumakustik, Sprechabstand und Browser-DSP unterscheiden sich stark (z. B. internes MacBook-Mikrofon vs. USB-Kondensatormikrofon vs. Headset, Chrome vs. Firefox). Statt `Gain`, `Noise-Gate`, `Attack` und `Release` manuell aufeinander abstimmen zu müssen, übernimmt der **Automatik-Modus** diese Kalibrierung selbstständig:

1. **Kurze Anlernphase (~3,5 s):** Misst Grundrauschen und Sprachdynamik ein und berechnet daraus Parameter für eine lebendige, authentische K.I.T.T.-Animation (ruhiger Standby in Pausen, knackige Silben im mittleren/oberen Drittel, kein dauerhaftes Kleben am Anschlag).
2. **Sanfte Langzeit-Adaption (ohne Pumpen):** Passt sich im laufenden Betrieb langsam an veränderte Sprechlautstärke oder Mikrofonabstände an – aktualisiert den Sprachpegel aber **nur während aktiver Sprache**, sodass in Sprechpausen niemals Hintergrundrauschen hochgezogen wird.
3. **Intensitätsregler (`25 % – 200 %`, Standard `100 %`):** Erlaubt es, die automatisch eingemessene Animation mit einem einzigen Regler gezielt abzuschwächen (dezentes Pulsieren) oder kräftig anzufeuern (dramatischer Vollausschlag mit stärkerer Mitnahme der Seitensäulen).

---

## 2. Signalverarbeitungs-Modell (DSP-Architektur)

### 2.1 Gemeinsame Messgröße für RMS- und Frequenz-Modus
Damit die Automatik sowohl im Modus **Lautstärke (`rms`)** als auch im Modus **Frequenz (`freq`)** konsistent arbeitet und ein Moduswechsel kein erneutes Einmessen erzwingt, erfasst der Kalibrator pro Frame zwei normierte Vor-Gate-Leitwerte (`0..1`):

- **RMS-Leitwert (`leadRms`):** Der bereits logarithmisch über dBFS (`-55 .. -12 dBFS`) normierte Wert `normalizedRms`.
- **FFT-Leitwert (`leadFreq`):** Im Mikrofonbetrieb wird `analyser.getByteFrequencyData(state.freqData)` während der Anlernphase (bzw. im `freq`-Modus) ausgewertet; als Referenz dient das sprachdominante Maximum `max(lowBalanced, midBalanced * 1.05, highBalanced)`. *(Alternativ lässt sich `leadFreq` im reinen `rms`-Betrieb bei einem späteren Wechsel auf `freq` über ein kurzes Nachlernen von 1,5 s oder paralleles Messen während der Kalibrierung bereitstellen – empfohlen wird paralleles Messen in der 3,5-s-Anlernphase.)*

### 2.2 Zweistufiger Automatik-Zustandsautomat

```text
[Mikrofon / Testmodus startet mit Auto = EIN]  oder  [Klick auf „Neu einmessen“]
                     │
                     ▼
      ┌──────────────────────────────┐
      │  1. CALIBRATING (Anlernen)   │  Dauer: ~3,5 s (Ringpuffer, z. B. 240 Frames)
      │  Sammelt Rausch- & Sprach-   │  Wartet bei Stille bis min. ~1,2 s Sprache
      │  verteilung (P20 / P92)      │  erkannt wurde (Max-Timeout: 10 s → Fallback)
      └──────────────┬───────────────┘
                     │ Berechnet initiale Werte für Gate, Gain, Attack, Release
                     ▼
      ┌──────────────────────────────┐
      │  2. TRACKING (Aktiv/Stabil)  │  Sanfte Nachführung nur bei aktiver Sprache
      │  Noise-Floor in Ruhephasen,  │  (Voice-Activity-Gating verhindert Pumpen)
      │  Speech-Peak nur bei Sprache │  + Echtzeit-Modulation über Intensitätsregler
      └──────────────────────────────┘
```

#### Phase A: Anlernphase (`CALIBRATING`)
- **Speichereffizienz:** Vorallozierter Ringpuffer `Float32Array(256)` + temporäres Sortier-Array `Float32Array(256)` (einmalig bei Initialisierung angelegt → **0 Heap-Allokationen im Render-Loop**).
- **Übergangsverhalten während der 3,5 s:** Bereits ab Frame 1 reagiert die Voice Box sichtbar (gleitender Übergang von sicheren Startwerten `gate = 0.06`, `gain = 1.8` hin zu den laufend geschätzten Perzentilen), sodass das Display während des Anlernens nicht einfriert.
- **Perzentil-Auswertung (alle ~250 ms und beim Abschluss):**
  - `noiseFloor = percentile(samples, 0.20)` (20. Perzentil = typisches Raum-/Grundrauschen in kurzen Sprechpausen).
  - `speechPeak = percentile(samples, 0.92)` (92. Perzentil = kräftige normale Sprachsilben ohne seltene Ausreißer wie Husten/Klopfen).
  - `dynamicSpan = speechPeak - noiseFloor`.
- **Sprach-Prüfung (Stille-Schutz):**
  - Ist `dynamicSpan < 0.07` und `speechPeak < 0.14` (Nutzer hat noch nicht gesprochen), bleibt der Status auf *„Automatik wartet auf Sprache – bitte kurz normal sprechen …“*, bis genügend aktive Frames (`> noiseFloor + 0.06`, ca. `1,2 s` kumuliert) gesammelt wurden oder nach `10 s` ein sauberer Fallback auf ausgewogene Standardwerte erfolgt.

#### Phase B: Berechnung der Basis-Parameter (`computeAutoBaseParams`)
Ziel ist ein **visueller Sweet-Spot** von `targetSweetSpot = 0.82` (entspricht ca. 17 von 21 Segmenten bei betonten Silben, mit Reserve bis 21 Segmenten über das bestehende Soft-Knee ab `0.75`):

1. **Basis-Gate (`baseGate`):**
   ```js
   // Liegt sicher über dem Grundrauschen (+0.025 Sicherheitsabstand), geklemmt auf Slider-Grenzen
   const baseGate = clamp(noiseFloor * 1.25 + 0.025, 0.01, 0.35);
   ```
2. **Basis-Gain (`baseGain`):**
   ```js
   const usableSpan = Math.max(0.08, speechPeak - baseGate);
   const rawAutoGain = (0.82 * (1 - baseGate)) / usableSpan;
   const baseGain = clamp(rawAutoGain, 0.6, 5.0);
   ```
3. **Basis-Attack & Basis-Release (`baseAttack`, `baseRelease`):**
   - Aus der mittleren Anstiegsgeschwindigkeit (`transientRate`) der Hüllkurve abgeleitet:
     - Schnelle, perkussive Sprache → `baseAttack ≈ 25 ms`, `baseRelease ≈ 160 ms` (knackige Silbentrennung).
     - Ruhigere, getragene Sprache → `baseAttack ≈ 35–45 ms`, `baseRelease ≈ 190–220 ms` (weiches K.I.T.T.-Schwingen).

#### Phase C: Laufende Fein-Adaption (`TRACKING`)
Damit die Anzeige auch nach der Anlernphase stabil bleibt, wenn man lauter/leiser spricht, ohne in Pausen zu pumpen:
- **Sprachaktiv (`rawLevel > effectiveGate + 0.03`):**
  - `speechPeak` folgt langsam asymmetrisch (`tauUp = 3.5 s` bei lauterer Stimme, `tauDown = 12.0 s` bei dauerhaft leiserer Stimme).
- **Sprechpause (`rawLevel <= effectiveGate`):**
  - `speechPeak` bleibt **eingefroren** (`0` Drift nach unten → verhindert jegliches Hochziehen von Rauschen in Pausen!).
  - `noiseFloor` adaptiert nur sehr langsam (`tauNoise = 8.0 s`) und ist nach oben auf `Math.min(0.28, speechPeak * 0.55)` gedeckelt.

---

### 2.3 Wirkweise des Intensitätsreglers (`intensity`: `0.25` bis `2.00` / `25 %` bis `200 %`)

Der Intensitätsregler (`#rangeIntensity`, Standard `1.00` = `100 %`) wirkt als mehrdimensionaler Ausdrucks-Multiplikator auf die Parameter. Bei `100 %` gelten exakt die optimal eingemessenen Werte:

| Teil-Aspekt                   | Formel (mit `intensity` $\in [0.25, 2.00]$)                                                   | Visuelle Wirkung                                                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Effektiver Gain**        | `effGain = clamp(baseGain * Math.pow(intensity, 0.95), 0.3, 7.5)`                             | Steuert direkt die Ausschlaghöhe der LED-Säulen. *(Im Auto-Modus darf `effGain` intern leicht über `5.0×` hinaus bis `7.5×` reichen, falls jemand bei sehr leisem Mikrofon `200 %` wählt.)* |
| **2. Effektives Gate**        | `gateShift = (1 - intensity) * 0.035`<br>`effGate = clamp(baseGate + gateShift, 0.005, 0.40)` | Bei **> 100 %** öffnet das Gate minimal früher (auch leise Nebensilben blitzen auf); bei **< 100 %** schließt es etwas strenger (nur Hauptsilben leuchten).                                 |
| **3. Äußere Säulen-Kopplung** | `sideScale = clamp(0.75 * (0.80 + 0.20 * intensity), 0.55, 0.92)`                             | Bei niedriger Intensität bleibt die Aktivität fokussiert in der Mittelsäule; bei hoher Intensität ziehen die 16er-Außensäulen kraftvoll mit.                                                |
| **4. Release-Modulation**     | `effRelease = clamp(Math.round(baseRelease * (0.85 + 0.15 * intensity)), 40, 600)`            | Höhere Intensität verleiht den Segmenten etwas mehr sattes Nachglühen; niedrigere Intensität lässt sie trockener abklingen.                                                                 |

> **Bonus für den Manuell-Modus:** Der Intensitätsregler kann auch bei deaktivierter Automatik aktiv bleiben (skaliert dann die manuell eingestellten Reglerwerte relativ zu `100 %`). So verhält sich die UI jederzeit konsistent und vorhersehbar.

---

## 3. UI- & UX-Design

### 3.1 Neue Bedienelemente in [index.html](./index.html)
1. **Aktionsleiste (`.action-buttons`) oder Modus-Steuerung:**
   - **Toggle-Button `#btnAuto`:** `Automatik: Ein` / `Automatik starten` (`aria-pressed="true|false"`, Tastenkürzel **`A`**).
   - **Button `#btnRecalibrate`:** `Neu einmessen` (`title="Anlernphase erneut starten (R)"`, Tastenkürzel **`R`**; nur sichtbar bzw. aktiv, wenn Automatik eingeschaltet ist).
2. **Neuer Regler im `.controls-grid` (prominent vor Gain/Gate platziert):**
   - **Intensität (`#rangeIntensity`):**
     - Bereich: `min="25"`, `max="200"`, `step="5"`, `value="100"` (in `%`).
     - Label `#valIntensity`: z. B. `100 %`.
3. **Verhalten der manuellen Dynamikregler (`Gain`, `Gate`, `Attack`, `Release`) bei aktiver Automatik:**
   - Während `settings.autoMode === true` aktiv ist, zeigen die Wert-Labels (`#valGain`, `#valGate`, `#valAttack`, `#valRelease`) live die aktuell wirksamen Automatik-Werte an (z. B. `Auto · 2.3×`, `Auto · 0.05`, `Auto · 30 ms`, `Auto · 175 ms`; gedrosselt auf ~4 UI-Updates/Sekunde, um 0 Layout-Thrashing zu garantieren).
   - Bewegt der Nutzer bewusst einen der vier Einzelregler (`input`-Event auf Gain/Gate/Attack/Release), übernimmt die App die aktuellen Automatik-Werte als neuen manuellen Ausgangspunkt und schaltet `autoMode` sanft auf `false` um (inkl. Hinweis in der Statuszeile: *„Manuelle Feinabstimmung übernommen (Automatik pausiert).“*). So sind die Regler nie „tot“ und man kann von einer eingemessenen Basis aus jederzeit manuell weiterfeilen!
  
4. Parameter für die Anlernphase einstellbar und Anlernphase jederzeit auslösbar. Sofern nicht anders definiert!

### 3.2 Statuszeile & visuelles Feedback
- Neuer Status-Typ `data-state="calibrating"` an `#statusBar` (z. B. sanft pulsierender bernstein-/cyanfarbener Indikatorpunkt):
  - Während des Einmessens: `Automatik lernt Pegel an (65 %) – bitte kurz normal sprechen …`
  - Bei Stille-Verlängerung: `Automatik wartet auf Sprachsignal – bitte kurz sprechen …`
  - Nach Abschluss: Wechsel zurück auf `active` (Mikrofon) bzw. `test` (Testmodus) mit Text: `Mikrofon aktiv – Automatik eingemessen (Gate 0.05 · Gain 2.4× · Intensität 100 %).`

### 3.3 Persistenz (`localStorage`) & Reset
- Erweiterung von `DEFAULT_SETTINGS` unter `kitt-voicebox:settings:v1`:
  - `autoMode: true` *(oder `false`, falls klassisches Verhalten Standard bleiben soll – Empfehlung: `true` für sofort optimale Out-of-the-Box-Erfahrung)*
  - `intensity: 100`
- Beim Laden aus `localStorage` bleiben `autoMode` und `intensity` erhalten; die eigentliche Mikrofon-Einmessung startet frisch beim Aktivieren des Mikrofons (da sich Umgebung/Gerät seit der letzten Sitzung geändert haben können).
- `#btnReset` setzt `autoMode`, `intensity` (`100 %`) sowie alle Basisregler auf `DEFAULT_SETTINGS` zurück und stößt bei laufendem Mikrofon eine frische Kalibrierung an.

---

## 4. Erweiterung des Debug-Loggings (`[KITT-VoiceBox]`)

Passend zum bestehenden Logging-System (`debugLog` & `flushLevelTelemetry`) wird eine eigene Kategorie **`[Auto]`** ergänzt:
- **`[Auto] Kalibrierung gestartet`** (Quelle `mic`/`test`, Dauer, Ziel-Sweet-Spot).
- **`[Auto] Zwischenstand / Warte auf Sprache`** (falls nach 3,5 s noch kein ausreichender Dynamikhub erkannt wurde).
- **`[Auto] Kalibrierung abgeschlossen`** mit vollem Statistik-Objekt: `{ noiseFloor, speechPeak, dynamicSpan, baseGate, baseGain, baseAttack, baseRelease, sampleCount }`.
- **`[Level]`-Erweiterung:** Zeigt im 500-ms-Intervall zusätzlich `auto=calibrating|tracking|off`, `intensity=100%` sowie die effektiven Werte `effGate` / `effGain` an, damit sofort nachvollziehbar ist, wie Automatik und Intensitätsregler eingreifen.

---

## 5. Schrittweiser Implementierungsplan (5 Phasen)

| Phase       | Fokus                                     | Umfang                                                                                                  |
| ----------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Phase 1** | Kalibrierungs- & Tracking-Engine          | Ringpuffer, Perzentil-Rechner, `CALIBRATING`/`TRACKING`-State-Machine, Stille-Fallback                  |
| **Phase 2** | Intensitäts-Mapping & Pipeline-Anbindung  | Mehrdimensionale `intensity`-Formeln in `computeTargetLevels()` & `animationLoop()`                     |
| **Phase 3** | UI, Controls, Shortcuts & Status-Feedback | `#btnAuto`, `#btnRecalibrate`, `#rangeIntensity`, Live-Labels, Auto→Manuell-Übergang, Shortcuts `A`/`R` |
| **Phase 4** | Persistenz & Debug-Telemetrie             | `localStorage`-Erweiterung, Reset-Integration, `[Auto]`- und `[Level]`-Konsolenausgaben                 |
| **Phase 5** | Verifikation & Dokumentation              | Randfall-Tests (Flüstern, laute Stimme, Raumlüfter, Moduswechsel) & Update von [README.md](./README.md) |

### Phase 1: Kalibrierungs- & Tracking-Engine
- **1.1** `AUTO_CONFIG` in [index.html](./index.html) definieren (`calibrationDurationMs: 3500`, `maxWaitForSpeechMs: 10000`, `minSpeechActiveMs: 1200`, `targetSweetSpot: 0.82`, `noisePercentile: 0.20`, `peakPercentile: 0.92`, `trackUpTauSec: 3.5`, `trackDownTauSec: 12.0`).
- **1.2** Vorallozierte TypedArrays (`calibRmsBuffer`, `calibFreqBuffer`, `calibScratchBuffer`, je `Float32Array(256)`) und `autoState`-Objekt (`phase: 'idle' | 'calibrating' | 'tracking'`, `elapsedMs`, `speechActiveMs`, `noiseFloor`, `speechPeak`, `baseGate`, `baseGain`, `baseAttack`, `baseRelease`) anlegen.
- **1.3** Hilfsfunktionen `computePercentile(buffer, count, p)`, `startAutoCalibration(reason)` und `updateAutoCalibration(dtSec, leadRms, leadFreq)` implementieren.
- **Akzeptanzkriterium:** Ohne jegliche GC-Allokation pro Frame berechnet die Engine nach 3,5 s Sprechen reproduzierbare Werte für `baseGate` und `baseGain` und friert in Sprechpausen zuverlässig ein.

### Phase 2: Intensitätsregler-Mathematik & Signal-Pipeline
- **2.1** Hilfsfunktion `getEffectiveDynamics()` erstellen, die abhängig von `settings.autoMode` und `settings.intensity` (`25..200`) die effektiven Werte `{ gate, gain, attack, release, sideScale }` liefert.
- **2.2** In `applyGateAndGain()` optional höhere interne Auto-Gain-Werte (bis `7.5×` bei `200 %` Intensität) sauber durch die bestehende `tanh`-Soft-Knee-Stufe führen.
- **2.3** `computeTargetLevels()` und `animationLoop()` auf `getEffectiveDynamics()` umstellen (inkl. Respektierung von `prefers-reduced-motion` für minimale Attack-/Release-Zeiten).
- **Akzeptanzkriterium:** Drehen am Intensitätsregler verändert spürbar und harmonisch Ausschlaghöhe, Silbenempfindlichkeit, Seitensäulen-Mitnahme und Nachglühen ohne hartes Clipping.

### Phase 3: UI-Integration, Tastenkürzel & UX-Feinschliff
- **3.1** HTML in [index.html](./index.html) erweitern:
  - `#btnAuto` und `#btnRecalibrate` in `.action-buttons` ergänzen.
  - `#rangeIntensity` (`25 % – 200 %`, Schrittweite `5 %`) inkl. `#valIntensity` im `.controls-grid` einfügen.
- **3.2** CSS für `.status-bar[data-state='calibrating']` (pulsierender Punkt, reduziert unter `prefers-reduced-motion: reduce`) und dezente Kennzeichnung der automatisch gesteuerten Regler ergänzen.
- **3.3** Gedrosselte Live-Anzeige (~`250 ms`) der berechneten Automatik-Werte in `#valGain`, `#valGate`, `#valAttack`, `#valRelease` sowie nahtlosen Übergang in den Manuell-Modus beim direkten Bewegen eines dieser vier Slider einbauen.
- **3.4** Tastenkürzel `A` (Automatik ein/aus) und `R` (Neu einmessen) im `keydown`-Listener registrieren.
- **Akzeptanzkriterium:** Vollständige Maus-, Touch- und Tastaturbedienbarkeit; klare Statusmeldungen während und nach der Anlernphase.

### Phase 4: `localStorage`-Persistenz & Debug-Logging
- **4.1** `DEFAULT_SETTINGS`, `loadSettings()`, `saveSettings()`, `resetSettings()` und `syncUiFromControls()` um `autoMode` und `intensity` erweitern (rückwärtskompatibel zu bestehenden gespeicherten `v1`-Einstellungen).
- **4.2** `[Auto]`-Logs für Start, Stille-Verlängerung, Abschluss und Moduswechsel sowie erweiterte `[Level]`-Telemetrie (`effGate`, `effGain`, `intensity`, `autoPhase`) integrieren.
- **Akzeptanzkriterium:** Einstellungen überleben Seiten-Reloads; die Browser-Konsole dokumentiert transparent sowohl die Einmessung als auch die laufende Pegelwirkung.

### Phase 5: Verifikation & Dokumentation
- **5.1** Testszenarien in Chrome & Firefox (macOS):
  - Leises Sprechen / größerer Mikrofonabstand → `baseGain` regelt hoch, LEDs erreichen trotzdem den Sweet-Spot.
  - Sehr lautes Sprechen nah am Mikrofon → `baseGain` regelt herunter, LEDs übersteuern nicht dauerhaft.
  - Hintergrundgeräusch (Lüfter / Tippen) vor Sprechbeginn → `baseGate` blendet Grundrauschen sauber aus; in späteren Sprechpausen kein Hochpumpen.
  - Intensitätsregler bei `50 %`, `100 %`, `150 %`, `200 %` im RMS- und FFT-Modus sowie im Testmodus prüfen.
- **5.2** [README.md](./README.md) um Dokumentation für Automatik-Modus, Anlernphase, Intensitätsregler und neue Shortcuts (`A`, `R`) ergänzen.