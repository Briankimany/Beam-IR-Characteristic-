from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from serial_manager import SerialLine

MODE_NAMES = {0: "SAMPLE", 1: "HILL"}
STATUS_NAMES = {0: "IDLE", 1: "SAMPLING", 2: "SEEKING", 3: "CLIMBING", 4: "DONE", 5: "SCANNING", 6: "RECOVERING"}
STAGE_NAMES = {0: "SEEK", 1: "RETURN", 2: "CLIMB", 3: "RETURN_BEST", 4: "SCAN_UP", 5: "SCAN_DOWN", 6: "RECOVER_UP", 7: "RECOVER_DOWN"}
REASON_NAMES = {0: "MIN_REACHED", 1: "STOP", 2: "TRIGGER", 3: "MODE_CHANGE", 4: "BEST_REACHED", 5: "SCAN_COMPLETE"}
RECOVER_REASON_NAMES = {0: "TARGET", 1: "STOP", 2: "STALL", 3: "MAX_STEPS", 4: "TIMEOUT", 5: "NO_GAINS"}
RECOVER_STATE_NAMES = {0: "UP", 1: "DOWN", 2: "STABLE"}
PHASE_NAMES = {0: "UP", 1: "DOWN"}
SCAN_MODE_NAMES = {1: "UP_TO_DOWN", 2: "DOWN_TO_UP", 3: "BOTH"}
SCAN_PASS_NAMES = {1: "UP_TO_DOWN", 2: "DOWN_TO_UP"}


def _int(parts: list[str], index: int, default: int = 0) -> int:
    if index >= len(parts):
        return default
    try:
        return int(parts[index])
    except ValueError:
        return default


def _float(parts: list[str], index: int, default: float = 0.0) -> float:
    if index >= len(parts):
        return default
    try:
        return float(parts[index])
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
      pin_token = parts[4].removeprefix("PIN_") if len(parts) > 4 else "0"
      pin = _int([pin_token], 0)
      return kind, {
          "ms": _int(parts, 2),
          "mod_on": parts[3] == "MOD_ON" if len(parts) > 3 else False,
          "pin": pin,
          "pin_name": "OFF" if pin == 0 else ("A" if pin > 0 else "B"),
          "freq_hz": _float(parts, 5),
          "duty_pct": _int(parts, 6),
          "width_us": _int(parts, 7),
      }

    if kind == "MSAMPLE":
        count = _int(parts, 4)
        total = count * 2
        values = _ints(parts, 5, max(0, len(parts) - 5))
        raw = values[:total]
        mv = values[total:total * 2]
        return kind, {
            "ms": _int(parts, 2),
            "capture_id": _int(parts, 3),
            "count": count,
            "raw": raw,
            "mv": mv,
            "raw_high": raw[:count],
            "raw_low": raw[count:],
            "mv_high": mv[:count],
            "mv_low": mv[count:],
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

    if kind == "SAMPLING":
        return kind, {
            "ms": _int(parts, 2),
            "r_ohms": _float(parts, 3),
            "c_farads": _float(parts, 4),
            "settle_x": _float(parts, 5),
            "fdem_hz": _float(parts, 6),
            "nsamp": _int(parts, 7),
            "fset_hz": _float(parts, 8),
            "settle_us": _float(parts, 9),
            "sample_us": _float(parts, 10),
        }

    if kind == "ACFG":
        return kind, {
            "ms": _int(parts, 2),
            "manual_count": _int(parts, 3),
            "seek_runs": _int(parts, 4),
            "seek_us": _int(parts, 5),
        }

    if kind == "SCAN_START":
        mode_id = _int(parts, 5, 0)
        return kind, {
            "ms": _int(parts, 2),
            "scan_id": _int(parts, 3),
            "pulse_us": _int(parts, 4),
            "mode_id": mode_id,
            "mode": _name(SCAN_MODE_NAMES, mode_id) if mode_id else "LEGACY",
            "pass_steps": _int(parts, 6, 0),
        }

    if kind == "SCAN_SAMPLE":
        phase_id = _int(parts, 5)
        pass_id = _int(parts, 12, 0)
        return kind, {
            "ms": _int(parts, 2),
            "scan_id": _int(parts, 3),
            "cycle_index": _int(parts, 4),
            "phase_id": phase_id,
            "phase": _name(PHASE_NAMES, phase_id),
            "dir": _int(parts, 6),
            "pulse_us": _int(parts, 7),
            "capture_id": _int(parts, 8),
            "on_mv": _int(parts, 9),
            "off_mv": _int(parts, 10),
            "diff_mv": _int(parts, 11),
            "pass_id": pass_id,
            "pass_name": _name(SCAN_PASS_NAMES, pass_id) if pass_id else "",
        }

    if kind == "SCAN_END":
        reason = _int(parts, 4)
        return kind, {
            "ms": _int(parts, 2),
            "scan_id": _int(parts, 3),
            "reason": reason,
            "reason_name": _name(REASON_NAMES, reason),
            "sample_count": _int(parts, 5),
        }

    if kind == "LED":
        on = bool(_int(parts, 3))
        return kind, {"ms": _int(parts, 2), "on": on, "state": "ON" if on else "OFF"}

    if kind == "RECOVER_START":
        kp = _float(parts, 5)
        up_duty_pct = _float(parts, 6)
        down_duty_pct = _float(parts, 7)
        return kind, {
            "ms": _int(parts, 2),
            "recover_id": _int(parts, 3),
            "target_mv": _int(parts, 4),
            "kp": kp,
            "gain": kp,
            "up_duty_pct": up_duty_pct,
            "down_duty_pct": down_duty_pct,
            "tol_mv": _int(parts, 8),
            "max_steps": _int(parts, 9),
            "filter_samples": _int(parts, 10),
            "noise_samples": _int(parts, 10),
            "ki": _float(parts, 11),
            "kd": _float(parts, 12),
            "interval_ms": _int(parts, 13),
            "stable_steps": _int(parts, 14),
        }

    if kind == "RECOVER_STEP":
        state = _int(parts, 18)
        pulse_us = _int(parts, 7)
        return kind, {
            "ms": _int(parts, 2),
            "recover_id": _int(parts, 3),
            "step": _int(parts, 4),
            "dir": _int(parts, 5),
            "period_us": _int(parts, 6),
            "pulse_us": pulse_us,
            "output_us": pulse_us,
            "capture_id": _int(parts, 8),
            "diff_mv": _int(parts, 9),
            "error_mv": _int(parts, 10),
            "overshoot_count": _int(parts, 11),
            "filtered_mv": _int(parts, 12),
            "p_term_pct": _int(parts, 13),
            "i_term_pct": _int(parts, 14),
            "d_term_pct": _int(parts, 15),
            "output_duty_pct": _int(parts, 16),
            "stable_count": _int(parts, 17),
            "state": state,
            "state_name": _name(RECOVER_STATE_NAMES, state),
        }

    if kind == "RECOVER_END":
        reason = _int(parts, 4)
        return kind, {
            "ms": _int(parts, 2),
            "recover_id": _int(parts, 3),
            "reason": reason,
            "reason_name": _name(RECOVER_REASON_NAMES, reason),
            "step_count": _int(parts, 5),
            "capture_id": _int(parts, 6),
            "diff_mv": _int(parts, 7),
            "overshoot_count": _int(parts, 8),
        }

    if kind == "HELP":
        commands = parts[2].split(";") if len(parts) > 2 else []
        return kind, {"commands": commands}

    return kind, {"values": parts[2:]}


def _raw(parts: list[str]) -> dict[str, Any]:
    capture_id = _int(parts, 1)
    mask_hex = parts[2] if len(parts) > 2 else ""
    valid_hex = parts[3] if len(parts) > 3 else ""
    dt_us = _float(parts, 4)
    try:
        mask = int(mask_hex, 16) if mask_hex else 0
    except ValueError:
        mask = 0
    try:
        valid_mask = int(valid_hex, 16) if valid_hex else 0
    except ValueError:
        valid_mask = 0
    values: list[int] = []
    for token in parts[5:]:
        try:
            values.append(int(token))
        except ValueError:
            values.append(0)
    phases = [(mask >> index) & 1 for index in range(len(values))]
    valid = [(valid_mask >> index) & 1 for index in range(len(values))]
    return {
        "capture_id": capture_id,
        "mask_hex": mask_hex,
        "mask": mask,
        "valid_hex": valid_hex,
        "valid_mask": valid_mask,
        "dt_us": dt_us,
        "count": len(values),
        "values": values,
        "phases": phases,
        "valid": valid,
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
        elif event["type"] == "SCAN_TOP":
            try:
                event["fields"]["ms"] = int(parts[1]) if len(parts) >= 2 else 0
            except ValueError:
                event["fields"]["ms"] = 0
            origin = parts[2].strip().upper() if len(parts) >= 3 else ""
            event["fields"]["origin"] = origin if origin in ("LEFT", "RIGHT", "UP", "DOWN") else ""
        elif event["type"] == "SCAN_AXIS" and len(parts) >= 2:
            axis = parts[1].strip().lower()
            event["fields"]["axis"] = axis if axis in ("vertical", "horizontal") else "vertical"
        elif event["type"] == "SCAN_DIR" and len(parts) >= 2:
            axis = parts[1].strip().lower()
            if axis not in ("vertical", "horizontal"):
                axis = "vertical"
            details = parts[2].split(",") if len(parts) >= 3 else []
            start = details[0].strip().upper() if len(details) >= 1 else ""
            travel = details[1].strip().upper() if len(details) >= 2 else ""
            valid = ("UP", "DOWN") if axis == "vertical" else ("LEFT", "RIGHT")
            event["fields"]["axis"] = axis
            event["fields"]["start"] = start if start in valid else ""
            event["fields"]["travel"] = travel if travel in valid else ""
            if event["fields"]["start"] and event["fields"]["travel"]:
                event["fields"]["direction"] = event["fields"]["start"] + " → " + event["fields"]["travel"]
        return event

    parts = line.raw.split(",")
    if not parts:
        return event

    if parts[0] == "EV":
        event["kind"] = "telemetry"
        event["type"], event["fields"] = _telemetry(parts)
        return event

    if parts[0] in ("MANUAL", "SAMPLING"):
        event["kind"] = "telemetry"
        event["type"], event["fields"] = _telemetry(["EV"] + parts)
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
