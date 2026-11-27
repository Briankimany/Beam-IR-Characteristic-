from __future__ import annotations

from typing import Any

AXIS_LABELS = {
    "vertical": ("UP", "DOWN"),
    "horizontal": ("LEFT", "RIGHT"),
}


def _as_int(value: Any, fallback: int = 0) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return fallback


def _as_float(value: Any, fallback: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    return number if number == number else fallback


def _clean_axis(value: Any) -> str:
    axis = str(value or "").strip().lower()
    return axis if axis in AXIS_LABELS else "vertical"


def _canonical(value: Any, axis: str) -> str:
    text = str(value or "").strip().lower()
    if any(word in text for word in ("left", "up", "top")):
        return AXIS_LABELS[axis][0]
    if any(word in text for word in ("right", "down", "bottom")):
        return AXIS_LABELS[axis][1]
    return ""


def _opposite(value: str, axis: str) -> str:
    first, second = AXIS_LABELS[axis]
    return second if value == first else first if value == second else ""


def _direction_label(start: str, travel: str) -> str:
    return start + " → " + travel if start and travel else "UNKNOWN"


def _pass_labels(data: dict[str, Any], pass_id: int, axis: str) -> tuple[str, str]:
    start = _canonical(data.get("start_label"), axis)
    travel = _canonical(data.get("travel_label"), axis)
    mode_id = _as_int(data.get("mode_id"), 3)
    if start and travel and not (mode_id == 3 and pass_id == 2):
        return start, travel
    if start and travel and mode_id == 3 and pass_id == 2:
        return travel, start

    label_a = _canonical(data.get("label_a"), axis)
    label_b = _canonical(data.get("label_b"), axis)
    if mode_id == 1 and label_a:
        return _opposite(label_a, axis), label_a
    if mode_id == 2 and label_b:
        return _opposite(label_b, axis), label_b
    if mode_id == 3 and label_b and pass_id == 2:
        return _opposite(label_b, axis), label_b
    if label_a:
        return _opposite(label_a, axis), label_a

    first, second = AXIS_LABELS[axis]
    return second, first


def _scan_origin(data: dict[str, Any], axis: str) -> tuple[str, bool]:
    origin = _canonical(data.get("top_origin"), axis)
    if origin:
        return origin, False
    start, travel = _pass_labels(data, 1, axis)
    mode_id = _as_int(data.get("mode_id"), 3)
    if mode_id == 2:
        return _pass_labels(data, 2, axis)[0], True
    return start or travel or AXIS_LABELS[axis][1], True


def _step_from_origin(cycle_index: int, pass_steps: int, pass_start: str, pass_travel: str, origin: str) -> tuple[int, bool]:
    if origin == pass_start:
        return cycle_index + 1, False
    if origin == pass_travel and pass_steps > 0:
        return pass_steps - cycle_index, False
    return cycle_index + 1, True


def _summarize_rows(rows: list[dict[str, Any]], axis: str) -> dict[str, Any]:
    grouped: dict[str, dict[str, Any]] = {}
    for row in rows:
        direction = row["direction"]
        entry = grouped.setdefault(direction, {
            "direction": direction,
            "row_count": 0,
            "sample_count": 0,
            "peak_mv": -float("inf"),
            "total_mv": 0.0,
            "best_step": 0,
            "best_mv": -float("inf"),
        })
        entry["row_count"] += 1
        entry["sample_count"] += row["sample_count"]
        for step, value in zip(row["steps"], row["diff_mv"]):
            if value is None:
                continue
            entry["total_mv"] += value
            if value > entry["peak_mv"]:
                entry["peak_mv"] = value
            if value > entry["best_mv"]:
                entry["best_mv"] = value
                entry["best_step"] = step
    summaries = []
    for direction in sorted(grouped):
        entry = grouped[direction]
        count = max(1, entry["sample_count"])
        peak = entry["peak_mv"] if entry["peak_mv"] != -float("inf") else 0.0
        best = entry["best_mv"] if entry["best_mv"] != -float("inf") else 0.0
        summaries.append({
            "direction": direction,
            "axis": axis,
            "row_count": entry["row_count"],
            "sample_count": entry["sample_count"],
            "peak_mv": round(peak, 2),
            "mean_mv": round(entry["total_mv"] / count, 2),
            "best_step": entry["best_step"],
            "best_mv": round(best, 2),
        })
    return {"directions": summaries}


def combine_scans(datasets: list[dict[str, Any]]) -> dict[str, Any]:
    axes: dict[str, list[dict[str, Any]]] = {"vertical": [], "horizontal": []}

    for data in datasets:
        if not data:
            continue
        axis = _clean_axis(data.get("axis"))
        samples = data.get("samples") or []
        if not samples:
            continue
        scan_id = _as_int(data.get("scan_id"))
        mode_id = _as_int(data.get("mode_id"), 3)
        configured_steps = _as_int(data.get("pass_steps"))
        origin, origin_inferred = _scan_origin(data, axis)
        passes: dict[tuple[int, str, str, str], dict[str, Any]] = {}

        for sample in samples:
            pass_id = _as_int(sample.get("pass_id"), 1) or 1
            pass_start, pass_travel = _pass_labels(data, pass_id, axis)
            step_count = configured_steps or max(
                _as_int(sample.get("cycle_index")) + 1,
                1,
            )
            cycle_index = _as_int(sample.get("cycle_index"))
            step, sample_inferred = _step_from_origin(
                cycle_index,
                step_count,
                pass_start,
                pass_travel,
                origin,
            )
            if step < 1:
                continue
            direction = _direction_label(pass_start, pass_travel)
            key = (pass_id, direction, pass_start, pass_travel)
            entry = passes.setdefault(key, {
                "scan_id": scan_id,
                "pass_id": pass_id,
                "axis": axis,
                "direction": direction,
                "pass_start": pass_start,
                "pass_travel": pass_travel,
                "mark_origin": origin,
                "origin_inferred": origin_inferred,
                "sample_count": 0,
                "pass_steps": step_count,
                "values": {},
                "times": {},
            })
            value = _as_float(sample.get("diff_mv"))
            bucket = entry["values"].setdefault(step, [0.0, 0])
            bucket[0] += value
            bucket[1] += 1
            time_ms = _as_float(sample.get("time_ms"))
            entry["times"].setdefault(step, time_ms)
            entry["sample_count"] += 1
            if sample_inferred:
                entry["origin_inferred"] = True

        for entry in passes.values():
            max_step = max(entry["pass_steps"], max(entry["values"], default=0))
            if max_step <= 0:
                continue
            steps = list(range(1, max_step + 1))
            values = []
            times = []
            peak = -float("inf")
            total = 0.0
            for step in steps:
                bucket = entry["values"].get(step)
                if bucket:
                    mean = bucket[0] / bucket[1]
                    values.append(round(mean, 2))
                    total += mean
                    peak = max(peak, mean)
                else:
                    values.append(None)
                times.append(round(entry["times"].get(step, 0.0), 2))
            peak_value = peak if peak != -float("inf") else 0.0
            axes[axis].append({
                "scan_id": scan_id,
                "pass_id": entry["pass_id"],
                "axis": axis,
                "direction": entry["direction"],
                "pass_start": entry["pass_start"],
                "pass_travel": entry["pass_travel"],
                "mark_origin": entry["mark_origin"],
                "origin_inferred": entry["origin_inferred"],
                "mode_id": mode_id,
                "sample_count": entry["sample_count"],
                "pass_steps": entry["pass_steps"],
                "max_step": max_step,
                "steps": steps,
                "time_ms": times,
                "diff_mv": values,
                "peak_mv": round(peak_value, 2),
                "mean_mv": round(total / max(1, len([value for value in values if value is not None])), 2),
                "label": "#" + str(scan_id) + " " + entry["direction"] + " from " + entry["mark_origin"],
            })

    payload: dict[str, Any] = {
        "distance_basis": "steps_from_marked_start",
        "x_title": "steps from marked start",
        "axis_order": ["horizontal", "vertical"],
        "axes": {},
    }
    for axis in ("horizontal", "vertical"):
        rows = sorted(axes[axis], key=lambda row: (-row["scan_id"], row["pass_id"]))
        summaries = _summarize_rows(rows, axis)
        payload["axes"][axis] = {
            "label": "Horizontal" if axis == "horizontal" else "Vertical",
            "rows": rows,
            "max_steps": max((row["max_step"] for row in rows), default=0),
            "directions": summaries["directions"],
        }
    payload["notes"] = [
        "There is no physical distance channel; x-axis is the step index from the marked start.",
        "Rows are aligned to the marked end; reverse passes count back toward that mark.",
    ]
    return payload
