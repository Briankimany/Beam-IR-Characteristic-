from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from serial_manager import SerialLine

MODE_NAMES = {0: "SAMPLE", 1: "HILL"}
STATUS_NAMES = {0: "IDLE", 1: "SAMPLING", 2: "SEEKING", 3: "CLIMBING", 4: "DONE"}
STAGE_NAMES = {0: "SEEK", 1: "RETURN", 2: "CLIMB", 3: "RETURN_BEST"}
REASON_NAMES = {0: "MIN_REACHED", 1: "STOP", 2: "TRIGGER", 3: "MODE_CHANGE", 4: "BEST_REACHED"}


def _int(parts: list[str], index: int, default: int = 0) -> int:
    if index >= len(parts):
        return default
    try:
        return int(parts[index])
    except ValueError:
        return default


def _ints(parts: list[str], start: int, count: int) -> list[int]:
    values: list[int] = []
    for index in range(start, start + count):
        try:
            values.append(int(parts[index]))
        except (IndexError, ValueError):
            values.append(0)
    return values


def _name(mapping: dict[int, str], value: int) -> str:
    return mapping.get(value, "UNKNOWN")


def _telemetry(parts: list[str]) -> tuple[str, dict[str, Any]]:
    if len(parts) < 2:
        return "INVALID", {}
    kind = parts[1]

    if kind == "BOOT":
        return kind, {"version": _int(parts, 2)}

    if kind == "MODE":
        mode_id = _int(parts, 2)
        return kind, {"mode_id": mode_id, "mode": parts[3] if len(parts) > 3 else _name(MODE_NAMES, mode_id)}

    if kind == "STATUS":
        mode_id = _int(parts, 2)
        status_id = _int(parts, 3)
        return kind, {
            "mode_id": mode_id,
            "mode": _name(MODE_NAMES, mode_id),
            "status_id": status_id,
            "status": _name(STATUS_NAMES, status_id),
            "on_mv": _int(parts, 4),
            "off_mv": _int(parts, 5),
            "diff_mv": _int(parts, 6),
            "max_mv": _int(parts, 7),
        }

    if kind == "CAPTURE_START":
        return kind, {"capture_id": _int(parts, 2), "ms": _int(parts, 3)}

    if kind == "READING":
        return kind, {
            "capture_id": _int(parts, 2),
            "ms": _int(parts, 3),
            "on_mv": _int(parts, 4),
            "off_mv": _int(parts, 5),
            "diff_mv": _int(parts, 6),
            "trans_mv": _int(parts, 7),
            "valid": bool(_int(parts, 8)),
        }

    if kind == "PULSE":
        stage = _int(parts, 5)
        return kind, {
            "ms": _int(parts, 2),
            "dir": _int(parts, 3),
            "us": _int(parts, 4),
            "stage": stage,
            "stage_name": _name(STAGE_NAMES, stage),
        }

    if kind == "SEEKDIR":
        direction = _int(parts, 4)
        return kind, {
            "ms": _int(parts, 2),
            "d_mv": _int(parts, 3),
            "dir": direction,
            "dir_name": "PLUS" if direction > 0 else "MINUS",
        }

    if kind == "MANUAL":
        pin = _int(parts, 4)
        return kind, {
            "ms": _int(parts, 2),
            "mod_on": bool(_int(parts, 3)),
            "pin": pin,
            "pin_name": "OFF" if pin == 0 else ("A" if pin == 1 else "B"),
            "freq_hz": _int(parts, 5),
            "duty_pct": _int(parts, 6),
            "width_us": _int(parts, 7),
        }

    if kind == "MSAMPLE":
        raw = _ints(parts, 4, 10)
        mv = _ints(parts, 14, 10)
        return kind, {
            "ms": _int(parts, 2),
            "capture_id": _int(parts, 3),
            "raw": raw,
            "mv": mv,
            "raw_high": raw[:5],
            "raw_low": raw[5:],
            "mv_high": mv[:5],
            "mv_low": mv[5:],
        }

    if kind == "BEST":
        return kind, {
            "ms": _int(parts, 2),
            "best_mv": _int(parts, 3),
            "best_pos_us": _int(parts, 4),
            "pos_us": _int(parts, 5),
        }

    if kind == "MAX":
        return kind, {"ms": _int(parts, 2), "max_mv": _int(parts, 3)}

    if kind == "DONE":
        reason = _int(parts, 3)
        return kind, {
            "ms": _int(parts, 2),
            "reason": reason,
            "reason_name": _name(REASON_NAMES, reason),
        }

    if kind == "HELP":
        commands = parts[2].split(";") if len(parts) > 2 else []
        return kind, {"commands": commands}

    return kind, {"values": parts[2:]}


def _raw(parts: list[str]) -> dict[str, Any]:
    capture_id = _int(parts, 1)
    mask_hex = parts[2] if len(parts) > 2 else ""
    try:
        mask = int(mask_hex, 16) if mask_hex else 0
    except ValueError:
        mask = 0
    values: list[int] = []
    for token in parts[3:]:
        try:
            values.append(int(token))
        except ValueError:
            values.append(0)
    phases = [(mask >> index) & 1 for index in range(len(values))]
    return {
        "capture_id": capture_id,
        "mask_hex": mask_hex,
        "mask": mask,
        "count": len(values),
        "values": values,
        "phases": phases,
    }


def parse_line(line: SerialLine) -> dict[str, Any]:
    event: dict[str, Any] = {
        "seq": 0,
        "epoch": line.ts,
        "ts": datetime.fromtimestamp(line.ts).isoformat(timespec="milliseconds"),
        "direction": line.direction,
        "source": line.source,
        "kind": "unknown",
        "type": "UNKNOWN",
        "raw": line.raw,
        "fields": {},
    }

    if line.direction == "TX":
        event["kind"] = "command"
        event["type"] = "COMMAND"
        event["fields"] = {"cmd": line.raw}
        return event

    if line.direction == "SYS":
        parts = line.raw.split(",", 2)
        event["kind"] = "system"
        event["source"] = "server"
        event["type"] = parts[0]
        event["fields"] = {"raw": line.raw}
        if event["type"] == "LABEL" and len(parts) >= 3:
            event["fields"]["key"] = parts[1]
            event["fields"]["value"] = parts[2]
        elif event["type"] == "NOTE" and len(parts) >= 2:
            event["fields"]["text"] = parts[1]
        return event

    parts = line.raw.split(",")
    if not parts:
        return event

    if parts[0] == "EV":
        event["kind"] = "telemetry"
        event["type"], event["fields"] = _telemetry(parts)
        return event

    if parts[0] == "RAW":
        event["kind"] = "raw"
        event["type"] = "RAW"
        event["fields"] = _raw(parts)
        return event

    if parts[0] == "ACK":
        event["kind"] = "ack"
        event["type"] = "ACK"
        event["fields"] = {"cmd": ",".join(parts[1:])}
        return event

    if parts[0] == "ERR":
        event["kind"] = "error"
        event["type"] = "ERR"
        event["fields"] = {"cmd": ",".join(parts[1:])}
        return event

    event["fields"] = {"values": parts}
    return event


def event_json(event: dict[str, Any]) -> str:
    return json.dumps(event, separators=(",", ":"))
