# Feature Decisions

## Scan pass limits

- The scan pass step limit was previously hard-coded to `200` without user approval. That was an incorrect assumption.
- The scan pass step cap must be user-settable.
- The default steps per pass is `200`.
- Firmware and web validation must use the user-settable cap rather than a silent fixed maximum.
- This decision is recorded here for implementation after the presentation features.

## Presentation exports

- Plotly charts support PNG export through the existing camera button.
- Plotly charts must also support JPEG export through an additional modebar button.
- Canvas charts are out of scope for this export pass.

## Combined directional heatmap

- Horizontal and vertical scan heatmaps are combined in one presentation view.
- No physical distance telemetry exists, so the heatmap x-axis uses steps from the marked starting point.
- The marked starting point and scan direction must be recorded with each scan.
- Horizontal sweeps display direction text such as `RIGHT → LEFT` in the diagram.
- Python combines normalized scan datasets into a two-directional analysis; the browser renders it with Plotly.

## Recovery controller

- Recovery uses the scan-derived reference voltage and moves upward by default.
- Short ADC dips must not trigger backward motion; reversal requires a filtered voltage held above target tolerance for a configurable number of stable steps.
- Up/down-to-up cycles use a 100 ms clock; downward cycles use a 40 ms clock.
- Initial duty is configured separately for up and down movement over the full 0-100% range; no pulse width is copied from scans.
- Kp, Ki, Kd, median filter length, controller interval, stability count, and tolerance are user-settable.
- Kp/Ki/Kd produce duty-percentage corrections instead of voltage terms; P/I/D analysis is shown in duty percentage.
- All gains at zero emit no pulses and immediately end recovery with `NO_GAINS`.
- Kd starts at zero; derivative filtering and integral anti-windup limit noise amplification and windup.
- There is no direct position or height sensor, so overshoot is inferred only from persistent filtered voltage above the target.

## Remote control deployment

- The browser UI is hosted on PythonAnywhere; the user's PC sits between PythonAnywhere and the Arduino UNO.
- The PC is the only device with the serial connection. PythonAnywhere must never attempt to open or enumerate the UNO's COM port.
- The PC bridge agent initiates all network traffic to PythonAnywhere over HTTPS. No inbound PC port, public IP, or router port forwarding is required.
- HTTP polling is the required transport. Do not use SSE, WebSockets, or PythonAnywhere background threads for the remote link.
- The browser polls `/api/state` and incremental `/api/history` data. The PC agent periodically uploads batched serial lines and receives queued commands from PythonAnywhere.
- PythonAnywhere stores queued commands, recent events, and bridge status; stale commands expire rather than executing after a reconnect.
- Browser commands are rejected while the bridge is offline or stale. Commands are accepted only from an authenticated browser.
- The PC agent authenticates to PythonAnywhere with a separate secret token, reconnects serial automatically, sends heartbeats, and reports the active COM port.
- In remote mode, the UI hides local COM-port controls and shows bridge online/offline state plus the agent-reported port.
- Firmware continues to own all real-time motor timing and closed-loop control. Remote polling latency must not be used for the control loop.
- The UNO must be left in a safe state when the PC-to-PythonAnywhere link is lost.
- The server and PC agent load `PROJECT_ROOT / .env`, anchored to `web/env_loader.py`, before reading configuration; the current working directory is never used and real environment variables override `.env`.
- PythonAnywhere remote mode is enabled with `HILLCLIMB_REMOTE=1` and `HILLCLIMB_BRIDGE_TOKEN`; setting `HILLCLIMB_UI_PASSWORD` enables browser basic auth in remote mode, and `HILLCLIMB_UI_USER` defaults to `operator`.
- The PC agent runs `python web/bridge_agent.py`; `.env` supplies `HILLCLIMB_BRIDGE_URL=https://EnerVue.pythonanywhere.com`, `HILLCLIMB_BRIDGE_TOKEN`, `HILLCLIMB_SERIAL_PORT`, and `HILLCLIMB_SERIAL_BAUD`. CLI flags still override the file.
- The agent uploads batched `RX`, `TX`, and `SYS` lines to `POST /api/bridge/sync`, reports the active serial port, and receives queued commands in the same response.
- The agent sends `STOP` to the UNO after `HILLCLIMB_BRIDGE_STOP_AFTER_S` seconds without PythonAnywhere contact (default 5) and immediately on bridge-token rejection; set the value to 0 to disable the offline stop.
- Queued commands are in memory, expire after 10 seconds, are delivered once, and are capped at 100 pending commands; they are rejected while the bridge or serial link is offline.
- Remote mode disables local `/api/connect`, `/api/disconnect`, and `/api/stream`; the browser polls `/api/history` instead.
