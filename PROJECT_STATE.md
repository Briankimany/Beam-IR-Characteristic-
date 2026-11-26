# Project State Snapshot

Repository: `D:\BACKED UP\SCHOOL\5\1\ECE 590\code`  
Branch context: `manual-direct`  
Snapshot date: 2026-11-26

This document records the current architecture and behavior of the hill-climb telemetry system. `INCOMING_CHANGES.md` remains the planning/change log; this file describes what exists in the tree now.

## 1. Modules

### 1.1 Firmware modules

| File | Role |
|---|---|
| `hillclimb/hillclimb.ino` | Arduino entry point. Defines global `SystemState sys`, implements `statePushReading()` and `runActiveMode()`, owns setup/loop, handles hardware buttons, and calls `scanService()`. |
| `hillclimb/config.h` | Pin map and fixed constants: timing defaults, sample counts, seek/climb/scan limits, noise thresholds, display timing, OLED settings. |
| `hillclimb/state.h` | Shared `Reading`, `Mode`, `Status`, and `SystemState` definitions, including `ST_SCANNING`. |
| `hillclimb/control.h` | Declares `runActiveMode(uint8_t reason)`. Implementation is in `hillclimb.ino`. |
| `hillclimb/measurement.h/.cpp` | ADC measurement engine: D9 modulation, RC settling model, 40-sample `RAW` capture, manual HIGH/LOW sampling, derived voltages, and `MAX` telemetry. |
| `hillclimb/motor.h/.cpp` | H-bridge direction control on D5/D6, timed pulses using Timer1 CTC plus an ISR, manual pulse state, and pulse width configuration from `FREQ`/`DUTY` or direct `WIDTH`. |
| `hillclimb/auto_climb.h/.cpp` | Hill-climb state machine: origin sample, seek forward/backward, choose direction, climb batches, smoothing, descent/reversal logic, return-to-best, and stop handling. |
| `hillclimb/scan.h/.cpp` | Manual vertical scan state machine: fixed `ACFG` seek-width pulses, UP pulse then sample, DOWN pulse then sample, emit scan events, and stop after the active sample. |
| `hillclimb/serial_console.h/.cpp` | Serial command parser and dispatcher for `HELP`, `START`, `STOP`, `STATUS`, `MODE`, `SAMPLE`, `FREQ`, `DUTY`, `WIDTH`, `SCFG`, `ACFG`, `MOTOR`, `MANUAL`, and `SCAN START|STOP`. |
| `hillclimb/telemetry.h/.cpp` | Serial event emitter for boot, mode, status, readings, RAW captures, pulses, scan start/sample/end, seek decisions, best/max, done, manual state, sampling config, and ACFG config. |
| `hillclimb/display.h/.cpp` | U8G2 SSD1306 128x64 OLED display for mode, status, DIFF, MAX, ON, OFF, and SCAN values. |

Key pins from `hillclimb/config.h`:

- `PIN_TRIG = 2`, trigger button.
- `PIN_MODE_BTN = 3`, mode toggle button.
- `PIN_MOD = 9`, sensor modulation / D9.
- `PIN_SENS = A0`, ADC sensor input.
- `PIN_A = 5`, motor direction A.
- `PIN_B = 6`, motor direction B.
- `PIN_POT = A1` is defined but not used in the current control path.

Key firmware constants:

- `VREF = 1.1f`, ADC reference used for mV conversion.
- `SAMPLE_N = 40`, auto/RAW capture length.
- `MANUAL_SAMPLE_N = 5`, default manual samples per D9 level.
- `MANUAL_SAMPLE_MAX = 10`.
- `SEEK_RUNS_N = 3`, default seek/return runs per side.
- `SEEK_RUNS_MAX = 5`.
- `DIR_PULSE_US = 150UL`, default seek pulse width when no `ACFG` has been applied.
- `SEEK_MAX_US = 50000UL`, maximum accepted seek pulse width.
- `CLIMB_MIN_US = 10UL`, minimum climb pulse width.
- `CLIMB_SMOOTH_N = 3`, median smoothing depth for climb decisions.
- `NOISE_V = 0.05f`, deadband for climb trend decisions.
- `NO_CHANGE_LIMIT = 1` and `DESCENT_CONFIRM = 1`, so a bad batch reverses immediately.
- `STAGE_RETURN_BEST = 3`, `STAGE_SCAN_UP = 4`, `STAGE_SCAN_DOWN = 5`, `REASON_BEST_REACHED = 4`.
- `SCAN_UP_DIR = -1` (`PIN_B` / D6 / LEFT), `SCAN_DOWN_DIR = 1` (`PIN_A` / D5 / RIGHT), `SCAN_PHASE_UP = 0`, `SCAN_PHASE_DOWN = 1`.

### 1.2 Web backend modules

| File | Role |
|---|---|
| `web/app.py` | Flask app, serial pump thread, REST endpoints, FFT/scan analysis, SSE stream, annotation handling, and log downloads. |
| `web/serial_manager.py` | Serial port discovery, connect/disconnect, TX/RX queue, reader thread, and command write path. |
| `web/parser.py` | Converts serial lines into typed event dictionaries and field payloads, including scan telemetry and `SCAN_TOP`. |
| `web/store.py` | Thread-safe in-memory history, current state snapshot, scan datasets, subscribers, and CSV/raw log persistence. |
| `web/scan.py` | NumPy-based vertical scan analysis: phase counts, cycle pairs, min/max/net, slope, and capture rate. |
| `web/requirements.txt` | Runtime dependencies: `Flask>=3.0`, `pyserial>=3.5`, `numpy>=1.24`, `scipy>=1.10`. |

### 1.3 Web frontend modules

| File | Role |
|---|---|
| `web/templates/index.html` | Page shell: top bar, tabs, connection strip, Analysis view, Live telemetry view, Manual bench view, and Scan view. |
| `web/static/app.js` | Event handling, REST/SSE client, state rendering, settings application, custom canvas charts, and Plotly scan charts. |
| `web/static/style.css` | Dark monospace dashboard theme, grid layouts, responsive breakpoints, badges, tables, chart cards, and scan grid. |
| `web/static/vendor/plotly.min.js` | Local Plotly.js 4.3.0 library used by the Scan view. |
| `web/static/vendor/plotly-LICENSE.txt` | License for the vendored Plotly.js bundle. |

## 2. Control Loops

### 2.1 Firmware main loop

`hillclimb.ino:83` runs the following loop continuously:

1. `consoleService()` — read serial bytes and dispatch complete commands.
2. Debounce mode/trigger buttons.
3. `runActiveMode(reason)` on trigger — stop current activity and start either hill-climb or sample mode.
4. `motorService()` — fallback completion check for active pulses.
5. `measurementService()` — D9 toggling, ADC sampling, and capture completion.
6. `autoClimbService()` — advance the hill-climb state machine.
7. `scanService()` — advance the manual vertical scan state machine.
8. `displayService()` — redraw OLED at `DISPLAY_MS` intervals when motor/measurement are idle.

Mode button toggles between `MODE_SAMPLE` and `MODE_HILL` when scan is inactive; while scanning, mode changes are rejected. It calls `autoClimbStop(3)`, stops motor/measurement, emits `MODE` and `STATUS`, and refreshes the OLED.

`runActiveMode(reason)` in `hillclimb.ino:21`:

- Returns immediately when `scanActive()` is true.
- Calls `autoClimbStop(reason)`.
- Calls `motorStop()` and `measurementCancel()`.
- Sets `sys.status = ST_IDLE`.
- Starts `autoClimbStart()` in hill mode, otherwise `measurementStart()`.

### 2.2 Measurement / sampling loop

`measurementService()` in `hillclimb/measurement.cpp:273` has two paths:

- Manual capture (`measurementStartManual()`):
  - D9 starts HIGH.
  - Wait `currentSettleUs()` before taking each level's samples.
  - Take `manualCount` HIGH samples, then drive D9 LOW.
  - Wait settle again, take `manualCount` LOW samples.
  - Emit `EV,MSAMPLE,<ms>,<captureId>,<count>,...raw...,...mV...`.

- Auto/RAW capture (`measurementStart()`):
  - D9 toggles every `currentModHalfUs()`.
  - ADC samples every `currentSampleUs()` for `SAMPLE_N = 40` samples.
  - Each sample stores raw ADC, MOD phase tag, and validity bit.
  - A sample is valid when the time since the last MOD edge is at least `currentSettleUs()`.
  - `finish()` emits `RAW,<id>,<tagHex>,<validHex>,<dtUs>,...samples...`.
  - Valid ON and OFF samples are averaged, converted with `raw * 1.1 / 1023`, and stored in `sys.last`.
  - `diffV = onV - offV`.
  - `statePushReading(diffV)` updates `sys.maxDiff`; `EV,MAX` is emitted when the max increases.
  - `EV,READING` is emitted with ON, OFF, DIFF, transition mV, and validity.

Sampling model in `measurement.cpp:55`:

- `F_set = 1 / (R * C * X)`.
- `T_settle = 1 / F_set`.
- `t_sample = (F_set - 2 * F_dem) / (N_samp * F_dem * F_set)`.
- MOD half-period = `1 / (2 * F_dem)`.
- Validity requires `F_set > 2 * F_dem` and `T_settle < MOD half-period`.
- Defaults: `R = 1,000,000 Ω`, `C = 10 nF`, `X = 1`, `F_dem = 10 Hz`, `N_samp = 16`, giving `F_set = 100 Hz`, `T_settle = 10 ms`, `t_sample = 5 ms`.

### 2.3 Motor pulse loop

`motorPulse(dir, us)` drives one side HIGH and the other LOW, records `pulseStartUs` and `pulseWidthUs`, marks `active = true`, and starts Timer1 in CTC mode.

- Timer1 ISR `ISR(TIMER1_COMPA_vect)` stops the timer and calls `finishPulse()`.
- `motorService()` also calls `finishPulse()` if elapsed time reaches `pulseWidthUs`.
- `finishPulse()` drives D5 and D6 LOW, clears active/manual flags, and resets direction.
- Manual pulses set `manualPulse = true` so `consoleService()` can emit a new `MANUAL` state when complete.

Prescaler selection in `startPulseTimer()`:

- `us <= 32767`: prescaler 8, ticks `us * 2`.
- `us <= 262143`: prescaler 64, ticks `(us + 3) / 4`.
- Otherwise: prescaler 256, ticks `(us + 15) / 16`, capped at 1,048,575 us.
- OCR1A is set to `ticks - 1`.

### 2.4 Auto-climb control loop

`autoClimbService()` in `hillclimb/auto_climb.cpp:159` implements the state machine.

States:

- `AC_IDLE`, `AC_DONE`: no work.
- `AC_ORIGIN_SAMPLE`: take baseline reading, call `updateBest()`, reset seek index.
- `AC_FWD_PULSE` / `AC_FWD_WAIT` / `AC_FWD_SAMPLE`: apply `seekPulseUs` in `seekDir`, measure, store `fwd[i]`.
- `AC_RETURN`: return the forward travel with `returnCount` pulses of `-seekDir`.
- `AC_REV_PULSE` / `AC_REV_WAIT` / `AC_REV_SAMPLE`: apply `seekPulseUs` in `-seekDir`, measure, store `rev[i]`.
- `AC_DECIDE`: compute average `D = mean(fwd[i] - rev[i])`, choose `climbDir`, set status `ST_CLIMBING`, emit `SEEKDIR`, reset climb power/index.
- `AC_CLIMB_PULSE` / `AC_CLIMB_WAIT` / `AC_CLIMB_SAMPLE`: apply climb pulses in batches of `seekRuns`, measure, smooth, update best, and decide whether to continue, reverse, or return.
- `AC_RETURN_BEST` / `AC_RETURN_BEST_WAIT`: walk back toward `bestPositionUs` in `seekPulseUs` steps until within `CLIMB_MIN_US`, then finish with `REASON_BEST_REACHED`.

Direction decision:

- `D` is averaged over `seekRuns`, not hardcoded to three.
- `climbDir = seekDir` when `D > 0`, otherwise `-seekDir`.
- `prevDiff` is set from the current smoothed value after the seek phase.

Best tracking:

- `recordReading()` shifts a 3-sample `smoothBuf` and returns `currentSmooth()`.
- `currentSmooth()` returns the median of the three samples once full.
- `updateBest(v)` compares the smoothed value with `bestRunDiff`, then stores `bestPositionUs` and emits `EV,BEST,<ms>,<bestMv>,<bestPosUs>,<posUs>`.

Climb decision after each batch:

- `d = v - prevDiff`, then `prevDiff = v`.
- `d > NOISE_V`: keep direction and continue.
- `d < -NOISE_V`: count descent; with `DESCENT_CONFIRM = 1`, reverse direction and halve `pulse`, clamped to `CLIMB_MIN_US`.
- Within noise: increment stall; with `NO_CHANGE_LIMIT = 1`, reverse direction immediately.
- If descent happens when `pulse <= CLIMB_MIN_US`, transition to `AC_RETURN_BEST`.

Stop logic:

- `autoClimbStop(reason)` emits `EV,DONE` if active, sets `st = AC_IDLE`, stops motor, sets `ST_IDLE`, and emits status.
- `finishAuto(reason)` sets `ST_DONE`, emits `DONE` and status, then sets `st = AC_DONE`.
- Important current behavior: `EV,MAX` updates `sys.maxDiff` but does not directly stop climbing. The only automatic best-stop path is descent at the minimum pulse, then return-to-best. This explains why a run can keep applying pulses after a new global max is observed.

### 2.5 Vertical scan loop

`scanService()` in `hillclimb/scan.cpp` is a manual, gravity-assisted vertical scan. It does not use free fall and does not compensate for gravity. Equal fixed pulses make UP work against gravity and DOWN travel with gravity, so the net downward drift is the measured side effect.

States:

- `SCAN_ST_UP_PULSE` / `SCAN_ST_UP_WAIT` / `SCAN_ST_UP_SAMPLE`: apply a `-1` pulse on D6/PIN_B, wait for pulse completion, start a capture, then emit `EV,SCAN_SAMPLE`.
- `SCAN_ST_DOWN_PULSE` / `SCAN_ST_DOWN_WAIT` / `SCAN_ST_DOWN_SAMPLE`: apply a `+1` pulse on D5/PIN_A, wait for pulse completion, start a capture, then emit `EV,SCAN_SAMPLE`, and increment `cycleIndex`.

Pulse width is snapshotted from `autoClimbSeekUs()` at `SCAN START`, clamped to `CLIMB_MIN_US..SEEK_MAX_US`, and held constant for the entire scan. It does not follow `FREQ`, `DUTY`, or `WIDTH`.

Start/stop behavior:

- `SCAN START` rejects calls when scan is active, motor is busy, or measurement is busy.
- `SCAN STOP` sets `stopRequested`; the current capture completes and emits its sample, then `finishScan(1)` emits `EV,SCAN_END`, stops motor/measurement, returns status to IDLE, and does not start another pulse.
- `STOP` delegates to `scanStop()` whenever a scan is active.
- `SCAN TOP` is a web-side annotation only. The Mark top button logs `SCAN_TOP,<ms>` and records that the top was set manually; it does not move the motor.
- While scan is active, firmware rejects `SAMPLE`, `FREQ`, `DUTY`, `WIDTH`, `SCFG`, `ACFG`, `MOTOR`, `MODE`, and auto-climb `START`.

### 2.6 Serial loop

`consoleService()` in `hillclimb/serial_console.cpp:193`:

- Emits `MANUAL` after manual pulse completion or manual sample completion.
- Reads serial bytes into an 80-byte line buffer.
- Ignores `\r`; on `\n`, trims, uppercases, and dispatches the command.
- Commands:
  - `HELP`, `STATUS`, `STOP`, `START`.
  - `SAMPLE` — stationary manual D9 HIGH/LOW sample.
  - `FREQ <hz>` — decimal motor frequency.
  - `DUTY <pct>` — motor duty cycle.
  - `WIDTH <us>` — direct pulse width override.
  - `SCFG <R> <C> <X> <Fdem> <Nsamp>` — sampling model.
  - `ACFG <samples> <seekRuns> <seekUs>` — run settings.
  - `MOTOR A|B|OFF`, `MANUAL`.
  - `MODE` or `MODE SAMPLE|HILL`.
  - `SCAN START`, `SCAN STOP`, and `SCAN` query.
- While scanning, configuration and conflicting motion commands are rejected with `ERR,...`.
- Invalid or busy requests emit `ERR,...`.

### 2.7 Flask and browser loops

- `app.py` starts a daemon thread `pump_serial()` that polls `SerialManager.get_line(0.2)` and feeds every line into `SessionStore`.
- `/api/stream` is a Server-Sent Events stream. Each subscriber gets a queue fed by `SessionStore.add_line()`, with 15-second keepalive comments.
- Frontend `app.js` opens `EventSource("/api/stream")`, loads initial `/api/state`, `/api/history`, `/api/analysis`, and `/api/fft`, then polls `/api/state` every 2 seconds.
- FFT refresh is debounced by 1500 ms when analysis events arrive.

## 3. Pulse Width and Motor Drive Logic

### 3.1 Manual/configured pulse width

Source: `hillclimb/motor.cpp:127`.

- Frequency is clamped to `1.0–60.0 Hz`.
- Duty is clamped to `10–90%`.
- `FREQ` and `DUTY` set `directWidth = false`.
- Derived pulse width:

```text
width_us = round(1,000,000 / frequency_hz * duty_percent / 100)
```

Examples:

- `1 Hz`, `50%` → `500,000 us`.
- `60 Hz`, `50%` → `8,333 us` (shown as `8.3 ms` in the UI).

`WIDTH <us>` in `motor.cpp:137`:

- Clamps to `1–1,000,000 us`.
- Sets `configuredWidthUs` and `directWidth = true`.
- While `directWidth` is true, `motorPulseWidthUs()` returns `configuredWidthUs`.
- A later `FREQ` or `DUTY` command clears `directWidth` and returns to derived width.

Current firmware default is `60 Hz`, `50%`, so the source default pulse width is about `8333 us`.

### 3.2 Seek pulse width

Source: `hillclimb/auto_climb.cpp:97` and `config.h:25`.

- `seekPulseUs` starts at `DIR_PULSE_US = 150 us`.
- `ACFG <samples> <seekRuns> <seekUs>` sets it.
- Firmware clamp: `CLIMB_MIN_US <= seekUs <= SEEK_MAX_US`, i.e. `10–50000 us`.
- Web UI `seekWidthUs` input currently uses `min=100`, `max=50000`, `value=50000`.
- Seek stage telemetry uses `stage = 0` for forward/reverse seek and `stage = 1` for return-to-origin.

### 3.3 Climb pulse width

Source: `hillclimb/auto_climb.cpp:114`.

```cpp
static uint32_t climbPulseUs() {
  uint32_t us = motorPulseWidthUs();
  return us < CLIMB_MIN_US ? CLIMB_MIN_US : us;
}
```

- `autoClimbInit()` and `autoClimbStart()` initialize `pulse = climbPulseUs()`.
- `AC_DECIDE` refreshes `pulse = climbPulseUs()` before climb begins.
- Climb pulses are emitted with `stage = 2`.
- On descent confirmation, `pulse /= 2`, clamped to `CLIMB_MIN_US`.
- Current source no longer uses a hardcoded 50 ms climb step; climb follows the motor frequency/duty configuration, unless the firmware running on the board differs from this source tree.

### 3.4 Observed pulse behavior in the latest log

In `web/logs/events_20261125_214454.csv`:

- `FREQ 1.00` and `DUTY 50` produced `MANUAL,...,1.00,50,500000`, matching the derived-width formula.
- With no `ACFG` in that run, seek pulses were `150 us`, matching `DIR_PULSE_US`.
- Stage-2 climb pulses began at `41248 us`, then dropped to `20624 us` after descent detection.
- Those climb widths do not match the current source path for `FREQ 1.00 / DUTY 50`, which should request `500000 us` and then halve to `250000`, `125000`, etc. This needs a firmware/build/config verification after the next flash.
- Earlier logs with `ACFG 1 1 1000` confirmed that seek pulses became `1000 us` while long stage-2 pulses remained climb pulses.

## 4. Flask Server Analysis

### 4.1 Startup and serial handling

- `app.py` creates a single `SessionStore` and `SerialManager` at import time.
- `pump_serial()` continuously moves serial lines into the store.
- Existing operational constraint: do not start a second Flask server. Restart the existing process only when required.
- The app runs at `http://127.0.0.1:5000` with `debug=True`, `threaded=True`, and `use_reloader=False`.

### 4.2 REST endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/` | GET | Render `templates/index.html`. |
| `/api/ports` | GET | List serial ports with device, description, and HWID. |
| `/api/connect` | POST | Connect to `{port, baud}`; default baud `115200`. |
| `/api/disconnect` | POST | Disconnect current serial port. |
| `/api/command` | POST | Send `{cmd}` to firmware. |
| `/api/annotation` | POST | Add `LABEL,pulse_a|pulse_b,...`, `NOTE,...`, or `SCAN_TOP,<ms>` system events. |
| `/api/reset` | POST | Clear store history and truncate current log files. |
| `/api/state` | GET | Return combined session state plus serial connection state. |
| `/api/history` | GET | Return recent events with `since` and `limit` up to 5000. |
| `/api/analysis` | GET | Return filtered analysis events. |
| `/api/fft` | GET | Return spectrum payload from the latest `RAW` event. |
| `/api/scans` | GET | List scan datasets with ID, active flag, pulse width, sample count, and duration. |
| `/api/scans/current` | GET | Return the newest scan dataset. |
| `/api/scans/<id>` | GET | Return one scan dataset. |
| `/api/scans/<id>/analysis` | GET | Return one scan dataset plus NumPy analysis. |
| `/api/stream` | GET | SSE event stream. |
| `/api/log.csv` | GET | Download raw serial log. |
| `/api/events.csv` | GET | Download parsed event CSV. |

### 4.3 Parsing and storage

`web/parser.py` maps telemetry IDs to names:

- Mode: `0 = SAMPLE`, `1 = HILL`.
- Status: `0 = IDLE`, `1 = SAMPLING`, `2 = SEEKING`, `3 = CLIMBING`, `4 = DONE`, `5 = SCANNING`.
- Pulse stage: `0 = SEEK`, `1 = RETURN`, `2 = CLIMB`, `3 = RETURN_BEST`, `4 = SCAN_UP`, `5 = SCAN_DOWN`.
- Scan phase: `0 = UP`, `1 = DOWN`.
- Done reason: `0 = MIN_REACHED`, `1 = STOP`, `2 = TRIGGER`, `3 = MODE_CHANGE`, `4 = BEST_REACHED`.

Parsed event kinds:

- `telemetry`: `EV,...`, `MANUAL,...`, `SAMPLING,...`.
- Scan telemetry: `EV,SCAN_START`, `EV,SCAN_SAMPLE`, `EV,SCAN_END`.
- `raw`: `RAW,...`.
- `command`, `ack`, `error`, `system` including `SCAN_TOP`, `unknown`.

`SessionStore` maintains:

- Bounded history deque, default limit 20,000 events.
- Current state snapshot including mode/status, ON/OFF/DIFF/MAX, BEST, POS, capture ID, last RAW/MSAMPLE/BEST/PULSE/SEEKDIR/SAMPLING/ACFG/DONE, scan state, last scan start/sample/end, scan top marker, labels, manual state, counts, and last note.
- Completed scan datasets assembled from `SCAN_START`, `SCAN_SAMPLE`, and `SCAN_END`, with phase/sample time normalization via `scan_dataset()` and analysis via `scan_analysis()`.
- Subscriber queues for SSE.
- `web/logs/serial_<stamp>.log` and `web/logs/events_<stamp>.csv`.

`analysis_events()` only includes `READING`, `BEST`, `MAX`, `PULSE`, `SEEKDIR`, and `DONE`. Manual pulses are currently emitted as `MANUAL` state telemetry, not as `PULSE` events, so they do not appear in the pulse-direction plot. The frontend filters scan-stage `PULSE` events (`stage >= 4`) out of the Analysis control plot; they are shown in the Scan view instead.

### 4.4 FFT analysis

`web/app.py:49` computes FFT from the latest `RAW` event:

- Converts raw ADC values to mV using `raw * 1100 / 1023`.
- Replaces invalid samples by carrying the last valid value forward.
- Uses `scipy.signal.detrend(..., type="constant")`.
- Applies a Hann window.
- Uses `scipy.fft.rfft` and `rfftfreq`.
- Drops the DC bin.
- Reduces to at most 2000 points by taking the max magnitude in each bin range.
- Returns frequencies, magnitudes, sample count, `dt_ms`, sample rate, Nyquist, dominant frequency, dominant magnitude, capture ID, ON/OFF means, and valid sample count.
- An empty payload is returned when no RAW capture exists or spacing is invalid.

### 4.5 Scan analysis

`web/scan.py:analyze_scan()` computes:

- Sample count, cycle count, phase counts, UP/DOWN pair deltas, and duration.
- First/last/min/max/net differential voltage and linear slope in mV/s.
- Capture duration from the latest `RAW`/`SAMPLING` fields, estimated capture count, and capture rate.
- Peak and low samples for each completed scan.

Scan datasets are normalized to `time_ms = sample.ms - scan.start_ms`; `SCAN_TOP` is stored separately as `top_mark_ms` and rendered as a vertical marker in the Scan view.

## 5. WebUI Organization and Elements

### 5.1 Top-level layout

`index.html` has:

- Header/top bar:
  - Title `Hill Climb Telemetry`.
  - Subtitle `ADC reference 1.1 V`.
  - `resetData` button.
  - `connection` badge.

- Tabs:
  - `Analysis` → `analysisView`.
  - `Live telemetry` → `liveView`.
  - `Manual bench` → `manualView`.
  - `Scan` → `scanView`.

- Persistent connection strip:
  - `ports` select.
  - `refreshPorts`, `connect`, `disconnect` buttons.
  - `portInfo`.

### 5.2 Analysis view

Grid area: `analysis-grid` in `style.css:355`.

Elements:

- `analysisChart` — differential voltage over time.
  - Yellow DIFF series.
  - Green dashed running max.
  - RED minimum and GREEN maximum cursors.
  - NOW cursor and optional hover cursor with ON/OFF/DIFF values.

- `analysisStats` — summarized values:
  - Current, Start, Minimum, Maximum, Swing, Net change, Recent change, Average, Elapsed, Samples.
  - Firmware BEST and firmware MAX when available.

- `voltageChart` — ON and OFF mV over time.

- `fftChart` — RAW ON/OFF spectrum.
  - `fftInfo`, `refreshFft`.

- `controlChart` — pulse direction / position.
  - Green bars for positive direction, red bars for negative direction.
  - Bar height is signed pulse width in µs.
  - Blue dashed `SEEKDIR` marker.
  - Yellow differential mV overlay.
  - `controlInfo` shows last pulse direction, width, stage name.

`app.js` keeps `analysisHistory` up to 20,000 entries and `controlHistory` up to 20,000 entries.

### 5.3 Live telemetry view

Grid area: `dashboard` in `style.css:65`.

Elements:

- Commands panel:
  - `commandInput`, `sendCommand`.
  - Quick buttons: `START`, `STOP`, `STATUS`, `HELP`, `MODE`, `MODE HILL`, `MODE SAMPLE`.
  - `lastResponse`.

- Metrics:
  - MODE, STATUS, DIFF, MAX, BEST, ON, OFF, CAPTURE, POS, EVENTS.

- Telemetry chart:
  - `readingsChart` with ON, OFF, and DIFF from the last 300 `READING` events.

- Event log:
  - `eventsBody` table with SEQ, TIME, DIR, KIND, TYPE, DATA.
  - Links to `/api/log.csv` and `/api/events.csv`.
  - Keeps the last 250 DOM rows.

### 5.4 Manual bench view

Elements:

- Single motor / H-bridge panel:
  - Direction labels `labelA`, `labelB`, `saveLabels`, `labelPreview`.
  - `pulseFreq` number input, range `1–60`, step `0.01`, default `60.00`.
  - `pulseDuty` number input, range `10–90`, default `50`.
  - `pulseWidth` derived width display, default `8.3 ms`.
  - `applyPulseSettings` sends `FREQ` then `DUTY`.
  - Sampling model inputs: `rcR`, `rcC`, `rcX`, `fdemHz`, `rcNsamp`.
  - `samplingInfo` text with `F_set`, settle, sample, and window; adds `INSUFFICIENT TIME` warning when invalid.
  - `applySampling` sends `SCFG`.
  - Run settings: `manualCount`, `seekRuns`, `seekWidthUs`, `applyAutoConfig` sends `ACFG`.
  - `pulseAOn`, `pulseBOn`, `pulseOff` send `MOTOR A`, `MOTOR B`, `MOTOR OFF`.
  - `pulseState` badge.

- Stationary manual sample panel:
  - `modState` badge.
  - `sampleLabel`, `sampleOnce`, `recordNote`.
  - `captureState`.

- Manual state panel:
  - `manualSummary`, `lastNote`.

- Last manual sample panel:
  - `msampleInfo`, `msampleAverage`.
  - `msampleBody` table with STAGE, #, RAW, mV.

### 5.5 Scan view

Grid area: `scan-grid` in `style.css`.

Elements:

- `scanStart`, `scanStop`, `markTop` buttons.
  - `Start scan` sends `SCAN START`.
  - `Stop scan` sends `SCAN STOP`.
  - `Mark top` posts `SCAN_TOP,<ms>` through `/api/annotation`; it is not a motor command.
- `scanState` badge shows `SCANNING` or `IDLE`.
- `scanSummary` shows state, scan ID, fixed pulse width, sample count, cycles, duration, peak, minimum, net change, and top marker.
- `scanDiffChart` — Plotly UP and DOWN DIFF traces plus a dashed TOP marker.
- `scanVoltageChart` — Plotly ON and OFF mV traces.
- `scanPulseChart` — Plotly fixed pulse width by phase.
- `scanSampleBody` — table of the latest 500 samples with time, cycle, phase, direction, ON, OFF, and DIFF.

### 5.6 Frontend behavior notes

- `api()` throws a user-facing error hinting to restart Flask when an endpoint returns non-JSON.
- Manual controls are disabled until serial is connected.
- `setManualFields()` syncs frequency, duty, pulse width, MOD state, and direction badges from `MANUAL` telemetry.
- `applySamplingSettings()` validates locally before sending `SCFG`.
- `applyAutoConfigSettings()` clamps manual count `1–10`, runs `1–5`, and seek width `100–50000` before sending `ACFG`.
- `derivedWidthUs()` mirrors firmware frequency/duty math in JavaScript.
- Analysis, Live, and Manual charts remain custom canvas drawings.
- The Scan view uses the locally vendored `plotly.min.js`; no CDN is required.
- Plotly migration is incremental and currently applies to the Scan view only.

## 6. Observed Latest Run

Source: `web/logs/events_20261125_214454.csv`.

Sequence:

1. `23:29:39` — web reset.
2. `FREQ 1.00`, `DUTY 50` accepted; firmware reported `MANUAL,...,1.00,50,500000`.
3. Several manual `MOTOR B` pulses were applied.
4. `MODE HILL`, then `START`.
5. Three seek pulses at `150 us` in the positive direction, three return pulses at `150 us`, then three seek pulses in the negative direction.
6. `SEEKDIR` chose `+1` with `D = 0 mV`.
7. Status changed to `CLIMBING`.
8. Stage-2 climb pulses were applied repeatedly at `41248 us`, later `20624 us`.
9. STOP was sent manually; firmware emitted `DONE` with reason `STOP`.
10. Final status showed `DIFF = 36 mV`, `MAX = 218 mV`.
11. Serial error and disconnect occurred later.

Observed DIFF voltage trend during the run:

```text
15 → 16 → 15 → 15 → 24 → 49 → 101 → 146 → 141 → 136 →
131 → 126 → 119 → 151 → 218 → 130 → 107 → 110 → 113 →
90 → 52 → 41 → 38 → 37 → 36 → 36 mV
```

Important observations:

- The global `MAX` reached `218 mV` at capture 18.
- The best-tracking value peaked at `151 mV` at position `-41698 us`.
- The controller continued applying climb pulses after the global max; no automatic `DONE` occurred until manual STOP.
- This matches the current source behavior: `MAX` updates telemetry but is not a stop condition.

## 7. Current Known Issues / Open Work

1. Auto-climb does not stop when a new global `MAX` is found. It only stops via `STOP`, mode/trigger reset, or the descent-at-minimum → return-to-best path.
2. BEST uses a 3-sample median, so BEST can lag behind raw `MAX`; latest run had `MAX = 218 mV` but `BEST = 151 mV`.
3. Latest logged climb width (`41248 us`, then `20624 us`) does not match the current source expectation for `FREQ 1.00 / DUTY 50` (`500000 us` and halving sequence). Verify the compiled/flashed firmware matches this tree.
4. Manual A/B pulses are not emitted as `PULSE` events, so they do not appear in the pulse-direction plot despite being visible in `MANUAL` state.
5. `state.h` stores `last` as a single `Reading`; the frontend maintains its own longer histories.
6. `web/store.py` default manual state still initializes `freq_hz = 10`, `width_us = 50000`, while firmware now defaults to `60 Hz` / about `8333 us`; state syncs after the first `MANUAL` event.
7. The vertical scan path compiles and passes parser/store/API smoke checks, but it has not yet been exercised on physical hardware.
8. Plotly migration is partial: existing Analysis/Live/Manual charts still use custom canvas rendering.
9. `INCOMING_CHANGES.md` contains both a plan and later status notes; use this file for the current architecture snapshot.

## 8. Validation Notes

Current validation passes:

- Arduino compile with `arduino:avr:uno`: `30276 bytes` program (93%), `1424 bytes` RAM (69%).
- `node --check web/static/app.js`.
- `python -m py_compile web/app.py web/parser.py web/scan.py web/serial_manager.py web/store.py`.
- `git diff --check` with LF/CRLF warnings only.
- Synthetic scan events parsed into a two-sample scan with `5000 us` fixed pulse width, `250 ms` duration, one cycle, one UP/DOWN pair, `max=60 mV`, `min=50 mV`, `net=-10 mV`, and a `250 ms` top marker.
- Flask test client returned `200` for `/api/scans`, `/api/scans/current`, `/api/scans/1/analysis`, and `SCAN_TOP` annotation.
- Previous RAW FFT check detected a 10.0 Hz peak from a 40-sample, 5 ms-grid ON/OFF capture.
- Previous parser checks covered decimal frequency, sampling telemetry, invalid sampling, and `ACFG`.

No commit was requested or made for the current work.

## 9. File Map

```text
code/
├── INCOMING_CHANGES.md
├── PROJECT_STATE.md
├── hillclimb/
│   ├── auto_climb.cpp
│   ├── auto_climb.h
│   ├── config.h
│   ├── control.h
│   ├── display.cpp
│   ├── display.h
│   ├── hillclimb.ino
│   ├── measurement.cpp
│   ├── measurement.h
│   ├── motor.cpp
│   ├── motor.h
│   ├── scan.cpp
│   ├── scan.h
│   ├── serial_console.cpp
│   ├── serial_console.h
│   ├── state.h
│   ├── telemetry.cpp
│   └── telemetry.h
└── web/
    ├── app.py
    ├── parser.py
    ├── scan.py
    ├── serial_manager.py
    ├── store.py
    ├── requirements.txt
    ├── templates/
    │   └── index.html
    ├── static/
    │   ├── app.js
    │   ├── style.css
    │   └── vendor/
    │       ├── plotly-LICENSE.txt
    │       └── plotly.min.js
    └── logs/
        ├── events_*.csv
        └── serial_*.log
```
