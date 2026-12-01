from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

import serial
from serial.tools import list_ports

from env_loader import ENV_FILE, load_env

AGENT_VERSION = "1.0"


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _line(direction: str, source: str, raw: str) -> dict:
    return {
        "ts": time.time(),
        "direction": direction,
        "source": source,
        "raw": raw,
    }


def _ports() -> list[dict[str, str]]:
    return [
        {
            "device": info.device,
            "description": info.description or "",
            "hwid": info.hwid or "",
        }
        for info in list_ports.comports()
    ]


def _choose_port(explicit: str) -> str:
    if explicit:
        return explicit
    ports = _ports()
    if not ports:
        raise RuntimeError("no serial ports found")
    return ports[0]["device"]


def _post(base_url: str, token: str, payload: dict, timeout: float) -> dict:
    url = base_url.rstrip("/") + "/api/bridge/sync"
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json",
            "User-Agent": "hillclimb-bridge/" + AGENT_VERSION,
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            raise RuntimeError("bridge token rejected") from exc
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError("bridge HTTP " + str(exc.code) + ": " + detail) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError("bridge unreachable: " + str(exc.reason)) from exc
    except (ValueError, OSError) as exc:
        raise RuntimeError("bridge response error: " + str(exc)) from exc


def _close_serial(connection: serial.Serial | None, port: str, outbox: list[dict], reason: str) -> None:
    if connection is not None:
        try:
            connection.close()
        except Exception:
            pass
    outbox.append(_line("SYS", "server", reason))
    if port:
        outbox.append(_line("SYS", "server", "DISCONNECTED," + port))


def _safe_stop(connection: serial.Serial | None, outbox: list[dict], reason: str) -> serial.Serial | None:
    if connection is None:
        return None
    try:
        connection.write(b"STOP\n")
        outbox.append(_line("TX", "web", "STOP"))
        print("sent STOP (" + reason + ")")
        return connection
    except Exception as exc:
        print("serial stop failed: " + str(exc), file=sys.stderr)
        try:
            connection.close()
        except Exception:
            pass
        return None


def _run(args: argparse.Namespace) -> int:
    port = _choose_port(args.port)
    connection: serial.Serial | None = None
    outbox: list[dict] = []
    next_open = 0.0
    last_command_id = 0
    last_serial_error = ""
    last_contact = time.monotonic()
    safety_stopped = False

    print("bridge endpoint " + args.url)
    print("serial port " + port + " at " + str(args.baud) + " baud")

    while True:
        started = time.monotonic()
        if connection is None and started >= next_open:
            try:
                connection = serial.Serial(port=port, baudrate=args.baud, timeout=0.05, write_timeout=1)
                outbox.append(_line("SYS", "server", "CONNECTED," + port))
                print("serial connected " + port)
                last_serial_error = ""
            except Exception as exc:
                message = str(exc)
                if message != last_serial_error:
                    print("serial open failed: " + message, file=sys.stderr)
                    last_serial_error = message
                next_open = time.monotonic() + 2.0
                connection = None

        lines: list[dict] = []
        if connection is not None:
            deadline = started + min(max(0.1, args.interval * 0.6), 0.5)
            while len(lines) < args.max_lines and time.monotonic() < deadline:
                try:
                    payload = connection.readline()
                except Exception as exc:
                    print("serial read failed: " + str(exc), file=sys.stderr)
                    _close_serial(connection, port, outbox, "SERIAL_ERROR")
                    connection = None
                    next_open = time.monotonic() + 2.0
                    break
                if not payload:
                    break
                text = payload.decode("utf-8", errors="replace").rstrip("\r\n").strip()
                if text:
                    lines.append(_line("RX", "uno", text))

        payload_lines = (outbox + lines)[-args.max_lines:]
        outbox = []
        request_payload = {
            "agent_version": AGENT_VERSION,
            "last_command_id": last_command_id,
            "serial": {
                "connected": connection is not None,
                "port": port,
                "baud": args.baud,
            },
            "lines": payload_lines,
        }

        try:
            response = _post(args.url, args.token, request_payload, args.timeout)
        except RuntimeError as exc:
            print(str(exc), file=sys.stderr)
            if "token rejected" in str(exc):
                connection = _safe_stop(connection, outbox, "bridge token rejected")
                _close_serial(connection, port, outbox, "BRIDGE_AUTH_FAILED")
                return 2
            offline_s = time.monotonic() - last_contact
            if connection is not None and not safety_stopped and args.stop_after > 0 and offline_s >= args.stop_after:
                connection = _safe_stop(connection, outbox, "bridge offline " + str(round(offline_s, 1)) + " s")
                safety_stopped = True
            outbox = (payload_lines + outbox)[-args.max_lines:]
        else:
            last_contact = time.monotonic()
            safety_stopped = False
            for command in response.get("commands", []):
                if connection is None:
                    break
                try:
                    command_id = int(command.get("id", 0))
                    text = str(command.get("cmd", "")).strip()
                    if not text:
                        continue
                    connection.write((text + "\n").encode("utf-8"))
                    last_command_id = max(last_command_id, command_id)
                    outbox.append(_line("TX", "web", text))
                    print("sent " + text)
                except Exception as exc:
                    print("serial write failed: " + str(exc), file=sys.stderr)
                    _close_serial(connection, port, outbox, "SERIAL_ERROR")
                    connection = None
                    next_open = time.monotonic() + 2.0
                    break

        if args.once:
            if connection is not None:
                try:
                    connection.close()
                except Exception:
                    pass
            return 0

        elapsed = time.monotonic() - started
        time.sleep(max(0.05, args.interval - elapsed))

    return 0


def main() -> int:
    load_env(ENV_FILE)
    parser = argparse.ArgumentParser(description="Poll PythonAnywhere and bridge the Arduino serial port.")
    parser.add_argument("--url", default=_env("HILLCLIMB_BRIDGE_URL") or _env("PA_BRIDGE_URL"))
    parser.add_argument("--token", default=_env("HILLCLIMB_BRIDGE_TOKEN") or _env("PA_BRIDGE_TOKEN"))
    parser.add_argument("--port", default=_env("HILLCLIMB_SERIAL_PORT"))
    parser.add_argument("--baud", type=int, default=int(_env("HILLCLIMB_SERIAL_BAUD", "115200") or "115200"))
    parser.add_argument("--interval", type=float, default=float(_env("HILLCLIMB_BRIDGE_POLL_S", "0.75") or "0.75"))
    parser.add_argument("--timeout", type=float, default=float(_env("HILLCLIMB_BRIDGE_HTTP_TIMEOUT_S", "10") or "10"))
    parser.add_argument("--stop-after", type=float, default=float(_env("HILLCLIMB_BRIDGE_STOP_AFTER_S", "5") or "5"))
    parser.add_argument("--max-lines", type=int, default=200)
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--list-ports", action="store_true")
    args = parser.parse_args()

    if args.list_ports:
        for info in _ports():
            print(info["device"] + "\t" + info["description"] + "\t" + info["hwid"])
        return 0
    if not args.url:
        print("missing --url or HILLCLIMB_BRIDGE_URL", file=sys.stderr)
        return 2
    if not args.token:
        print("missing --token or HILLCLIMB_BRIDGE_TOKEN", file=sys.stderr)
        return 2
    if args.baud < 1 or args.interval <= 0 or args.timeout <= 0 or args.max_lines < 1 or args.stop_after < 0:
        print("invalid baud, interval, timeout, stop-after, or max-lines", file=sys.stderr)
        return 2
    try:
        return _run(args)
    except KeyboardInterrupt:
        return 0
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
