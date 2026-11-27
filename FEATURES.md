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
