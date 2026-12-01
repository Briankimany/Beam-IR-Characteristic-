# Beam IR Characteristic

Arduino hill-climb and vertical-scan telemetry with a Flask web UI. The UI can run locally over USB serial or remotely through PythonAnywhere using a PC-side bridge agent.

## Setup

Install the Python dependencies:

```bat
python -m pip install -r web\requirements.txt
```

Copy `.env.example` to `.env` and edit the values:

```bat
copy .env.example .env
```

`.env` is ignored by Git. Its location is fixed by `web/env_loader.py` as `PROJECT_ROOT / .env`, where `PROJECT_ROOT` is the parent directory of `web/`. The current working directory is never used. Real environment variables override values from `.env`.

## Server flags

| Variable | Default | Purpose |
|---|---|---|
| `HILLCLIMB_REMOTE` | `0` | Set to `1` for PythonAnywhere remote mode. |
| `HILLCLIMB_BRIDGE_TOKEN` | empty | Required in remote mode. Shared secret used by the PC agent. |
| `HILLCLIMB_UI_USER` | `operator` | Browser login username in remote mode. |
| `HILLCLIMB_UI_PASSWORD` | empty | Enables browser basic authentication in remote mode. |
| `HILLCLIMB_BRIDGE_ONLINE_S` | `6` | Seconds before the browser treats the bridge as offline. |
| `HILLCLIMB_BRIDGE_COMMAND_TTL_S` | `10` | Seconds before an unclaimed remote command expires. |
| `HILLCLIMB_DEBUG` | `1` local | Debug mode. Remote mode always disables debug. |

## PC bridge agent flags

| Variable | Default | Purpose |
|---|---|---|
| `HILLCLIMB_BRIDGE_URL` | empty | PythonAnywhere site URL, for example `https://EnerVue.pythonanywhere.com`. |
| `HILLCLIMB_BRIDGE_TOKEN` | empty | Must match the server token. |
| `HILLCLIMB_SERIAL_PORT` | first detected | Arduino serial port, for example `COM4`. |
| `HILLCLIMB_SERIAL_BAUD` | `115200` | Arduino serial baud rate. |
| `HILLCLIMB_BRIDGE_POLL_S` | `0.75` | Seconds between bridge sync requests. |
| `HILLCLIMB_BRIDGE_HTTP_TIMEOUT_S` | `10` | HTTP request timeout. |
| `HILLCLIMB_BRIDGE_STOP_AFTER_S` | `5` | Send `STOP` after this many seconds without server contact. Set to `0` to disable. |

## Local web server

```bat
python web\app.py
```

Open `http://127.0.0.1:5000`, then select the Arduino COM port in the UI.

If `.env` contains `HILLCLIMB_REMOTE=1`, override it for a local run:

```bat
set "HILLCLIMB_REMOTE=0" && python web\app.py
```

## PythonAnywhere

Upload the repository, then create `.env` in the repository root on PythonAnywhere with the server flags. `.env` is not pushed to GitHub.

The WSGI file only needs the import path and application object:

```python
import sys
sys.path.insert(0, "/home/USERNAME/Beam-IR-Characteristic-/web")
from app import app as application
```

Reload the web app after changing `.env` or code. With `HILLCLIMB_UI_PASSWORD` set, the browser asks for `HILLCLIMB_UI_USER` and that password.

## PC bridge agent

Start the agent on the PC connected to the Arduino:

```bat
python web\bridge_agent.py
```

It reads the URL, token, serial port, and baud rate from `.env`. Command-line flags override the file:

```bat
python web\bridge_agent.py --url https://EnerVue.pythonanywhere.com --token TOKEN --port COM4 --baud 115200
```

List serial ports:

```bat
python web\bridge_agent.py --list-ports
```

The agent polls PythonAnywhere outbound. No router port forwarding or public PC address is required. If the server is unreachable for `HILLCLIMB_BRIDGE_STOP_AFTER_S`, the agent sends `STOP` to the Arduino.

## Firmware

Compile and upload with Arduino CLI:

```bat
arduino-cli compile --fqbn arduino:avr:uno hillclimb
arduino-cli upload -p COM4 --fqbn arduino:avr:uno hillclimb
```

## Security

- Keep `.env` private and out of Git.
- Use a long random `HILLCLIMB_BRIDGE_TOKEN`.
- Enable `HILLCLIMB_UI_PASSWORD` on PythonAnywhere.
- Serve PythonAnywhere over HTTPS.
