# Incoming Changes Plan

This file records the planned incoming changes. No code changes have been made yet.

## Context

- Repo: `D:\BACKED UP\SCHOOL\5\1\ECE 590\code`
- Branch: `manual-direct`
- Current focus: analysis web UI, raw-sensor FFT, pulse-direction plot, auto-climb speed, RC settling, decimal frequency, sampling model.
- Existing uncommitted web changes must remain unless explicitly reviewed/committed.

## 1. Settling Time and RC Sampling Model

### Hardware

- RC filter: `1 MΩ` and `10 nF`
- Measured settling time: `10 ms`
- Starting multiplier: `X = 1`

### Formula

```text
F_set = 1 / (R * C * X)
T_settle = 1 / F_set
t_sample = (F_set - 2 * F_dem) / (N_samp * F_dem * F_set)
```

### Default values

- `R = 1,000,000 Ω`
- `C = 10e-9 F`
- `X = 1`
- `F_dem = 10 Hz`
- `N_samp = 16`

### Default result

```text
F_set = 100 Hz
T_settle = 10 ms
2 * F_dem = 20 Hz
t_sample = 5 ms
```

### Validation

- `F_set > 2 * F_dem`
- `R > 0`
- `C > 0`
- `X >= 1`
- `N_samp >= 1`
- If invalid, report “insufficient time for sampling” and keep previous valid timing.

### Firmware changes

- Add runtime sampling parameters:
  - `samplingR`
  - `samplingC`
  - `samplingX`
  - `samplingFdem`
  - `samplingNsamp`
- Calculate:
  - `F_set`
  - `T_settle`
  - `t_sample`
  - modulation half-period
- Replace hardcoded `MOD_HALF_US` and `SAMPLE_US` behavior with calculated runtime values.
- Add a settled/valid bitmask for samples.
- Mark samples before settle time as invalid.
- Use settled samples for averages and FFT.

### Web changes

- Add a “Sampling model” panel with:
  - `R (Ω)`, default `1000000`
  - `C (F)`, default `1e-8`
  - `X`, default `1`, range `1–5`
  - `F_dem`, default `10`
  - `N_samp`, default `16`
- Display:
  - `F_set`
  - `T_settle`
  - `t_sample`
  - modulation half-period
  - warning when invalid.
- Send config to firmware through serial/API.
- Sync firmware-calculated values back to the UI.

## 2. FFT Using Raw ON/OFF Capture

### Current problem

FFT currently uses per-capture `diff_mv` values. That removes the waveform and only shows drift in aggregated differential levels.

### Planned change

- Use the latest 40-sample `RAW` capture.
- Sample period: `5 ms`
- Sample rate: `200 Hz`
- Nyquist: `100 Hz`
- FFT resolution: `5 Hz`
- Convert raw ADC values to mV using `raw * 1100 / 1023`.
- Detrend and apply a Hann window.
- Use `scipy.fft.rfft`.
- Return:
  - capture ID
  - samples
  - `dt_ms`
  - sample rate
  - Nyquist
  - dominant frequency
- Update the FFT panel to identify it as the RAW capture ON/OFF spectrum.
- Refresh FFT when a new `RAW` event arrives.
- Use only the latest 40-sample capture unless averaging is explicitly requested.

### Settling interaction

- Pre-settle samples must not be treated as valid measurement samples.
- FFT should use the settled samples and preserve the waveform frequency content.

## 3. Pulse Direction Plot

### Current problem

The UI has no plot showing how the ESP applies pulses on each side to reach maximum value.

### Planned change

Add a full-width “Pulse direction / position” panel using:

- `PULSE`
- `SEEKDIR`
- `BEST`
- `MAX`
- `DONE`

Plot contents:

- X axis: time
- Signed pulse bars:
  - up/green for `dir = +1`
  - down/red for `dir = -1`
- Height: pulse width in µs
- Mark chosen `SEEKDIR`
- Mark `MAX` time
- Overlay best/current position on a right-side µs axis
- Live-update as new events arrive

### Backend changes

- Add a separate control-event list.
- Do not mix pulse events into the `diff_mv` chart.
- Include `PULSE`, `SEEKDIR`, `BEST`, `MAX`, and `DONE`.

## 3.5. Web Plotting of Activated Signals and Live Value Updates

### Current problem

The web UI does not show which motor side is activated, how pulse width changes during climbing, or how calculated values change when sampling parameters change.

### Planned changes

- Plot every activated motor pulse, including:
  - auto-climb pulses
  - manual A/B pulses
  - seek/return pulses
- Add `telemetryPulse` to manual motor pulses so manual A/B activation appears in the web plot.
- Show pulse direction as signed bars:
  - up/green for `+1`
  - down/red for `-1`
- Show pulse width as bar height.
- Color or label seek/climb/return stages.
- Live-update the pulse plot as pulses arrive.
- Live-update these values when settings change:
  - motor frequency
  - duty cycle
  - pulse width
  - `F_set`
  - `T_settle`
  - `t_sample`
  - modulation half-period
  - FFT dominant frequency
  - FFT sample rate
  - FFT Nyquist
- Recalculate and redraw the FFT when sampling parameters change.
- Recalculate derived pulse width when frequency/duty changes.
- Show validation warnings immediately when a setting becomes invalid.

### Files

- `telemetry.cpp`
- `telemetry.h`
- `serial_console.cpp`
- `web/static/app.js`
- `web/static/style.css`
- `web/templates/index.html`

## 4. Auto-Climb Pulse Width Adaptation

### Experimental limits

- 8–9 pulses at 50% duty and 100 ms period move the motor across the full vertical span.
- A 50 ms pulse is therefore one meaningful large step.
- The motor should not start from an invisible 2.5 ms step.

### Planned adaptation

- Start auto-climb with `CLIMB_START_US = 50000`.
- Use the last two readings to decide whether the previous pulse helped:
  - compare `prevDiff` with current `v`
  - if `v - prevDiff > NOISE_V`: keep direction, keep or grow step
  - if `v - prevDiff < -NOISE_V`: reverse direction and halve step
  - if change is within noise: count stall and reverse after repeated no-change
- Reduce step on descent:
  - `pulse = pulse / 2`
  - clamp to `CLIMB_MIN_US`
- Keep maximum step at `CLIMB_MAX_US = 50000`.
- Use `DIR_PULSE_US = 50000` for seek and return.
- Return to best position using the current calibrated step.
- This is a two-reading trend rule; no speculative exact-width formula is needed.

### Firmware constants

- `CLIMB_START_US = 50000`
- `CLIMB_MAX_US = 50000`
- `DIR_PULSE_US = 50000`
- `CLIMB_MIN_US = 100`
- `NOISE_V = 0.05`

### Files

- `config.h`
- `auto_climb.cpp`

"

### Current behavior

Logs show approximately 12,324 pulses, with 10,866 CLIMB pulses at `2,500 µs`. That is too small to visibly move the motor and makes reaching max very slow.

### Calibration

- 8–9 pulses at 100 ms period and 50% duty move the motor across the full vertical span.
- Therefore, a 50 ms pulse is a meaningful large step.

### Planned changes

- Set `CLIMB_START_US = 50000`
- Set `CLIMB_MAX_US = 50000`
- Set `DIR_PULSE_US = 50000`
- Keep `CLIMB_MIN_US = 100`
- Keep coarse-to-fine behavior:
  - continue while improving
  - reverse and halve on descent
  - reverse after repeated no-change

No complicated two-reading pulse-width function is needed. The main fix is to start from a calibrated 50 ms step.

## 5. Decimal Frequency Support

### Current problem

Frequency is handled as an integer in several places, causing values like `7.22 Hz` to be rounded.

### Planned changes

- Change motor frequency to `float`.
- Frequency range: `1.00–60.00 Hz`
- `FREQ` parsing must accept decimals.
- Telemetry prints two decimals.
- Web input should use `step="0.01"`.
- Remove integer clamping and formatting.
- Calculate pulse width with floating-point math:
  - 1 Hz at 50% → 500 ms
  - 60 Hz at 50% → 8.33 ms
- Keep motor frequency separate from sensor modulation frequency `F_dem`.

## 6. Manual Sampling Settle Behavior

### Planned changes

After D9 transitions from HIGH to LOW or LOW to HIGH:

- wait for settling time
- then take samples
- exclude pre-settle samples from averages
- display only settled samples

Manual sample count may need to be limited by the available settled window.

## 7. Files Expected to Change

### Firmware

- `config.h`
- `measurement.cpp`
- `measurement.h`
- `motor.cpp`
- `motor.h`
- `serial_console.cpp`
- `telemetry.cpp`
- `telemetry.h`
- `auto_climb.cpp`
- `auto_climb.h`

### Web backend

- `web/app.py`
- `web/store.py`
- `web/parser.py`

### Web frontend

- `web/static/app.js`
- `web/static/style.css`
- `web/templates/index.html`

## 8. Validation Plan

- Verify default formula result:
  - `F_set = 100 Hz`
  - `T_settle = 10 ms`
  - `t_sample = 5 ms`
- Verify invalid case:
  - `X = 5`, `F_dem = 10` should be rejected.
- Verify decimal frequency round trip, e.g. `7.22 Hz`.
- Verify pulse width calculations:
  - 1 Hz at 50% = 500 ms
  - 60 Hz at 50% = 8.33 ms
- Verify FFT synthetic 10 Hz peak.
- Run:
  - Arduino compile
  - `node --check web/static/app.js`
  - `python -m py_compile web/app.py web/parser.py web/serial_manager.py web/store.py`
  - `git diff --check`
- Do not commit unless explicitly requested.
- Do not start a second Flask server; restart the existing process only if needed.

## 9. Open Decisions Before Implementation

1. Confirm `N_samp = 16` as the default.
2. Should `t_sample` become the actual firmware sample interval, or only be displayed?
3. Should changing `F_dem` retune the actual D9 modulation half-period, or only affect the calculation?
4. Should seek pulses also be 50 ms, or should seek remain smaller?
5. Should the auto-speed change be implemented in the same pass as the settling/frequency/plot changes?

## Status

Implementation completed in this pass.

Validated:

- Arduino compile: `arduino:avr:nano`, 28156 bytes (91%) program, 1398 bytes (68%) RAM.
- `node --check web/static/app.js`
- `python -m py_compile web/app.py web/parser.py web/serial_manager.py web/store.py`
- `git diff --check` (LF/CRLF warnings only)
- Synthetic RAW FFT detected 10.0 Hz from a 40-sample, 5 ms-grid ON/OFF capture.
- Decimal frequency parser returned 7.22 Hz for `MANUAL,...,7.22,50,...`.
- Sampling telemetry parser returned `F_set=100`, `settle_us=10000`, `sample_us=5000` for the defaults.
- Invalid sampling case `X=5`, `F_dem=10` rejected: `F_set=20 Hz`, `settle=50 ms`, half-period `50 ms`.
- Run config telemetry parsed: `ACFG,123,3,2,25000` -> 3 manual samples/side, 2 seek runs/side, 25 ms seek pulses.
- Manual sample telemetry parsed with variable counts: `count=2` -> 4 raw + 4 mV values split 2 HIGH / 2 LOW.

Additional configurable run settings added:

- Manual samples/side: 1–10, default 5.
- Seek runs/side: 1–5, default 3.
- Seek pulse width: 100–50000 us, default 50000 us.
- New serial command: `ACFG <samples> <seekRuns> <seekUs>`.
- New telemetry event: `EV,ACFG,<ms>,<samples>,<seekRuns>,<seekUs>`.
- Webapp manual view controls: `manualCount`, `seekRuns`, `seekWidthUs`, `applyAutoConfig`.

Open decisions were resolved by the supplied calibration data:

- `N_samp = 16`
- `t_sample` is the actual firmware sample interval.
- `F_dem` retunes the actual D9 modulation half-period.
- Auto-speed changes were implemented in the same pass.

Later correction based on observed 50 ms climb pulses driving to the extreme:

- Default `pulseFreqHz` is now 60 Hz, so default 50% duty gives 8.33 ms pulses.
- `motorSetPulseConfig()` clamps frequency to 1–60 Hz.
- Climb pulses now use `motorPulseWidthUs()` instead of a hardcoded 50 ms step.
- Configured runs/side now batches climb pulses too, so 1 run/side means 1 pulse per direction before deciding.
- Seek width remains separately configurable via `ACFG`; `SEEK_MAX_US` replaces `CLIMB_MAX_US`.
- `NO_CHANGE_LIMIT` and `DESCENT_CONFIRM` are now 1 so wrong-direction batches reverse immediately.
- Arduino compile: 28192 bytes (91%) program, 1399 bytes (68%) RAM.

Do not commit unless explicitly requested.
Do not start a second Flask server; restart the existing process only if needed.