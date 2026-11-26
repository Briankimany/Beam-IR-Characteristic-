from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any

import numpy as np


def _number(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if np.isfinite(number) else default


def _sample_count(raw: dict[str, Any] | None, sampling: dict[str, Any] | None) -> int:
    if raw:
        count = int(_number(raw.get("count")))
        if count > 0:
            return count
    return 40


def capture_duration_us(raw: dict[str, Any] | None, sampling: dict[str, Any] | None) -> float:
    if raw:
        dt_us = _number(raw.get("dt_us"))
        count = _sample_count(raw, sampling)
        if dt_us > 0 and count > 0:
            return dt_us * count
    if sampling:
        sample_us = _number(sampling.get("sample_us"))
        if sample_us > 0:
            return sample_us * _sample_count(raw, sampling)
    return 0.0


def _peak_groups(samples: list[dict[str, Any]], key_name: str) -> dict[str, dict[str, Any]]:
    groups: dict[str, dict[str, Any]] = {}
    for sample in samples:
        key = str(sample.get(key_name) or "").upper()
        if not key:
            continue
        mv = _number(sample.get("diff_mv"))
        record = groups.setdefault(key, {
            "peak_mv": mv,
            "peak_cycle": int(_number(sample.get("cycle_index"))),
            "peak_time_ms": round(_number(sample.get("time_ms")), 3),
            "sample_count": 0,
        })
        record["sample_count"] += 1
        if mv > record["peak_mv"]:
            record["peak_mv"] = mv
            record["peak_cycle"] = int(_number(sample.get("cycle_index")))
            record["peak_time_ms"] = round(_number(sample.get("time_ms")), 3)
    return {
        key: {
            "peak_mv": round(value["peak_mv"], 3),
            "peak_cycle": value["peak_cycle"],
            "peak_time_ms": value["peak_time_ms"],
            "sample_count": value["sample_count"],
        }
        for key, value in sorted(groups.items())
    }


def analyze_scan(dataset: dict[str, Any], raw: dict[str, Any] | None = None,
                 sampling: dict[str, Any] | None = None) -> dict[str, Any]:
    samples = list(dataset.get("samples", []))
    times_ms = np.array([_number(sample.get("time_ms")) for sample in samples], dtype=float)
    diffs = np.array([_number(sample.get("diff_mv")) for sample in samples], dtype=float)
    phases = [str(sample.get("phase", "")).upper() for sample in samples]
    phase_counts = dict(Counter(phases))
    pass_peaks = _peak_groups(samples, "pass")
    phase_peaks = _peak_groups(samples, "phase")
    grouped_peaks = pass_peaks or phase_peaks
    best_phase = max(grouped_peaks, key=lambda key: grouped_peaks[key]["peak_mv"]) if grouped_peaks else ""
    best_mv = grouped_peaks[best_phase]["peak_mv"] if best_phase else 0.0

    duration_ms = float(times_ms[-1] - times_ms[0]) if len(times_ms) > 1 else 0.0
    end_ms = dataset.get("duration_ms")
    if end_ms is not None and _number(end_ms) > duration_ms:
        duration_ms = _number(end_ms)

    capture_us = capture_duration_us(raw, sampling)
    estimated_captures = int(duration_ms * 1000.0 / capture_us) + 1 if capture_us > 0 and duration_ms > 0 else len(samples)
    capture_rate_hz = len(samples) / (duration_ms / 1000.0) if duration_ms > 0 else 0.0

    cycle_values: dict[int, dict[str, float]] = defaultdict(dict)
    for sample in samples:
        try:
            cycle = int(sample.get("cycle_index", 0))
        except (TypeError, ValueError):
            continue
        phase = str(sample.get("phase", "")).upper()
        cycle_values[cycle][phase] = _number(sample.get("diff_mv"))

    pair_deltas = []
    for cycle in sorted(cycle_values):
        values = cycle_values[cycle]
        if "UP" in values and "DOWN" in values:
            pair_deltas.append({
                "cycle_index": cycle,
                "up_mv": values["UP"],
                "down_mv": values["DOWN"],
                "delta_mv": values["DOWN"] - values["UP"],
            })

    slope_mv_per_s = 0.0
    if len(times_ms) >= 2 and np.ptp(times_ms) > 0:
        slope_mv_per_s = float(np.polyfit(times_ms / 1000.0, diffs, 1)[0])

    peak_index = int(np.argmax(diffs)) if len(diffs) else -1
    low_index = int(np.argmin(diffs)) if len(diffs) else -1
    peak = dict(samples[peak_index]) if peak_index >= 0 else None
    low = dict(samples[low_index]) if low_index >= 0 else None

    return {
        "sample_count": len(samples),
        "cycle_count": len(cycle_values),
        "phase_counts": phase_counts,
        "pass_peaks": pass_peaks,
        "phase_peaks": phase_peaks,
        "best_phase": best_phase,
        "best_mv": best_mv,
        "duration_ms": round(duration_ms, 3),
        "capture_duration_us": round(capture_us, 3),
        "estimated_captures": estimated_captures,
        "capture_rate_hz": round(capture_rate_hz, 3),
        "min_mv": round(float(np.min(diffs)), 3) if len(diffs) else 0.0,
        "max_mv": round(float(np.max(diffs)), 3) if len(diffs) else 0.0,
        "first_mv": round(float(diffs[0]), 3) if len(diffs) else 0.0,
        "last_mv": round(float(diffs[-1]), 3) if len(diffs) else 0.0,
        "net_mv": round(float(diffs[-1] - diffs[0]), 3) if len(diffs) else 0.0,
        "slope_mv_per_s": round(slope_mv_per_s, 3),
        "peak": peak,
        "low": low,
        "pair_deltas": pair_deltas,
    }
