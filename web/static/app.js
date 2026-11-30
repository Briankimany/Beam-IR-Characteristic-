const els = {
  ports: document.getElementById("ports"),
  refreshPorts: document.getElementById("refreshPorts"),
  connect: document.getElementById("connect"),
  disconnect: document.getElementById("disconnect"),
  connection: document.getElementById("connection"),
  resetData: document.getElementById("resetData"),
  portField: document.getElementById("portField"),
  portInfo: document.getElementById("portInfo"),
  remoteInfo: document.getElementById("remoteInfo"),
  commandInput: document.getElementById("commandInput"),
  sendCommand: document.getElementById("sendCommand"),
  lastResponse: document.getElementById("lastResponse"),
  mode: document.getElementById("mode"),
  status: document.getElementById("status"),
  diff: document.getElementById("diff"),
  max: document.getElementById("max"),
  best: document.getElementById("best"),
  on: document.getElementById("on"),
  off: document.getElementById("off"),
  capture: document.getElementById("capture"),
  pos: document.getElementById("pos"),
  events: document.getElementById("events"),
  eventsBody: document.getElementById("eventsBody"),
  logScroll: document.getElementById("logScroll"),
  readingsChart: document.getElementById("readingsChart"),
  analysisChart: document.getElementById("analysisChart"),
  voltageChart: document.getElementById("voltageChart"),
  fftChart: document.getElementById("fftChart"),
  fftInfo: document.getElementById("fftInfo"),
  controlChart: document.getElementById("controlChart"),
  controlInfo: document.getElementById("controlInfo"),
  rcR: document.getElementById("rcR"),
  rcC: document.getElementById("rcC"),
  rcX: document.getElementById("rcX"),
  fdemHz: document.getElementById("fdemHz"),
  rcNsamp: document.getElementById("rcNsamp"),
  samplingInfo: document.getElementById("samplingInfo"),
  applySampling: document.getElementById("applySampling"),
  manualCount: document.getElementById("manualCount"),
  seekRuns: document.getElementById("seekRuns"),
  seekWidthUs: document.getElementById("seekWidthUs"),
  applyAutoConfig: document.getElementById("applyAutoConfig"),
  refreshFft: document.getElementById("refreshFft"),
  analysisStats: document.getElementById("analysisStats"),
  tabs: document.querySelectorAll(".tab"),
  analysisView: document.getElementById("analysisView"),
  liveView: document.getElementById("liveView"),
  manualView: document.getElementById("manualView"),
  scanView: document.getElementById("scanView"),
  recoveryView: document.getElementById("recoveryView"),
  scanStart: document.getElementById("scanStart"),
  scanStop: document.getElementById("scanStop"),
  markTop: document.getElementById("markTop"),
  scanAxis: document.getElementById("scanAxis"),
  scanMode: document.getElementById("scanMode"),
  scanSteps: document.getElementById("scanSteps"),
  scanState: document.getElementById("scanState"),
  scanSummary: document.getElementById("scanSummary"),
  scanAggregate: document.getElementById("scanAggregate"),
  scanDiffMini: document.getElementById("scanDiffMini"),
  scanDiffChart: document.getElementById("scanDiffChart"),
  scanDiffDialog: document.getElementById("scanDiffDialog"),
  openDiffChart: document.getElementById("openDiffChart"),
  closeDiffChart: document.getElementById("closeDiffChart"),
  scanVoltageChart: document.getElementById("scanVoltageChart"),
  scanHeatmapChart: document.getElementById("scanHeatmapChart"),
  scanHeatmapDialog: document.getElementById("scanHeatmapDialog"),
  scanHeatmapInfo: document.getElementById("scanHeatmapInfo"),
  scanHeatmapSummary: document.getElementById("scanHeatmapSummary"),
  openHeatmapChart: document.getElementById("openHeatmapChart"),
  closeHeatmapChart: document.getElementById("closeHeatmapChart"),
  scanSampleBody: document.getElementById("scanSampleBody"),
  ledOn: document.getElementById("ledOn"),
  ledOff: document.getElementById("ledOff"),
  recoverStart: document.getElementById("recoverStart"),
  recoverStop: document.getElementById("recoverStop"),
  recoverTarget: document.getElementById("recoverTarget"),
  recoverGain: document.getElementById("recoverGain"),
  recoverKi: document.getElementById("recoverKi"),
  recoverKd: document.getElementById("recoverKd"),
  recoverUpDuty: document.getElementById("recoverUpDuty"),
  recoverDownDuty: document.getElementById("recoverDownDuty"),
  recoverTol: document.getElementById("recoverTol"),
  recoverMaxSteps: document.getElementById("recoverMaxSteps"),
  recoverNoiseSamples: document.getElementById("recoverNoiseSamples"),
  recoverInterval: document.getElementById("recoverInterval"),
  recoverStable: document.getElementById("recoverStable"),
  recoverState: document.getElementById("recoverState"),
  recoverSummary: document.getElementById("recoverSummary"),
  recoverChordChart: document.getElementById("recoverChordChart"),
  recoverStepBody: document.getElementById("recoverStepBody"),
  chordSource: document.getElementById("chordSource"),
  modState: document.getElementById("modState"),
  pulseState: document.getElementById("pulseState"),
  captureState: document.getElementById("captureState"),
  sampleLabel: document.getElementById("sampleLabel"),
  labelA: document.getElementById("labelA"),
  labelB: document.getElementById("labelB"),
  labelPreview: document.getElementById("labelPreview"),
  pulseAOn: document.getElementById("pulseAOn"),
  pulseBOn: document.getElementById("pulseBOn"),
  pulseFreq: document.getElementById("pulseFreq"),
  pulseDuty: document.getElementById("pulseDuty"),
  pulseWidth: document.getElementById("pulseWidth"),
  msampleInfo: document.getElementById("msampleInfo"),
  msampleBody: document.getElementById("msampleBody"),
  msampleAverage: document.getElementById("msampleAverage"),
  manualSummary: document.getElementById("manualSummary"),
  lastNote: document.getElementById("lastNote"),
};

let lastSeq = 0;
let readingHistory = [];
let analysisHistory = [];
let latestBest = null;
let latestMax = null;
let analysisHoverIndex = null;
let controlHistory = [];
let stream = null;
let remoteMode = false;
let remotePollTimer = null;
let fftTimer = null;
let fftPayload = null;
let scanDataset = emptyScanDataset();
let scanStartMs = null;
let scanRunning = false;
let scanTopMs = null;
let scanTopOrigin = "";
let scanStartLabel = "";
let scanTravelLabel = "";
let scanAxisValue = "vertical";
let ledOn = false;
let recoveryDataset = emptyRecoveryDataset();
let recoverySourceSamples = [];
let recoveryRunning = false;
let recoveryTargetMv = 0;
const plotlyCameraIcon = window.Plotly && window.Plotly.Icons ? window.Plotly.Icons.camera : undefined;
const plotlyConfig = {
  displaylogo: false,
  responsive: true,
  scrollZoom: false,
  modeBarButtonsToRemove: ["lasso2d", "select2d"],
  modeBarButtonsToAdd: [{
    name: "toJpeg",
    title: "Download plot as a JPEG",
    icon: plotlyCameraIcon,
    click: (gd) => {
      if (!window.Plotly) return;
      return window.Plotly.downloadImage(gd, {
        format: "jpeg",
        filename: (gd && gd.id ? gd.id : "telemetry-chart") + "-jpeg",
        width: 1600,
        height: 900,
        scale: 2,
      }).catch(console.error);
    },
  }],
  toImageButtonOptions: { format: "png", filename: "telemetry-chart", width: 1600, height: 900, scale: 2 },
};

function formatV(mv) {
  const value = Number(mv || 0) / 1000;
  return value.toFixed(3) + " V";
}

function formatDuty(pct) {
  return Number(pct || 0).toFixed(1) + "%";
}

function formatPos(us) {
  return String(Number(us || 0)) + " us";
}

function emptyScanDataset() {
  return {
    scan_id: 0,
    axis: "vertical",
    pulse_width_us: 0,
    mode_id: 0,
    mode: "LEGACY",
    pass_steps: 0,
    top_mark_ms: null,
    top_origin: "",
    start_label: "",
    travel_label: "",
    direction: "",
    origin: "",
    started_ms: null,
    ended_ms: null,
    duration_ms: 0,
    sample_count: 0,
    samples: [],
  };
}

function emptyRecoveryDataset() {
  return {
    recover_id: 0,
    axis: "up",
    started_ms: null,
    ended_ms: null,
    duration_ms: 0,
    target_mv: 0,
    gain: 0,
    kp: 0,
    ki: 0,
    kd: 0,
    up_duty_pct: 0,
    down_duty_pct: 0,
    period_us: 0,
    duty_pct: 0,
    tol_mv: 0,
    max_steps: 0,
    filter_samples: 0,
    noise_samples: 0,
    interval_ms: 20,
    stable_steps: 3,
    overshoot_count: 0,
    step_count: 0,
    reason: null,
    reason_name: null,
    sample_count: 0,
    samples: [],
  };
}

function scanNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function scanPlotLayout(title, yTitle, xTitle, extra) {
  const layout = {
    title: { text: title, font: { size: 12 } },
    paper_bgcolor: "#111827",
    plot_bgcolor: "#0d1117",
    font: { color: "#9fb3c8", family: "monospace", size: 10 },
    margin: { l: 55, r: 18, t: 35, b: 45 },
    xaxis: { title: xTitle, gridcolor: "#1f2937", zerolinecolor: "#34415a" },
    yaxis: { title: yTitle, gridcolor: "#1f2937", zerolinecolor: "#34415a" },
    legend: { orientation: "h", y: 1.18, x: 0 },
    hovermode: "closest",
  };
  return extra ? Object.assign(layout, extra) : layout;
}

function plotlyLines(element, traces, title, yTitle, xTitle, extra) {
  if (!element) return;
  if (!window.Plotly) {
    element.textContent = "Plotly.js unavailable";
    return;
  }
  window.Plotly.react(element, traces, scanPlotLayout(title, yTitle, xTitle, extra), plotlyConfig);
}

function plotlyChords(element, samples, source) {
  if (!element) return;
  if (!window.Plotly) {
    element.textContent = "Plotly.js unavailable";
    return;
  }
  const points = samples.slice(-240);
  if (!points.length) {
    element.textContent = "no scan or recovery samples yet";
    return;
  }
  const values = points.map((sample) => scanNumber(sample.diff_mv, 0));
  const yValues = points.map((sample, index) => (
    source === "scan" ? scanNumber(sample.cycle_index, index) : scanNumber(sample.step, index + 1)
  ));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const trace = {
    x: yValues.map(() => 1),
    y: yValues,
    type: "bar",
    orientation: "h",
    width: 0.8,
    marker: {
      color: values,
      colorscale: [[0, "#2b6cb0"], [0.5, "#d6bc74"], [1, "#f85149"]],
      cmin: low === high ? low - 1 : low,
      cmax: low === high ? high + 1 : high,
      colorbar: { title: { text: "mV", side: "right" }, len: 0.8 },
    },
    hovertemplate: source === "scan" ? "cycle %{y}<br>%{marker.color:.1f} mV<extra></extra>" : "step %{y}<br>%{marker.color:.1f} mV<extra></extra>",
  };
  const yTitle = source === "scan" ? "cycle" : "step";
  const layout = scanPlotLayout("Voltage chords", yTitle, "", {
    barmode: "overlay",
    showlegend: false,
    margin: { l: 55, r: 60, t: 35, b: 35 },
    xaxis: { range: [0, 1.15], showticklabels: false, fixedrange: true, gridcolor: "#1f2937", zerolinecolor: "#34415a" },
    yaxis: { title: yTitle, autorange: "reversed", gridcolor: "#1f2937", zerolinecolor: "#34415a" },
  });
  window.Plotly.react(element, [trace], layout, plotlyConfig);
}

function scanTrace(samples, key, name, color, dash, unit) {
  const line = { color, width: 2 };
  if (dash) line.dash = dash;
  const label = unit || "mV";
  return {
    x: samples.map((sample) => scanNumber(sample.time_ms, 0) / 1000),
    y: samples.map((sample) => scanNumber(sample[key], 0)),
    type: "scatter",
    mode: "lines+markers",
    name,
    line,
    marker: { color, size: 4 },
    hovertemplate: name + "<br>%{x:.3f} s<br>%{y:.1f} " + label + "<extra></extra>",
  };
}

function scanPairDeltas(samples) {
  const byCycle = new Map();
  for (const sample of samples) {
    const cycle = scanNumber(sample.cycle_index, -1);
    if (cycle < 0) continue;
    if (!byCycle.has(cycle)) byCycle.set(cycle, {});
    byCycle.get(cycle)[sample.phase] = scanNumber(sample.diff_mv, 0);
  }
  const pairs = [];
  for (const [cycle, phases] of [...byCycle.entries()].sort((a, b) => a[0] - b[0])) {
    if (!Number.isFinite(phases.UP) || !Number.isFinite(phases.DOWN)) continue;
    pairs.push({ cycle, delta: phases.DOWN - phases.UP });
  }
  return pairs;
}

function scanAxisForDisplay() {
  return scanDataset.axis === "horizontal" || scanAxisValue === "horizontal" ? "horizontal" : "vertical";
}

function scanOppositeForDisplay(value, axis) {
  if (window.ControlRegistry && window.ControlRegistry.opposite) return window.ControlRegistry.opposite(value, axis);
  return axis === "horizontal" ? (value === "LEFT" ? "RIGHT" : "LEFT") : (value === "UP" ? "DOWN" : "UP");
}

function scanPassDirections() {
  const axis = scanAxisForDisplay();
  const canonical = window.ControlRegistry && window.ControlRegistry.canonical
    ? window.ControlRegistry.canonical : (value) => {
      const words = String(value || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
      if (words.some((word) => word === "left" || word === "up" || word === "top")) return axis === "horizontal" ? "LEFT" : "UP";
      if (words.some((word) => word === "right" || word === "down" || word === "bottom")) return axis === "horizontal" ? "RIGHT" : "DOWN";
      return null;
    };
  const first = canonical(scanDataset.label_a || els.labelA.value, axis) || (axis === "horizontal" ? "LEFT" : "UP");
  let second = canonical(scanDataset.label_b || els.labelB.value, axis);
  if (!second || second === first) second = scanOppositeForDisplay(first, axis);
  return {
    axis,
    first,
    second,
    firstLabel: scanOppositeForDisplay(first, axis) + " → " + first,
    secondLabel: scanOppositeForDisplay(second, axis) + " → " + second,
  };
}

function scanPhaseDisplay(label) {
  const key = String(label || "");
  const directions = scanPassDirections();
  if (key === "UP_TO_DOWN" || key === "DOWN") return directions.firstLabel;
  if (key === "DOWN_TO_UP" || key === "UP") return directions.secondLabel;
  return key.replaceAll("_", " ");
}

function scanProfileTraces(samples) {
  const groups = new Map();
  for (const sample of samples) {
    const label = sample.pass || (sample.phase === "DOWN" ? "UP_TO_DOWN" : sample.phase === "UP" ? "DOWN_TO_UP" : "UNKNOWN");
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(sample);
  }
  const colors = { UP_TO_DOWN: "#f85149", DOWN_TO_UP: "#56d364", UP: "#56d364", DOWN: "#f85149" };
  return [...groups.entries()].map(([label, points]) => ({
    x: points.map((sample) => scanNumber(sample.time_ms, 0) / 1000),
    y: points.map((sample) => scanNumber(sample.diff_mv, 0)),
    type: "scatter",
    mode: "lines+markers",
    name: scanPhaseDisplay(label),
    line: { color: colors[label] || "#d2a8ff", width: 2 },
    marker: { color: colors[label] || "#d2a8ff", size: 4 },
    hovertemplate: scanPhaseDisplay(label) + "<br>%{x:.3f} s<br>%{y:.1f} mV<extra></extra>",
  }));
}

function scanPeaksBy(samples, key) {
  const peaks = {};
  for (const sample of samples) {
    const label = String(sample[key] || "");
    if (!label) continue;
    const value = scanNumber(sample.diff_mv, 0);
    if (peaks[label] === undefined || value > peaks[label]) peaks[label] = value;
  }
  return peaks;
}

function renderScanAggregate(samples, analysis) {
  if (!els.scanAggregate || !els.scanDiffMini) return;
  const backendPeaks = analysis && analysis.pass_peaks && Object.keys(analysis.pass_peaks).length
    ? analysis.pass_peaks : (analysis && analysis.phase_peaks) || {};
  const passPeaks = scanPeaksBy(samples, "pass");
  const phasePeaks = scanPeaksBy(samples, "phase");
  const grouped = Object.keys(passPeaks).length ? passPeaks : phasePeaks;
  const peaks = Object.keys(backendPeaks).length
    ? Object.fromEntries(Object.entries(backendPeaks).map(([key, value]) => [key, scanNumber(value.peak_mv, 0)]))
    : grouped;
  const bestPhase = analysis && analysis.best_phase
    ? analysis.best_phase
    : Object.keys(peaks).sort((a, b) => peaks[b] - peaks[a])[0];
  const best = scanNumber(analysis && analysis.best_mv, scanNumber(peaks[bestPhase], 0));
  const mode = scanDataset.mode || "LEGACY";
  const firstPass = scanPhaseDisplay("UP_TO_DOWN");
  const secondPass = scanPhaseDisplay("DOWN_TO_UP");
  const bestLabel = bestPhase ? scanPhaseDisplay(bestPhase) : "";
  const rows = [
    ["MODE", mode.replaceAll("_", " ")],
    ["STEPS / PASS", String(scanNumber(scanDataset.pass_steps, 0))],
    [firstPass, formatV(peaks.UP_TO_DOWN ?? peaks.DOWN ?? 0)],
    [secondPass, formatV(peaks.DOWN_TO_UP ?? peaks.UP ?? 0)],
    ["BEST PEAK", formatV(best) + (bestLabel ? " (" + bestLabel + ")" : "")],
    ["RECOVERY TARGET", formatV(best)],
  ];
  renderSummaryRows(rows);
  renderSummaryRows([
    [firstPass, formatV(peaks.UP_TO_DOWN ?? peaks.DOWN ?? 0)],
    [secondPass, formatV(peaks.DOWN_TO_UP ?? peaks.UP ?? 0)],
    ["BEST", formatV(best)],
  ], els.scanDiffMini);
}

function renderSummaryRows(rows, target) {
  const node = target || els.scanAggregate;
  if (!node) return;
  node.innerHTML = "";
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    node.appendChild(row);
  }
}

function renderScanSummary(samples, analysis) {
  if (!els.scanSummary) return;
  const values = samples.map((sample) => scanNumber(sample.diff_mv, 0));
  const peak = analysis ? scanNumber(analysis.max_mv, 0) : (values.length ? Math.max(...values) : 0);
  const low = analysis ? scanNumber(analysis.min_mv, 0) : (values.length ? Math.min(...values) : 0);
  const cycles = analysis ? scanNumber(analysis.cycle_count, 0) : Math.ceil(samples.length / 2);
  const count = analysis ? scanNumber(analysis.sample_count, samples.length) : samples.length;
  const pulse = scanNumber(scanDataset.pulse_width_us, 0);
  const pairs = scanPairDeltas(samples);
  const meanBias = pairs.length ? pairs.reduce((sum, pair) => sum + pair.delta, 0) / pairs.length : 0;
  const positiveBias = pairs.filter((pair) => pair.delta > 0).length;
  let top = "not set";
  const markedValue = scanDataset.top_mark_ms !== null && scanDataset.top_mark_ms !== undefined
    ? scanDataset.top_mark_ms : scanTopMs;
  if (markedValue !== null && markedValue !== undefined) {
    const marked = Number(markedValue);
    const start = Number(scanDataset.started_ms);
    if (marked > 1e12) top = "marked";
    else if (!Number.isFinite(start)) top = "marked";
    else {
      const delta = marked - start;
      if (delta < 0) top = "before " + Math.abs(delta / 1000).toFixed(2) + " s";
      else top = (delta / 1000).toFixed(2) + " s";
    }
  }
  const rows = [
    ["STATE", scanRunning ? "SCANNING" : "IDLE"],
    ["SCAN", scanDataset.scan_id ? "#" + scanDataset.scan_id : "none"],
    ["AXIS", scanDataset.axis === "horizontal" ? "HORIZONTAL" : "VERTICAL"],
    ["DIRECTION", scanDataset.direction || (scanStartLabel && scanTravelLabel ? scanStartLabel + " → " + scanTravelLabel : "not set")],
    ["ORIGIN", scanDataset.origin || scanTopOrigin || "not set"],
    ["PULSE", widthText(pulse)],
    ["SAMPLES", String(count)],
    ["CYCLES", String(cycles)],
    ["DURATION", (scanNumber(scanDataset.duration_ms, 0) / 1000).toFixed(2) + " s"],
    ["PEAK", formatV(peak)],
    ["MIN", formatV(low)],
    ["AVG BIAS", meanBias.toFixed(1) + " mV (" + positiveBias + "/" + pairs.length + ")"],
    ["TOP", top],
  ];
  els.scanSummary.innerHTML = "";
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    els.scanSummary.appendChild(row);
  }
}

function renderScanSamples(samples) {
  if (!els.scanSampleBody) return;
  els.scanSampleBody.innerHTML = "";
  const rows = samples.slice(-500).reverse();
  for (const sample of rows) {
    const directions = scanPassDirections();
    const pulseA = scanNumber(sample.pulse_direction, 0) >= 0;
    const label = pulseA ? (scanDataset.label_a || els.labelA.value || "A") : (scanDataset.label_b || els.labelB.value || "B");
    const travel = pulseA ? directions.first : directions.second;
    const direction = travel + " / " + label;
    const pass = sample.pass || sample.phase || "";
    const values = [
      (scanNumber(sample.time_ms, 0) / 1000).toFixed(3) + " s",
      String(scanNumber(sample.cycle_index, 0)),
      scanPhaseDisplay(pass),
      direction,
      formatV(sample.on_mv),
      formatV(sample.off_mv),
      formatV(sample.diff_mv),
    ];
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    els.scanSampleBody.appendChild(row);
  }
}

function updateScanControls() {
  if (!els.scanStart || !els.scanStop || !els.scanState) return;
  const connected = Boolean(els.connection && els.connection.classList.contains("connected"));
  els.scanStart.disabled = !connected || scanRunning;
  els.scanStop.disabled = !connected || !scanRunning;
  setBadge(els.scanState, scanRunning, "SCANNING", "IDLE");
  updateRecoveryControls();
}

function renderScan(data) {
  if (data) scanDataset = data;
  const samples = Array.isArray(scanDataset.samples) ? scanDataset.samples : [];

  plotlyLines(els.scanVoltageChart, [
    scanTrace(samples, "on_mv", "ON", "#56d364"),
    scanTrace(samples, "off_mv", "OFF", "#58a6ff"),
  ], "ON / OFF voltage", "mV", "time (s)");

  plotlyLines(els.scanDiffChart, scanProfileTraces(samples), "Differential voltage profiles", "mV", "time (s)");

  renderScanAggregate(samples, scanDataset.analysis);
  renderScanSummary(samples, scanDataset.analysis);
  renderScanSamples(samples);
  updateScanControls();
}

function combinedAxisSummary(axisData) {
  const directions = (axisData && axisData.directions) || [];
  if (!directions.length) return "no scans";
  return directions.map((entry) => entry.direction + " peak " + formatV(entry.peak_mv)).join(" · ");
}

function renderCombinedHeatmap(payload) {
  if (!els.scanHeatmapChart) return;
  if (!window.Plotly) {
    els.scanHeatmapChart.textContent = "Plotly.js unavailable";
    return;
  }
  const axes = (payload && payload.axes) || {};
  const steps = [];
  let maxSteps = 1;
  for (const key of ["horizontal", "vertical"]) {
    maxSteps = Math.max(maxSteps, scanNumber(axes[key] && axes[key].max_steps, 0));
  }
  for (let step = 1; step <= maxSteps; step++) steps.push(step);

  const values = [];
  for (const key of ["horizontal", "vertical"]) {
    const rows = (axes[key] && axes[key].rows) || [];
    for (const row of rows) {
      for (const value of row.diff_mv || []) {
        if (value !== null && value !== undefined && Number.isFinite(Number(value))) values.push(Number(value));
      }
    }
  }
  const low = values.length ? Math.min(...values) : 0;
  const high = values.length ? Math.max(...values) : 1;
  const zmin = low === high ? low - 1 : low;
  const zmax = low === high ? high + 1 : high;
  const colorscale = [
    [0, "#0b1c33"],
    [0.35, "#1f5c8f"],
    [0.65, "#d1a13b"],
    [1, "#f0f5ff"],
  ];
  const traces = [];
  const annotations = [];
  const axisLayout = [
    { key: "horizontal", label: "HORIZONTAL", xaxis: "x", yaxis: "y", yDomain: [0.56, 1], noteY: 1.02 },
    { key: "vertical", label: "VERTICAL", xaxis: "x2", yaxis: "y2", yDomain: [0, 0.42], noteY: 0.46 },
  ];

  for (const config of axisLayout) {
    const axisData = axes[config.key] || { rows: [], directions: [] };
    const rows = axisData.rows || [];
    annotations.push({
      x: 0.5,
      y: config.noteY,
      xref: "paper",
      yref: "paper",
      text: config.label + " · " + combinedAxisSummary(axisData),
      showarrow: false,
      font: { color: "#9fb3c8", size: 10 },
    });
    if (!rows.length) {
      annotations.push({
        x: 0.5,
        y: (config.yDomain[0] + config.yDomain[1]) / 2,
        xref: "paper",
        yref: "paper",
        text: "no " + config.key + " scans recorded",
        showarrow: false,
        font: { color: "#52657f", size: 11 },
      });
      continue;
    }
    const y = rows.map((row) => row.label);
    const z = [];
    const customdata = [];
    for (const row of rows) {
      const valuesByStep = new Map();
      for (let index = 0; index < (row.steps || []).length; index++) {
        valuesByStep.set(scanNumber(row.steps[index], index + 1), row.diff_mv[index]);
      }
      z.push(steps.map((step) => valuesByStep.get(step) ?? null));
      customdata.push(steps.map((step) => {
        if (!valuesByStep.has(step)) return ["", "", "", 0];
        return [row.direction, row.mark_origin, row.origin_inferred ? "inferred" : "marked", row.scan_id];
      }));
    }
    traces.push({
      type: "heatmap",
      x: steps,
      y,
      z,
      customdata,
      xaxis: config.xaxis,
      yaxis: config.yaxis,
      zmin,
      zmax,
      colorscale,
      showscale: config.key === "horizontal",
      colorbar: { title: { text: "mV", side: "right" }, thickness: 12, len: 0.35, y: 0.78 },
      hovertemplate: "%{y}<br>step %{x}<br>%{z:.2f} mV<extra>%{customdata[0]} from %{customdata[1]} (%{customdata[2]})</extra>",
    });
  }

  const layout = scanPlotLayout("Directional response by step from marked start", "scan / pass", "steps from marked start", {
    paper_bgcolor: "#111827",
    plot_bgcolor: "#0d1117",
    margin: { l: 170, r: 30, t: 55, b: 45 },
    xaxis: { domain: [0, 1], anchor: "y", title: { text: "steps from marked start" }, gridcolor: "#1f2937" },
    yaxis: { domain: [0.56, 1], autorange: "reversed", automargin: true, gridcolor: "#1f2937" },
    xaxis2: { domain: [0, 1], anchor: "y2", matches: "x", title: { text: "steps from marked start" }, gridcolor: "#1f2937" },
    yaxis2: { domain: [0, 0.42], autorange: "reversed", automargin: true, gridcolor: "#1f2937" },
    annotations,
    showlegend: false,
  });
  window.Plotly.react(els.scanHeatmapChart, traces, layout, plotlyConfig);

  if (els.scanHeatmapInfo) {
    els.scanHeatmapInfo.textContent = (payload && payload.notes && payload.notes[0]) || "steps from marked start";
  }
  if (els.scanHeatmapSummary) {
    const rows = [];
    for (const key of ["horizontal", "vertical"]) {
      const axisData = axes[key] || { directions: [] };
      for (const entry of axisData.directions || []) {
        rows.push([
          key.toUpperCase() + " " + entry.direction,
          formatV(entry.peak_mv) + " peak · best step " + entry.best_step + " · " + entry.sample_count + " samples",
        ]);
      }
    }
    renderSummaryRows(rows.length ? rows : [["DIRECTIONS", "no scan data"]], els.scanHeatmapSummary);
  }
}

async function loadCombinedScans() {
  try {
    renderCombinedHeatmap(await api("/api/scans/combined?limit=12"));
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

async function loadLatestScan() {
  try {
    const list = await api("/api/scans");
    const active = (list.scans || []).find((row) => row.active) || (list.scans || [])[0];
    if (!active) {
      scanRunning = false;
      renderScan(emptyScanDataset());
      loadCombinedScans();
      return;
    }
    const data = await api("/api/scans/" + active.scan_id + "/analysis");
    scanRunning = Boolean(active.active);
    if (data.top_mark_ms !== null && data.top_mark_ms !== undefined) scanTopMs = Number(data.top_mark_ms);
    scanTopOrigin = data.top_origin || "";
    scanStartLabel = data.start_label || "";
    scanTravelLabel = data.travel_label || "";
    if (data.axis === "vertical" || data.axis === "horizontal") scanAxisValue = data.axis;
    renderScan(data);
    loadCombinedScans();
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

function scanDirectionForMode() {
  const directions = window.ControlRegistry && window.ControlRegistry.directions
    ? window.ControlRegistry.directions()
    : { startA: "DOWN", travelA: "UP", startB: "UP", travelB: "DOWN" };
  const mode = scanNumber(els.scanMode ? els.scanMode.value : 3, 3);
  const first = mode === 2 ? { start: directions.startB, travel: directions.travelB } :
    { start: directions.startA, travel: directions.travelA };
  return { mode, first, directions };
}

async function startScan() {
  if (window.ControlRegistry && !window.ControlRegistry.validateDependencies(["scanAxis", "scanMode", "scanSteps"], true)) return;
  const axis = window.ControlRegistry ? window.ControlRegistry.axis() : (els.scanAxis && els.scanAxis.value === "horizontal" ? "horizontal" : "vertical");
  const direction = scanDirectionForMode();
  const steps = scanNumber(els.scanSteps ? els.scanSteps.value : 10, 10);
  await annotate("SCAN_AXIS", axis);
  await annotate("SCAN_DIR", axis + "," + direction.first.start + "," + direction.first.travel);
  await ensureLedOff();
  await sendCommand("SCAN START " + Math.round(direction.mode) + " " + Math.round(steps));
}

async function stopScan() {
  await sendCommand("SCAN STOP");
}

async function markScanTop() {
  const direction = scanDirectionForMode();
  await annotate("SCAN_TOP", direction.first.start);
}

function renderRecoverySummary(samples) {
  if (!els.recoverSummary) return;
  const values = samples.map((sample) => scanNumber(sample.diff_mv, 0));
  const peak = values.length ? Math.max(...values) : 0;
  const last = values.length ? values[values.length - 1] : 0;
  const target = scanNumber(recoveryDataset.target_mv, recoveryTargetMv);
  const upDuty = scanNumber(recoveryDataset.up_duty_pct,
    Number(els.recoverUpDuty ? els.recoverUpDuty.value : 0));
  const downDuty = scanNumber(recoveryDataset.down_duty_pct,
    Number(els.recoverDownDuty ? els.recoverDownDuty.value : 0));
  const steps = scanNumber(recoveryDataset.step_count, samples.length);
  const kp = scanNumber(recoveryDataset.kp, scanNumber(recoveryDataset.gain,
    Number(els.recoverGain ? els.recoverGain.value : 0)));
  const ki = scanNumber(recoveryDataset.ki, Number(els.recoverKi ? els.recoverKi.value : 0));
  const kd = scanNumber(recoveryDataset.kd, Number(els.recoverKd ? els.recoverKd.value : 0));
  const latest = samples.length ? samples[samples.length - 1] : {};
  const pulse = scanNumber(latest.pulse_us, 0);
  const outputDuty = scanNumber(latest.output_duty_pct, recoveryDataset.duty_pct);
  const periodUs = scanNumber(latest.period_us, recoveryDataset.period_us);
  const filtered = scanNumber(latest.filtered_mv, last);
  const filterSamples = scanNumber(recoveryDataset.filter_samples,
    scanNumber(recoveryDataset.noise_samples,
      scanNumber(els.recoverNoiseSamples ? els.recoverNoiseSamples.value : 3, 3)));
  const interval = scanNumber(recoveryDataset.interval_ms,
    scanNumber(els.recoverInterval ? els.recoverInterval.value : 20, 20));
  const stableSteps = scanNumber(recoveryDataset.stable_steps,
    scanNumber(els.recoverStable ? els.recoverStable.value : 3, 3));
  const overshoots = scanNumber(recoveryDataset.overshoot_count, 0);
  const rows = [
    ["LED", ledOn ? "ON" : "OFF"],
    ["STATE", recoveryRunning ? "RECOVERING" : "IDLE"],
    ["RECOVERY", recoveryDataset.recover_id ? "#" + recoveryDataset.recover_id : "none"],
    ["TARGET", formatV(target)],
    ["UP / DOWN DUTY", formatDuty(upDuty) + " / " + formatDuty(downDuty)],
    ["KP / KI / KD", kp.toFixed(2) + " / " + ki.toFixed(2) + " / " + kd.toFixed(2)],
    ["PERIOD", periodUs ? formatPos(periodUs) : "-"],
    ["PULSE", widthText(pulse)],
    ["OUTPUT DUTY", formatDuty(outputDuty)],
    ["FILTER", String(filterSamples)],
    ["INTERVAL", String(interval) + " ms"],
    ["STABLE", String(stableSteps)],
    ["OVERSHOOTS", String(overshoots)],
    ["STEPS", String(steps)],
    ["DIFF", formatV(last)],
    ["FILTERED", formatV(filtered)],
    ["PEAK", formatV(peak)],
    ["ERROR", formatV(target - filtered)],
    ["P / I / D", formatDuty(latest.p_term_pct) + " / " + formatDuty(latest.i_term_pct) + " / " + formatDuty(latest.d_term_pct)],
    ["CTRL STATE", latest.state_name || "none"],
    ["REASON", recoveryDataset.reason_name || "none"],
  ];
  els.recoverSummary.innerHTML = "";
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    els.recoverSummary.appendChild(row);
  }
}

function renderRecoverySteps(samples) {
  if (!els.recoverStepBody) return;
  els.recoverStepBody.innerHTML = "";
  const rows = samples.slice(-500).reverse();
  for (const sample of rows) {
    const dirValue = scanNumber(sample.dir !== undefined ? sample.dir : sample.pulse_direction, 0);
    const dirText = dirValue < 0 ? "UP" : dirValue > 0 ? "DOWN" : "-";
    const values = [
      String(scanNumber(sample.step, 0)),
      dirText,
      (scanNumber(sample.time_ms, 0) / 1000).toFixed(3) + " s",
      formatPos(scanNumber(sample.period_us, dirValue < 0 ? 100000 : 40000)),
      widthText(scanNumber(sample.pulse_us, 0)),
      String(scanNumber(sample.capture_id, 0)),
      formatV(sample.diff_mv),
      formatV(sample.filtered_mv),
      formatV(sample.error_mv),
      formatDuty(sample.p_term_pct),
      formatDuty(sample.i_term_pct),
      formatDuty(sample.d_term_pct),
      formatDuty(scanNumber(sample.output_duty_pct, sample.duty_pct)),
      sample.state_name || "",
    ];
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    els.recoverStepBody.appendChild(row);
  }
}

function updateRecoveryControls() {
  if (!els.recoverStart || !els.recoverStop || !els.recoverState) return;
  const connected = Boolean(els.connection && els.connection.classList.contains("connected"));
  const target = Number(els.recoverTarget ? els.recoverTarget.value : recoveryTargetMv) || 0;
  if (els.ledOn) els.ledOn.disabled = !connected || ledOn || recoveryRunning || scanRunning;
  if (els.ledOff) els.ledOff.disabled = !connected || !ledOn;
  els.recoverStart.disabled = !connected || !target || recoveryRunning || scanRunning;
  els.recoverStop.disabled = !connected || !recoveryRunning;
  setBadge(els.recoverState, recoveryRunning, "RECOVERING", ledOn ? "LED ON" : "IDLE");
  if (els.modState) setBadge(els.modState, ledOn, "D9 HIGH", "D9 LOW");
}

function renderRecovery(data) {
  if (data) recoveryDataset = data;
  const samples = Array.isArray(recoveryDataset.samples) ? recoveryDataset.samples : [];
  const useRecoveryChords = recoveryRunning && samples.length > 0;
  const source = useRecoveryChords ? "recovery" : "scan";
  const sourceSamples = useRecoveryChords ? samples : recoverySourceSamples;
  plotlyChords(els.recoverChordChart, sourceSamples, source);
  if (els.chordSource) {
    els.chordSource.textContent = useRecoveryChords
      ? "active recovery steps"
      : (recoverySourceSamples.length ? "last completed scan" : "no data");
  }
  renderRecoverySummary(samples);
  renderRecoverySteps(samples);
  updateRecoveryControls();
}

async function refreshRecoveryTarget() {
  try {
    const list = await api("/api/scans");
    const completed = (list.scans || []).filter((row) => !row.active);
    const scan = completed[0];
    if (!scan) {
      recoveryTargetMv = 0;
      recoverySourceSamples = [];
      renderRecovery();
      return;
    }
    const data = await api("/api/scans/" + scan.scan_id);
    const analysisData = await api("/api/scans/" + scan.scan_id + "/analysis");
    const analysisResult = analysisData.analysis || {};
    recoveryTargetMv = scanNumber(analysisResult.best_mv, scanNumber(analysisResult.max_mv, 0));
    recoverySourceSamples = (data.samples || []).map((sample) => ({
      cycle_index: scanNumber(sample.cycle_index, 0),
      step: scanNumber(sample.cycle_index, 0),
      diff_mv: scanNumber(sample.diff_mv, 0),
    }));
    if (els.recoverTarget && document.activeElement !== els.recoverTarget) {
      els.recoverTarget.value = String(Math.round(recoveryTargetMv));
    }
    renderRecovery();
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

async function loadLatestRecovery() {
  try {
    const list = await api("/api/recover");
    const active = (list.recoveries || []).find((row) => row.active) || (list.recoveries || [])[0];
    if (!active) {
      recoveryRunning = false;
      renderRecovery(emptyRecoveryDataset());
      return;
    }
    const data = await api("/api/recover/" + active.recover_id);
    recoveryRunning = Boolean(active.active);
    renderRecovery(data);
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

async function startRecovery() {
  if (window.ControlRegistry && !window.ControlRegistry.validateDependencies([
    "recoverTarget", "recoverGain", "recoverKi", "recoverKd", "recoverUpDuty",
    "recoverDownDuty", "recoverTol", "recoverMaxSteps", "recoverNoiseSamples",
    "recoverInterval", "recoverStable",
  ], true)) return;
  const target = scanNumber(els.recoverTarget ? els.recoverTarget.value : recoveryTargetMv, recoveryTargetMv);
  const kp = scanNumber(els.recoverGain ? els.recoverGain.value : 0.5, 0.5);
  const ki = scanNumber(els.recoverKi ? els.recoverKi.value : 0.02, 0.02);
  const kd = scanNumber(els.recoverKd ? els.recoverKd.value : 0, 0);
  const upDuty = Math.min(100, Math.max(0,
    scanNumber(els.recoverUpDuty ? els.recoverUpDuty.value : 0, 0)));
  const downDuty = Math.min(100, Math.max(0,
    scanNumber(els.recoverDownDuty ? els.recoverDownDuty.value : 0, 0)));
  const tol = scanNumber(els.recoverTol ? els.recoverTol.value : 5, 5);
  const maxSteps = scanNumber(els.recoverMaxSteps ? els.recoverMaxSteps.value : 120, 120);
  const filterSamples = Math.min(20, Math.max(1,
    Math.round(scanNumber(els.recoverNoiseSamples ? els.recoverNoiseSamples.value : 3, 3))));
  const interval = Math.min(1000, Math.max(0,
    Math.round(scanNumber(els.recoverInterval ? els.recoverInterval.value : 20, 20))));
  const stableSteps = Math.min(20, Math.max(1,
    Math.round(scanNumber(els.recoverStable ? els.recoverStable.value : 3, 3))));
  if (!target) {
    els.lastResponse.textContent = "target required";
    return;
  }
  await ensureLedOff();
  await sendCommand("RECOVER START " + Math.round(target) + " " + kp.toFixed(2)
    + " " + upDuty.toFixed(2) + " " + downDuty.toFixed(2) + " " + Math.round(tol)
    + " " + Math.round(maxSteps) + " " + filterSamples + " " + ki.toFixed(3)
    + " " + kd.toFixed(3) + " " + interval + " " + stableSteps);
}

async function stopRecovery() {
  await sendCommand("RECOVER STOP");
}

async function setLed(on) {
  ledOn = Boolean(on);
  updateRecoveryControls();
  await sendCommand(on ? "LED ON" : "LED OFF");
}

async function ensureLedOff() {
  if (!ledOn) return;
  ledOn = false;
  updateRecoveryControls();
  await sendCommand("LED OFF");
}

async function api(path, options) {
  const response = await fetch(path, options);
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    throw new Error(response.ok ? "server returned non-JSON" : "server endpoint missing; restart Flask");
  }
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || ("request failed (" + response.status + ")"));
  }
  return data;
}

function setBadge(element, on, onText, offText) {
  element.textContent = on ? onText : offText;
  element.className = "badge " + (on ? "connected" : "disconnected");
}

function widthText(us) {
  const value = Math.max(0, Number(us) || 0);
  if (value < 1000) return value.toFixed(value % 1 ? 1 : 0) + " us";
  return (value / 1000).toFixed(2) + " ms";
}

function derivedWidthUs(freq, duty) {
  const hz = Math.max(1, Math.min(60, Number(freq) || 10));
  const pct = Math.max(10, Math.min(90, Number(duty) || 50));
  return Math.max(1, 1000000 / hz * pct / 100);
}

function pulseWidthText(freq, duty, widthUs) {
  const reported = Number(widthUs) || 0;
  return widthText(reported >= 1 ? reported : derivedWidthUs(freq, duty));
}

function updatePulseWidth(widthUs) {
  els.pulseWidth.textContent = pulseWidthText(els.pulseFreq.value, els.pulseDuty.value, widthUs);
}

function setManualFields(manual) {
  if (!manual) return;
  const d9High = Boolean(manual.mod_on);
  setBadge(els.modState, d9High, "D9 HIGH", "D9 LOW");
  const direction = manual.pin_name || "OFF";
  setBadge(els.pulseState, direction !== "OFF", direction, "OFF");

  const widthUs = Number(manual.width_us || derivedWidthUs(manual.freq_hz, manual.duty_pct));
  if (document.activeElement !== els.pulseFreq) els.pulseFreq.value = Number(manual.freq_hz || 10).toFixed(2);
  if (document.activeElement !== els.pulseDuty) els.pulseDuty.value = String(Number(manual.duty_pct || 50));
  updatePulseWidth(widthUs);

  const rows = [
    ["D9", d9High ? "HIGH" : "LOW"],
    ["DIRECTION", direction],
    ["FREQ", Number(manual.freq_hz || 0).toFixed(2) + " Hz"],
    ["DUTY", String(Number(manual.duty_pct || 0)) + "%"],
    ["WIDTH", widthText(widthUs)],
  ];
  els.manualSummary.innerHTML = "";
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    els.manualSummary.appendChild(row);
  }
}

function setLabels(labels) {
  if (!labels) return;
  if (labels.pulse_a && document.activeElement !== els.labelA) els.labelA.value = labels.pulse_a;
  if (labels.pulse_b && document.activeElement !== els.labelB) els.labelB.value = labels.pulse_b;
  const a = els.labelA.value.trim() || "A";
  const b = els.labelB.value.trim() || "B";
  els.labelPreview.textContent = "A = " + a + "    B = " + b;
  els.pulseAOn.textContent = a + " PULSE";
  els.pulseBOn.textContent = b + " PULSE";
  if (window.ControlRegistry) window.ControlRegistry.refreshScanLabels();
}

function updateManualDisabled(connected) {
  const ids = ["sampleOnce", "pulseAOn", "pulseBOn", "pulseOff", "applyPulseSettings", "applySampling", "applyAutoConfig"];
  for (const id of ids) {
    const button = document.getElementById(id);
    if (button) button.disabled = !connected;
  }
}

function averageValues(values) {
  const nums = values.map(Number);
  const valid = nums.filter((value) => Number.isFinite(value));
  if (!valid.length) return 0;
  const sum = valid.reduce((total, value) => total + value, 0);
  return sum / valid.length;
}

function formatSampleAverage(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(1) : "0.0";
}

function renderMSample(sample) {
  if (!sample || !sample.raw || !sample.mv) return;
  const count = Number(sample.count) || 5;
  els.msampleInfo.textContent = "capture " + (sample.capture_id || 0) + " - " + (count * 2) + " readings";

  const highReadings = sample.raw_high || sample.raw.slice(0, count);
  const lowReadings = sample.raw_low || sample.raw.slice(count, count * 2);
  const highMillivolts = sample.mv_high || sample.mv.slice(0, count);
  const lowMillivolts = sample.mv_low || sample.mv.slice(count, count * 2);
  const averages = [
    ["D9 HIGH average raw", formatSampleAverage(averageValues(highReadings))],
    ["D9 HIGH average mV", formatSampleAverage(averageValues(highMillivolts))],
    ["D9 LOW average raw", formatSampleAverage(averageValues(lowReadings))],
    ["D9 LOW average mV", formatSampleAverage(averageValues(lowMillivolts))],
  ];
  els.msampleAverage.innerHTML = "";
  for (const [label, value] of averages) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    els.msampleAverage.appendChild(row);
  }

  els.msampleBody.innerHTML = "";
  for (let i = 0; i < count * 2; i++) {
    const high = i < count;
    const values = [high ? "D9 HIGH" : "D9 LOW", String(high ? i + 1 : i - count + 1),
      String(sample.raw[i] || 0), String(sample.mv[i] || 0)];
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    els.msampleBody.appendChild(row);
  }
}

async function annotate(type, value, key) {
  const payload = { type, value };
  if (key) payload.key = key;
  await api("/api/annotation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function sampleOnce() {
  const label = els.sampleLabel.value.trim();
  if (label) await annotate("NOTE", label);
  await sendCommand("SAMPLE");
}

async function recordNote() {
  const label = els.sampleLabel.value.trim();
  await annotate("NOTE", label || "manual note");
}

async function saveLabels() {
  await annotate("LABEL", els.labelA.value.trim() || "A", "pulse_a");
  await annotate("LABEL", els.labelB.value.trim() || "B", "pulse_b");
  setLabels({ pulse_a: els.labelA.value.trim() || "A", pulse_b: els.labelB.value.trim() || "B" });
}

function clearRecordedData() {
  readingHistory = [];
  analysisHistory = [];
  latestBest = null;
  latestMax = null;
  analysisHoverIndex = null;
  controlHistory = [];
  scanDataset = emptyScanDataset();
  scanStartMs = null;
  scanRunning = false;
  scanTopMs = null;
  scanTopOrigin = "";
  scanStartLabel = "";
  scanTravelLabel = "";
  scanAxisValue = "vertical";
  ledOn = false;
  recoveryDataset = emptyRecoveryDataset();
  recoverySourceSamples = [];
  recoveryRunning = false;
  recoveryTargetMv = 0;
  els.eventsBody.innerHTML = "";
  els.diff.textContent = formatV(0);
  els.max.textContent = formatV(0);
  els.best.textContent = formatV(0);
  els.on.textContent = formatV(0);
  els.off.textContent = formatV(0);
  els.capture.textContent = "0";
  els.captureState.textContent = "capture 0";
  els.pos.textContent = formatPos(0);
  els.events.textContent = "0";
  els.msampleInfo.textContent = "no sample yet";
  els.msampleAverage.textContent = "no sample yet";
  els.msampleBody.innerHTML = "";
  els.lastNote.textContent = "";
  els.lastResponse.textContent = "";
  if (fftTimer) {
    clearTimeout(fftTimer);
    fftTimer = null;
  }
  fftPayload = null;
  renderCombinedHeatmap(null);
  drawReadings();
  drawAnalysis();
  drawVoltage();
  drawControl();
  drawFft({ frequencies: [], magnitudes: [], message: "no data" });
  renderScan();
}

async function resetData() {
  if (!window.confirm("Clear all recorded data and start a fresh sampling period?")) return;
  try {
    const data = await api("/api/reset", { method: "POST" });
    clearRecordedData();
    lastSeq = Number(data.state && data.state.events_seen ? data.state.events_seen : 0);
    applyState(data.state);
  } catch (error) {
    els.lastResponse.textContent = error.message;
    console.error(error);
  }
}

async function applyPulseSettings() {
  const freq = Math.max(1, Math.min(60, Number(els.pulseFreq.value) || 10));
  const duty = Math.max(10, Math.min(90, Number(els.pulseDuty.value) || 50));
  els.pulseFreq.value = freq.toFixed(2);
  els.pulseDuty.value = String(duty);
  updatePulseWidth(derivedWidthUs(freq, duty));
  await sendCommand("FREQ " + freq.toFixed(2));
  await sendCommand("DUTY " + duty);
}

function manualAction(handler) {
  return () => handler().catch((error) => {
    els.lastResponse.textContent = error.message;
    console.error(error);
  });
}

async function refreshPorts() {
  const data = await api("/api/ports");
  const current = els.ports.value;
  els.ports.innerHTML = "";
  if (!data.ports.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No serial ports found";
    els.ports.appendChild(option);
  }
  for (const port of data.ports) {
    const option = document.createElement("option");
    option.value = port.device;
    option.textContent = port.device + " - " + port.description;
    els.ports.appendChild(option);
  }
  if (current && data.ports.some((port) => port.device === current)) {
    els.ports.value = current;
  }
}

async function connect() {
  if (!els.ports.value) return;
  try {
    const data = await api("/api/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ port: els.ports.value, baud: 115200 }),
    });
    updateConnection(data.state);
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

async function disconnect() {
  const data = await api("/api/disconnect", { method: "POST" });
  updateConnection(data.state);
}

async function sendCommand(cmd) {
  const value = String(cmd || els.commandInput.value || "").trim();
  if (!value) return;
  try {
    await api("/api/command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: value }),
    });
    els.commandInput.value = "";
  } catch (error) {
    els.lastResponse.textContent = error.message;
  }
}

function updateConnection(state) {
  if (!state) return;
  remoteMode = Boolean(state.remote);
  if (remoteMode) {
    const bridgeOnline = Boolean(state.bridge_online);
    const serialConnected = bridgeOnline && Boolean(state.serial_connected);
    const connected = Boolean(state.connected);
    const port = state.port || "";
    els.connection.textContent = bridgeOnline
      ? (serialConnected ? "BRIDGE " + port : "BRIDGE NO SERIAL")
      : "BRIDGE OFFLINE";
    els.connection.className = "badge " + (connected ? "connected" : "disconnected");
    els.portField.hidden = true;
    els.refreshPorts.hidden = true;
    els.connect.hidden = true;
    els.disconnect.hidden = true;
    els.portInfo.textContent = "";
    els.remoteInfo.hidden = false;
    els.remoteInfo.textContent = bridgeOnline
      ? (serialConnected ? "Bridge online · " + port + " · baud " + state.baud : "Bridge online · serial disconnected")
      : "Bridge offline · waiting for PC agent";
    updateManualDisabled(connected);
    updateScanControls();
    return;
  }
  els.portField.hidden = false;
  els.refreshPorts.hidden = false;
  els.connect.hidden = false;
  els.disconnect.hidden = false;
  els.remoteInfo.hidden = true;
  const connected = Boolean(state.connected);
  els.connection.textContent = connected ? "CONNECTED " + (state.port || "") : "DISCONNECTED";
  els.connection.className = "badge " + (connected ? "connected" : "disconnected");
  els.connect.disabled = connected || !els.ports.value;
  els.disconnect.disabled = !connected;
  els.portInfo.textContent = connected ? "Baud " + state.baud : "";
  updateManualDisabled(connected);
  updateScanControls();
}

function applyState(state) {
  if (!state) return;
  updateConnection(state);
  els.mode.textContent = state.mode || "SAMPLE";
  els.status.textContent = state.status || "IDLE";
  if (state.scan) scanRunning = Boolean(state.scan.active);
  if (state.scan_top_ms !== undefined && state.scan_top_ms !== null) scanTopMs = Number(state.scan_top_ms);
  scanTopOrigin = state.scan_top_origin || "";
  scanStartLabel = state.scan_start_label || "";
  scanTravelLabel = state.scan_travel_label || "";
  if (state.led_on !== undefined && state.led_on !== null) {
    ledOn = Boolean(state.led_on);
  } else if (state.last_led && state.last_led.on !== undefined) {
    ledOn = Boolean(state.last_led.on);
  }
  if (state.scan && state.scan.axis) scanAxisValue = state.scan.axis;
  else if (state.scan_axis) scanAxisValue = state.scan_axis;
  updateScanControls();
  els.diff.textContent = formatV(state.diff_mv);
  els.max.textContent = formatV(state.max_mv);
  els.best.textContent = formatV(state.best_mv);
  els.on.textContent = formatV(state.on_mv);
  els.off.textContent = formatV(state.off_mv);
  els.capture.textContent = String(state.capture_id || 0);
  els.captureState.textContent = "capture " + String(state.capture_id || 0);
  els.pos.textContent = formatPos(state.pos_us);
  els.events.textContent = String(state.events_seen || 0);
  setManualFields(state.manual);
  setLabels(state.labels);
  applySamplingFields(state.last_sampling);
  applyAutoConfigFields(state.last_acfg);
  renderMSample(state.last_msample);
  els.lastNote.textContent = state.last_note ? "Last note: " + state.last_note : "";
  if (state.last_response) {
    els.lastResponse.textContent = state.last_response.kind + " " + state.last_response.cmd;
  }
}

function appendEventRow(event) {
  const row = document.createElement("tr");
  row.className = (event.direction || "").toLowerCase();
  const values = [
    event.seq,
    event.ts,
    event.direction,
    event.kind,
    event.type,
    event.raw,
  ];
  for (const value of values) {
    const cell = document.createElement("td");
    cell.textContent = value === undefined || value === null ? "" : String(value);
    row.appendChild(cell);
  }
  els.eventsBody.appendChild(row);
  while (els.eventsBody.childElementCount > 250) {
    els.eventsBody.removeChild(els.eventsBody.firstChild);
  }
  els.logScroll.scrollTop = els.logScroll.scrollHeight;
}

function handleEvent(event, initial) {
  if (!event) return;
  const isReset = event.type === "RESET";
  if (!initial && !isReset && event.seq <= lastSeq) return;
  if (isReset) {
    if (!initial) clearRecordedData();
    lastSeq = Number(event.seq || 0);
  } else {
    lastSeq = Math.max(lastSeq, Number(event.seq || 0));
  }
  appendEventRow(event);

  const fields = event.fields || {};
  const analysisEvent = event.type === "READING" || event.type === "BEST" || event.type === "MAX" ||
    event.type === "PULSE" || event.type === "SEEKDIR" || event.type === "DONE";
  if (!initial && analysisEvent) addAnalysisEvent(event);

  if (isReset) {
    els.lastResponse.textContent = "RESET";
  } else if (event.type === "MODE") {
    els.mode.textContent = fields.mode || els.mode.textContent;
  } else if (event.type === "STATUS") {
    els.mode.textContent = fields.mode || els.mode.textContent;
    els.status.textContent = fields.status || els.status.textContent;
    els.on.textContent = formatV(fields.on_mv);
    els.off.textContent = formatV(fields.off_mv);
    els.diff.textContent = formatV(fields.diff_mv);
    els.max.textContent = formatV(fields.max_mv);
  } else if (event.type === "READING") {
    readingHistory.push({
      ms: Number(fields.ms) || 0,
      epoch: Number(event.epoch) || 0,
      on_mv: fields.on_mv,
      off_mv: fields.off_mv,
      diff_mv: fields.diff_mv,
    });
    if (readingHistory.length > 300) readingHistory.shift();
    els.on.textContent = formatV(fields.on_mv);
    els.off.textContent = formatV(fields.off_mv);
    els.diff.textContent = formatV(fields.diff_mv);
    els.capture.textContent = String(fields.capture_id || 0);
    els.captureState.textContent = "capture " + String(fields.capture_id || 0);
    drawReadings();
  } else if (event.type === "MANUAL") {
    setManualFields(fields);
  } else if (event.type === "MSAMPLE") {
    renderMSample(fields);
  } else if (event.type === "LABEL") {
    const labels = {};
    labels[fields.key] = fields.value;
    setLabels(labels);
  } else if (event.type === "NOTE") {
    els.lastNote.textContent = "Last note: " + (fields.text || "");
  } else if (event.type === "BEST") {
    els.best.textContent = formatV(fields.best_mv);
    els.pos.textContent = formatPos(fields.pos_us);
  } else if (event.type === "MAX") {
    els.max.textContent = formatV(fields.max_mv);
  } else if (event.type === "SAMPLING") {
    applySamplingFields(fields);
  } else if (event.type === "ACFG") {
    applyAutoConfigFields(fields);
  } else if (event.type === "SCAN_AXIS") {
    if (fields.axis === "vertical" || fields.axis === "horizontal") scanAxisValue = fields.axis;
  } else if (event.type === "SCAN_DIR") {
    if (fields.axis === "vertical" || fields.axis === "horizontal") scanAxisValue = fields.axis;
    scanStartLabel = fields.start || "";
    scanTravelLabel = fields.travel || "";
  } else if (event.type === "SCAN_TOP") {
    scanTopMs = scanNumber(fields.ms, 0);
    scanTopOrigin = fields.origin || "";
    scanDataset.top_mark_ms = scanTopMs;
    scanDataset.top_origin = scanTopOrigin;
    if (!initial) renderScan();
  } else if (event.type === "SCAN_START") {
    const startMs = scanNumber(fields.ms, 0);
    scanStartMs = startMs;
    scanRunning = true;
    scanDataset = {
      scan_id: scanNumber(fields.scan_id, 0),
      axis: scanAxisValue,
      pulse_width_us: scanNumber(fields.pulse_us, 0),
      mode_id: scanNumber(fields.mode_id, 0),
      mode: fields.mode || "LEGACY",
      pass_steps: scanNumber(fields.pass_steps, 0),
      top_mark_ms: scanTopMs,
      top_origin: scanTopOrigin,
      start_label: scanStartLabel,
      travel_label: scanTravelLabel,
      direction: scanStartLabel && scanTravelLabel ? scanStartLabel + " → " + scanTravelLabel : "",
      origin: scanTopOrigin,
      started_ms: startMs,
      ended_ms: null,
      duration_ms: 0,
      sample_count: 0,
      samples: [],
    };
    if (!initial) renderScan();
  } else if (event.type === "SCAN_SAMPLE") {
    const sampleId = scanNumber(fields.scan_id, 0);
    const sampleMs = scanNumber(fields.ms, 0);
    if (!scanDataset.scan_id || scanDataset.scan_id !== sampleId) {
      scanStartMs = sampleMs;
      scanRunning = true;
      scanDataset = {
        scan_id: sampleId,
        axis: scanAxisValue,
        pulse_width_us: scanNumber(fields.pulse_us, 0),
        mode_id: scanNumber(fields.mode_id, 0),
        mode: fields.mode || "LEGACY",
        pass_steps: scanNumber(fields.pass_steps, 0),
        top_mark_ms: scanTopMs,
        top_origin: scanTopOrigin,
        start_label: scanStartLabel,
        travel_label: scanTravelLabel,
        direction: scanStartLabel && scanTravelLabel ? scanStartLabel + " → " + scanTravelLabel : "",
        origin: scanTopOrigin,
        started_ms: sampleMs,
        ended_ms: null,
        duration_ms: 0,
        sample_count: 0,
        samples: [],
      };
    }
    scanDataset.samples.push({
      time_ms: Math.max(0, sampleMs - scanStartMs),
      cycle_index: scanNumber(fields.cycle_index, 0),
      phase: fields.phase || "UNKNOWN",
      pass: fields.pass_name || "",
      pass_id: scanNumber(fields.pass_id, 0),
      pulse_direction: scanNumber(fields.dir, 0),
      pulse_us: scanNumber(fields.pulse_us, 0),
      capture_id: scanNumber(fields.capture_id, 0),
      on_mv: scanNumber(fields.on_mv, 0),
      off_mv: scanNumber(fields.off_mv, 0),
      diff_mv: scanNumber(fields.diff_mv, 0),
    });
    scanDataset.sample_count = scanDataset.samples.length;
    scanDataset.duration_ms = Math.max(0, sampleMs - scanStartMs);
    scanRunning = true;
    if (!initial) renderScan();
  } else if (event.type === "SCAN_END") {
    scanDataset.ended_ms = scanNumber(fields.ms, 0);
    scanDataset.duration_ms = scanNumber(fields.elapsed_ms, Math.max(0, scanDataset.ended_ms - scanNumber(scanDataset.started_ms, scanDataset.ended_ms)));
    scanDataset.sample_count = scanNumber(fields.sample_count, scanDataset.samples.length);
    scanDataset.reason = fields.reason;
    scanRunning = false;
    if (!initial) {
      renderScan();
      refreshRecoveryTarget();
      loadCombinedScans();
    }
  } else if (event.type === "LED") {
    ledOn = Boolean(fields.on);
    if (!initial) renderRecovery();
  } else if (event.type === "RECOVER_START") {
    const startMs = scanNumber(fields.ms, 0);
    const target = scanNumber(fields.target_mv, 0);
    const kp = scanNumber(fields.kp, scanNumber(fields.gain, 0.5));
    const ki = scanNumber(fields.ki, 0.02);
    const kd = scanNumber(fields.kd, 0);
    const upDuty = scanNumber(fields.up_duty_pct, 0);
    const downDuty = scanNumber(fields.down_duty_pct, 0);
    recoveryTargetMv = target;
    recoveryRunning = true;
    recoveryDataset = {
      recover_id: scanNumber(fields.recover_id, 0),
      axis: "up",
      started_ms: startMs,
      ended_ms: null,
      duration_ms: 0,
      target_mv: target,
      gain: kp,
      kp: kp,
      ki: ki,
      kd: kd,
      up_duty_pct: upDuty,
      down_duty_pct: downDuty,
      period_us: 100000,
      duty_pct: upDuty,
      tol_mv: scanNumber(fields.tol_mv, 0),
      max_steps: scanNumber(fields.max_steps, 0),
      filter_samples: scanNumber(fields.filter_samples, scanNumber(fields.noise_samples, 3)),
      noise_samples: scanNumber(fields.noise_samples, scanNumber(fields.filter_samples, 3)),
      interval_ms: scanNumber(fields.interval_ms, 20),
      stable_steps: scanNumber(fields.stable_steps, 3),
      overshoot_count: 0,
      reason: null,
      reason_name: null,
      step_count: 0,
      samples: [],
    };
    if (els.recoverTarget && document.activeElement !== els.recoverTarget) {
      els.recoverTarget.value = String(Math.round(target));
    }
    if (els.recoverUpDuty && document.activeElement !== els.recoverUpDuty) {
      els.recoverUpDuty.value = upDuty.toFixed(1);
    }
    if (els.recoverDownDuty && document.activeElement !== els.recoverDownDuty) {
      els.recoverDownDuty.value = downDuty.toFixed(1);
    }
    if (!initial) renderRecovery();
  } else if (event.type === "RECOVER_STEP") {
    const stepId = scanNumber(fields.recover_id, 0);
    const stepMs = scanNumber(fields.ms, 0);
    if (!recoveryDataset.recover_id || recoveryDataset.recover_id !== stepId) {
      recoveryRunning = true;
      recoveryDataset = {
        recover_id: stepId,
        axis: "up",
        started_ms: stepMs,
        ended_ms: null,
        duration_ms: 0,
        target_mv: scanNumber(recoveryDataset.target_mv, recoveryTargetMv),
        gain: scanNumber(recoveryDataset.gain, Number(els.recoverGain ? els.recoverGain.value : 0.5)),
        kp: scanNumber(recoveryDataset.kp, scanNumber(recoveryDataset.gain, 0.5)),
        ki: scanNumber(recoveryDataset.ki, Number(els.recoverKi ? els.recoverKi.value : 0.02)),
        kd: scanNumber(recoveryDataset.kd, Number(els.recoverKd ? els.recoverKd.value : 0)),
        up_duty_pct: scanNumber(recoveryDataset.up_duty_pct, Number(els.recoverUpDuty ? els.recoverUpDuty.value : 0)),
        down_duty_pct: scanNumber(recoveryDataset.down_duty_pct, Number(els.recoverDownDuty ? els.recoverDownDuty.value : 0)),
        period_us: scanNumber(recoveryDataset.period_us, 100000),
        duty_pct: scanNumber(recoveryDataset.duty_pct, 0),
        tol_mv: scanNumber(recoveryDataset.tol_mv, 5),
        max_steps: scanNumber(recoveryDataset.max_steps, 120),
        filter_samples: scanNumber(recoveryDataset.filter_samples, scanNumber(recoveryDataset.noise_samples, 3)),
        noise_samples: scanNumber(recoveryDataset.noise_samples, scanNumber(recoveryDataset.filter_samples, 3)),
        interval_ms: scanNumber(recoveryDataset.interval_ms, 20),
        stable_steps: scanNumber(recoveryDataset.stable_steps, 3),
        overshoot_count: scanNumber(recoveryDataset.overshoot_count, 0),
        reason: null,
        reason_name: null,
        step_count: 0,
        samples: [],
      };
    }
    recoveryDataset.samples.push({
      step: scanNumber(fields.step, recoveryDataset.samples.length + 1),
      dir: scanNumber(fields.dir, 0),
      time_ms: Math.max(0, stepMs - scanNumber(recoveryDataset.started_ms, stepMs)),
      period_us: scanNumber(fields.period_us, scanNumber(recoveryDataset.period_us, 100000)),
      pulse_us: scanNumber(fields.pulse_us, 0),
      capture_id: scanNumber(fields.capture_id, 0),
      diff_mv: scanNumber(fields.diff_mv, 0),
      filtered_mv: scanNumber(fields.filtered_mv, scanNumber(fields.diff_mv, 0)),
      error_mv: scanNumber(fields.error_mv, 0),
      p_term_pct: scanNumber(fields.p_term_pct, 0),
      i_term_pct: scanNumber(fields.i_term_pct, 0),
      d_term_pct: scanNumber(fields.d_term_pct, 0),
      output_duty_pct: scanNumber(fields.output_duty_pct, scanNumber(recoveryDataset.duty_pct, 0)),
      output_us: scanNumber(fields.output_us, scanNumber(fields.pulse_us, 0)),
      duty_pct: scanNumber(fields.output_duty_pct, scanNumber(recoveryDataset.duty_pct, 0)),
      stable_count: scanNumber(fields.stable_count, 0),
      state: scanNumber(fields.state, 0),
      state_name: fields.state_name || "",
      overshoot_count: scanNumber(fields.overshoot_count, 0),
    });
    recoveryDataset.overshoot_count = scanNumber(fields.overshoot_count, recoveryDataset.overshoot_count);
    recoveryDataset.step_count = recoveryDataset.samples.length;
    recoveryDataset.duration_ms = Math.max(0, stepMs - scanNumber(recoveryDataset.started_ms, stepMs));
    recoveryRunning = true;
    if (!initial) renderRecovery();
  } else if (event.type === "RECOVER_END") {
    recoveryDataset.ended_ms = scanNumber(fields.ms, 0);
    recoveryDataset.duration_ms = Math.max(0, recoveryDataset.ended_ms - scanNumber(recoveryDataset.started_ms, recoveryDataset.ended_ms));
    recoveryDataset.step_count = scanNumber(fields.step_count, recoveryDataset.samples.length);
    recoveryDataset.overshoot_count = scanNumber(fields.overshoot_count, recoveryDataset.overshoot_count);
    recoveryDataset.reason = fields.reason;
    recoveryDataset.reason_name = fields.reason_name;
    recoveryRunning = false;
    if (!initial) renderRecovery();
  } else if (event.type === "ACK" || event.type === "ERR") {
    els.lastResponse.textContent = event.type + " " + fields.cmd;
  }

  if (!initial && analysisEvent) refreshAnalysis();
}

function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.floor(width * dpr);
  const pixelHeight = Math.floor(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function drawLegend(ctx, entries, startX, startY) {
  let x = Number.isFinite(startX) ? startX : 10;
  const y = Number.isFinite(startY) ? startY : 10;
  for (const entry of entries) {
    ctx.fillStyle = entry.color;
    ctx.fillRect(x, y, 10, 10);
    ctx.fillStyle = "#8b949e";
    ctx.fillText(entry.label, x + 14, y + 9);
    x += 32 + ctx.measureText(entry.label).width;
  }
}

function formatMv(value) {
  return Math.round(Number(value) || 0) + " mV";
}

function formatSeconds(seconds) {
  return (Number(seconds) || 0).toFixed(1) + " s";
}

function formatTimeTick(seconds) {
  if (!Number.isFinite(seconds)) return "0";
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.round(seconds % 60);
    return minutes + ":" + String(remainder).padStart(2, "0");
  }
  return seconds < 10 ? seconds.toFixed(1) : String(Math.round(seconds));
}

function formatFrequencyTick(hz) {
  if (!Number.isFinite(hz)) return "0";
  if (hz >= 1000) return (hz / 1000).toFixed(1) + "k";
  if (hz >= 100) return String(Math.round(hz));
  if (hz >= 10) return hz.toFixed(0);
  return hz.toFixed(2);
}

function plotArea(width, height) {
  const left = 62;
  const right = 18;
  const top = 20;
  const bottom = 34;
  return {
    left,
    top,
    right: Math.max(left + 1, width - right),
    bottom: Math.max(top + 1, height - bottom),
    width: Math.max(1, width - left - right),
    height: Math.max(1, height - top - bottom),
  };
}

function niceStep(span, target) {
  const raw = Math.max(1e-9, span / Math.max(1, target));
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const normalized = raw / magnitude;
  let step = 10;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 5) step = 5;
  return step * magnitude;
}

function axisTicks(min, max, target) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  if (max <= min) {
    const padding = Math.max(1, Math.abs(min) * 0.1);
    min -= padding;
    max += padding;
  }
  const step = niceStep(max - min, target || 5);
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks = [];
  for (let value = start; value <= end + step * 0.5; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }
  return ticks;
}

function timeValues(points) {
  const first = points[0] || {};
  const baseMs = Number(first.ms) || 0;
  const baseEpoch = Number(first.epoch) || 0;
  return points.map((point) => {
    const ms = Number(point.ms);
    if (Number.isFinite(ms) && ms > 0) return Math.max(0, (ms - baseMs) / 1000);
    const epoch = Number(point.epoch) || 0;
    return Math.max(0, epoch - baseEpoch);
  });
}

function chartIndices(points, limit) {
  if (points.length <= limit) return points.map((_, index) => index);
  const step = Math.ceil(points.length / limit);
  const indices = new Set([0, points.length - 1]);
  for (let index = 0; index < points.length; index += step) indices.add(index);
  let minIndex = 0;
  let maxIndex = 0;
  let minValue = Infinity;
  let maxValue = -Infinity;
  for (let index = 0; index < points.length; index++) {
    const value = Number(points[index].diff_mv);
    if (!Number.isFinite(value)) continue;
    if (value < minValue) {
      minValue = value;
      minIndex = index;
    }
    if (value > maxValue) {
      maxValue = value;
      maxIndex = index;
    }
  }
  indices.add(minIndex);
  indices.add(maxIndex);
  return Array.from(indices).sort((left, right) => left - right);
}

function valuePoints(points, times, key, indices) {
  const output = [];
  for (const index of indices) {
    const value = Number(points[index][key]);
    if (Number.isFinite(value)) output.push({ time: times[index], value });
  }
  return output;
}

function runningMaxPoints(points, times, indices) {
  const selected = new Set(indices);
  const output = [];
  let maximum = -Infinity;
  for (let index = 0; index < points.length; index++) {
    const value = Number(points[index].diff_mv);
    if (Number.isFinite(value)) maximum = Math.max(maximum, value);
    if (selected.has(index) && Number.isFinite(maximum)) {
      output.push({ time: times[index], value: maximum });
    }
  }
  return output;
}

function drawFrame(ctx, width, height, times, minValue, maxValue, xLabel, yLabel, xFormatter) {
  const plot = plotArea(width, height);
  const yTicks = axisTicks(minValue, maxValue, 5);
  const yMin = yTicks[0];
  const yMax = yTicks[yTicks.length - 1];
  const maxTime = Math.max(1, times.length ? times[times.length - 1] : 1);
  const xTicks = axisTicks(0, maxTime, 5).filter((value) => value >= 0);
  const xMax = xTicks[xTicks.length - 1] || 1;
  const formatX = xFormatter || formatTimeTick;
  const xOf = (seconds) => plot.left + (Math.max(0, Math.min(seconds, xMax)) / xMax) * plot.width;
  const yOf = (value) => plot.bottom - ((Number(value) - yMin) / Math.max(1e-9, yMax - yMin)) * plot.height;

  ctx.save();
  ctx.font = "11px monospace";
  ctx.lineWidth = 1;
  for (const value of yTicks) {
    const y = yOf(value);
    ctx.strokeStyle = "#1f2937";
    ctx.beginPath();
    ctx.moveTo(plot.left, y);
    ctx.lineTo(plot.right, y);
    ctx.stroke();
    ctx.fillStyle = "#7d8ca3";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(String(Math.round(value)), plot.left - 8, y);
  }
  for (const seconds of xTicks) {
    const x = xOf(seconds);
    ctx.strokeStyle = "#1f2937";
    ctx.beginPath();
    ctx.moveTo(x, plot.top);
    ctx.lineTo(x, plot.bottom);
    ctx.stroke();
    ctx.fillStyle = "#7d8ca3";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(formatX(seconds), x, plot.bottom + 8);
  }
  ctx.strokeStyle = "#34415a";
  ctx.beginPath();
  ctx.moveTo(plot.left, plot.top);
  ctx.lineTo(plot.left, plot.bottom);
  ctx.lineTo(plot.right, plot.bottom);
  ctx.stroke();
  ctx.fillStyle = "#7d8ca3";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(yLabel, 8, 13);
  ctx.textAlign = "right";
  ctx.fillText(xLabel, plot.right, height - 4);
  ctx.restore();

  return { plot, xOf, yOf, xTicks, yTicks, xMax, yMin, yMax };
}

function drawValueSeries(ctx, points, xOf, yOf, color, lineWidth, dashed) {
  if (!points.length) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth || 2;
  ctx.setLineDash(dashed ? [6, 4] : []);
  ctx.beginPath();
  for (let index = 0; index < points.length; index++) {
    const x = xOf(points[index].time);
    const y = yOf(points[index].value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

function fillSeries(ctx, points, frame, color) {
  if (!points.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(frame.xOf(points[0].time), frame.yOf(points[0].value));
  for (let index = 1; index < points.length; index++) {
    ctx.lineTo(frame.xOf(points[index].time), frame.yOf(points[index].value));
  }
  ctx.lineTo(frame.xOf(points[points.length - 1].time), frame.plot.bottom);
  ctx.lineTo(frame.xOf(points[0].time), frame.plot.bottom);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawLabel(ctx, text, x, y, color, width, height, align) {
  ctx.save();
  ctx.font = "11px monospace";
  const textWidth = ctx.measureText(text).width + 10;
  let left = align === "right" ? x - textWidth : x;
  left = Math.max(4, Math.min(left, width - textWidth - 4));
  const top = Math.max(4, Math.min(y - 16, height - 22));
  ctx.fillStyle = "rgba(13,17,23,0.94)";
  ctx.fillRect(left, top, textWidth, 18);
  ctx.strokeStyle = color;
  ctx.strokeRect(left + 0.5, top + 0.5, textWidth - 1, 17);
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 5, top + 9);
  ctx.restore();
}

function drawCursor(ctx, frame, width, height, time, value, color, text, align) {
  const x = frame.xOf(time);
  const y = frame.yOf(value);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x, frame.plot.top);
  ctx.lineTo(x, frame.plot.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(frame.plot.left, y);
  ctx.lineTo(frame.plot.right, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawLabel(ctx, text, align === "right" ? frame.plot.right - 4 : frame.plot.left + 4, y - 4, color, width, height, align);
}

function drawReadings() {
  const { ctx, width, height } = prepareCanvas(els.readingsChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  if (!readingHistory.length) {
    ctx.fillText("Waiting for READING events", 12, 30);
    return;
  }

  const points = readingHistory;
  const times = timeValues(points);
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    for (const key of ["on_mv", "off_mv", "diff_mv"]) {
      const value = Number(point[key]);
      if (!Number.isFinite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  const padding = Math.max(1, (max - min) * 0.08);
  const frame = drawFrame(ctx, width, height, times, min - padding, max + padding, "time (s)", "mV");
  const indices = chartIndices(points, 2000);
  const series = [
    { key: "on_mv", label: "ON", color: "#56d364" },
    { key: "off_mv", label: "OFF", color: "#58a6ff" },
    { key: "diff_mv", label: "DIFF", color: "#f2cc60" },
  ];
  for (const item of series) {
    drawValueSeries(ctx, valuePoints(points, times, item.key, indices), frame.xOf, frame.yOf, item.color, 2, false);
  }
  drawLegend(ctx, series, frame.plot.left + 8, 10);
}

function drawAnalysis(showStats) {
  const { ctx, width, height } = prepareCanvas(els.analysisChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  if (!analysisHistory.length) {
    ctx.fillText("Waiting for READING events", 12, 30);
    if (showStats !== false) renderAnalysisStats();
    return;
  }

  const points = analysisHistory;
  const times = timeValues(points);
  let min = Infinity;
  let max = -Infinity;
  let minIndex = 0;
  let maxIndex = 0;
  for (let index = 0; index < points.length; index++) {
    const value = Number(points[index].diff_mv);
    if (!Number.isFinite(value)) continue;
    if (value < min) {
      min = value;
      minIndex = index;
    }
    if (value > max) {
      max = value;
      maxIndex = index;
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  const padding = Math.max(1, (max - min) * 0.08);
  const frame = drawFrame(ctx, width, height, times, min - padding, max + padding, "time (s)", "mV");
  const indices = chartIndices(points, 2000);
  const diffPoints = valuePoints(points, times, "diff_mv", indices);
  fillSeries(ctx, diffPoints, frame, "rgba(242,204,96,0.08)");
  drawValueSeries(ctx, diffPoints, frame.xOf, frame.yOf, "#f2cc60", 2, false);
  drawValueSeries(ctx, runningMaxPoints(points, times, indices), frame.xOf, frame.yOf, "#56d364", 2, true);
  drawLegend(ctx, [
    { label: "DIFF", color: "#f2cc60" },
    { label: "RUNNING MAX", color: "#56d364" },
  ], frame.plot.left + 8, 10);

  drawCursor(ctx, frame, width, height, times[minIndex], Number(points[minIndex].diff_mv), "#f85149",
    "MIN " + formatMv(points[minIndex].diff_mv) + " @ " + formatSeconds(times[minIndex]), "left");
  drawCursor(ctx, frame, width, height, times[maxIndex], Number(points[maxIndex].diff_mv), "#56d364",
    "MAX " + formatMv(points[maxIndex].diff_mv) + " @ " + formatSeconds(times[maxIndex]), "right");

  const lastIndex = points.length - 1;
  const nowTime = times[lastIndex];
  const nowValue = Number(points[lastIndex].diff_mv) || 0;
  ctx.save();
  ctx.strokeStyle = "#f2cc60";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(frame.xOf(nowTime), frame.plot.top);
  ctx.lineTo(frame.xOf(nowTime), frame.plot.bottom);
  ctx.stroke();
  ctx.restore();
  drawLabel(ctx, "NOW " + formatMv(nowValue) + " @ " + formatSeconds(nowTime),
    frame.xOf(nowTime) + 6, frame.plot.top + 8, "#f2cc60", width, height, "left");

  if (analysisHoverIndex !== null && points[analysisHoverIndex]) {
    const index = Math.max(0, Math.min(analysisHoverIndex, points.length - 1));
    const hover = points[index];
    const x = frame.xOf(times[index]);
    const y = frame.yOf(Number(hover.diff_mv) || 0);
    ctx.save();
    ctx.strokeStyle = "#58a6ff";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, frame.plot.top);
    ctx.lineTo(x, frame.plot.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#58a6ff";
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawLabel(ctx, formatSeconds(times[index]) + "  ON " + formatMv(hover.on_mv) + "  OFF " + formatMv(hover.off_mv) + "  DIFF " + formatMv(hover.diff_mv),
      x + 8, frame.plot.top + 24, "#58a6ff", width, height, "left");
  }

  if (showStats !== false) renderAnalysisStats();
}

function drawVoltage() {
  const { ctx, width, height } = prepareCanvas(els.voltageChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  if (!analysisHistory.length) {
    ctx.fillText("Waiting for READING events", 12, 30);
    return;
  }

  const points = analysisHistory;
  const times = timeValues(points);
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    for (const key of ["on_mv", "off_mv"]) {
      const value = Number(point[key]);
      if (!Number.isFinite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  const padding = Math.max(1, (max - min) * 0.08);
  const frame = drawFrame(ctx, width, height, times, min - padding, max + padding, "time (s)", "mV");
  const indices = chartIndices(points, 2000);
  const series = [
    { key: "on_mv", label: "ON", color: "#56d364" },
    { key: "off_mv", label: "OFF", color: "#58a6ff" },
  ];
  for (const item of series) {
    drawValueSeries(ctx, valuePoints(points, times, item.key, indices), frame.xOf, frame.yOf, item.color, 2, false);
  }
  drawLegend(ctx, series, frame.plot.left + 8, 10);
}

function samplingConfig() {
  const R = Number(els.rcR.value) || 1000000;
  const C = Number(els.rcC.value) || 1e-8;
  const X = Number(els.rcX.value) || 1;
  const Fdem = Number(els.fdemHz.value) || 10;
  const N = Math.max(1, Number(els.rcNsamp.value) || 16);
  const fset = R > 0 && C > 0 && X > 0 ? 1 / (R * C * X) : 0;
  const settleUs = fset > 0 ? 1000000 / fset : 0;
  const halfUs = Fdem > 0 ? 1000000 / (2 * Fdem) : 0;
  const sampleUs = fset > 2 * Fdem ? (fset - 2 * Fdem) / (N * Fdem * fset) * 1000000 : 0;
  const valid = fset > 2 * Fdem && settleUs < halfUs;
  return { R, C, X, Fdem, N, fset, settleUs, halfUs, sampleUs, valid };
}

function updateSamplingInfo() {
  if (!els.samplingInfo) return;
  const cfg = samplingConfig();
  const text = "F_set " + cfg.fset.toFixed(2) + " Hz | settle " + widthText(cfg.settleUs) +
    " | sample " + (cfg.sampleUs > 0 ? widthText(cfg.sampleUs) : "none") +
    " | window " + widthText(cfg.halfUs);
  els.samplingInfo.textContent = cfg.valid ? text : "INSUFFICIENT TIME: " + text;
  els.samplingInfo.className = cfg.valid ? "muted" : "warning";
}

function applySamplingFields(fields) {
  if (!fields) return;
  if (document.activeElement !== els.rcR) els.rcR.value = String(fields.r_ohms);
  if (document.activeElement !== els.rcC) els.rcC.value = String(fields.c_farads);
  if (document.activeElement !== els.rcX) els.rcX.value = String(fields.settle_x);
  if (document.activeElement !== els.fdemHz) els.fdemHz.value = String(fields.fdem_hz);
  if (document.activeElement !== els.rcNsamp) els.rcNsamp.value = String(fields.nsamp);
  updateSamplingInfo();
}

async function applySamplingSettings() {
  const cfg = samplingConfig();
  if (!cfg.valid) {
    els.lastResponse.textContent = "ERR SAMPLE";
    return;
  }
  await sendCommand("SCFG " + cfg.R + " " + cfg.C + " " + cfg.X + " " + cfg.Fdem + " " + cfg.N);
}

function applyAutoConfigFields(fields) {
  if (!fields) return;
  if (document.activeElement !== els.manualCount) els.manualCount.value = String(fields.manual_count);
  if (document.activeElement !== els.seekRuns) els.seekRuns.value = String(fields.seek_runs);
  if (document.activeElement !== els.seekWidthUs) els.seekWidthUs.value = String(fields.seek_us);
}

async function applyAutoConfigSettings() {
  const manual = Math.max(1, Math.min(10, Number(els.manualCount.value) || 5));
  const runs = Math.max(1, Math.min(5, Number(els.seekRuns.value) || 3));
  const width = Math.max(100, Math.min(50000, Number(els.seekWidthUs.value) || 50000));
  els.manualCount.value = String(manual);
  els.seekRuns.value = String(runs);
  els.seekWidthUs.value = String(width);
  await sendCommand("ACFG " + manual + " " + runs + " " + width);
}

function drawControl() {
  if (!els.controlChart) return;
  const { ctx, width, height } = prepareCanvas(els.controlChart);
  const pulses = controlHistory.filter((point) => point.type === "PULSE");
  if (!pulses.length) {
    drawFrame(ctx, width, height, [], -50000, 50000, "time (s)", "pulse us");
    if (els.controlInfo) els.controlInfo.textContent = "no pulses yet";
    return;
  }

  const times = controlHistory.map((point) => (Number(point.ms) || 0) / 1000);
  const base = Math.min(...times);
  const relative = times.map((value) => value - base);
  const maxUs = Math.max(50000, ...pulses.map((point) => Math.abs(Number(point.us) || 0)));
  const frame = drawFrame(ctx, width, height, relative, -maxUs * 1.1, maxUs * 1.1, "time (s)", "pulse us");
  const zero = frame.yOf(0);

  ctx.save();
  ctx.strokeStyle = "#34415a";
  ctx.beginPath();
  ctx.moveTo(frame.plot.left, zero);
  ctx.lineTo(frame.plot.right, zero);
  ctx.stroke();

  for (const point of controlHistory) {
    const x = frame.xOf((Number(point.ms) || 0) / 1000 - base);
    if (point.type === "PULSE") {
      const signed = (Number(point.dir) || 0) * (Number(point.us) || 0);
      const y = frame.yOf(signed);
      ctx.fillStyle = signed >= 0 ? "#56d364" : "#f85149";
      ctx.fillRect(x - 2, Math.min(y, zero), 4, Math.max(1, Math.abs(y - zero)));
    } else if (point.type === "SEEKDIR") {
      ctx.strokeStyle = "#58a6ff";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, frame.plot.top);
      ctx.lineTo(x, frame.plot.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      drawLabel(ctx, "SEEK", x + 2, frame.plot.top + 8, "#58a6ff", width, height, "left");
    }
  }

  const readings = analysisHistory.filter((point) => Number.isFinite(Number(point.diff_mv)));
  if (readings.length > 1) {
    const values = readings.map((point) => Number(point.diff_mv));
    const low = Math.min(...values);
    const high = Math.max(...values);
    const span = Math.max(1, high - low);
    ctx.strokeStyle = "#f2cc60";
    ctx.lineWidth = 2;
    ctx.beginPath();
    readings.forEach((point, index) => {
      const x = frame.xOf((Number(point.ms) || 0) / 1000 - base);
      const y = frame.plot.bottom - ((Number(point.diff_mv) - low) / span) * frame.plot.height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.restore();

  const last = pulses[pulses.length - 1];
  if (els.controlInfo) {
    els.controlInfo.textContent = "last " + (Number(last.dir) > 0 ? "+" : "-") + widthText(last.us) +
      " | " + (last.stage_name || "STAGE " + last.stage) + " | yellow: differential mV (right axis)";
  }
}

function drawFft(data) {
  fftPayload = data;
  const { ctx, width, height } = prepareCanvas(els.fftChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  const frequencies = data && Array.isArray(data.frequencies) ? data.frequencies : [];
  const magnitudes = data && Array.isArray(data.magnitudes) ? data.magnitudes : [];
  if (!frequencies.length || frequencies.length !== magnitudes.length) {
    const message = data && data.message ? data.message : "Waiting for FFT data";
    ctx.fillText(message, 12, 30);
    if (els.fftInfo) els.fftInfo.textContent = message;
    return;
  }

  const points = frequencies.map((frequency, index) => ({
    time: Number(frequency) || 0,
    value: Number(magnitudes[index]) || 0,
  }));
  let maximum = 0;
  for (const point of points) maximum = Math.max(maximum, point.value);
  if (maximum <= 0) maximum = 1;

  const frame = drawFrame(ctx, width, height, frequencies, 0, maximum * 1.1, "Hz", "mV", formatFrequencyTick);
  fillSeries(ctx, points, frame, "rgba(210,168,255,0.08)");
  drawValueSeries(ctx, points, frame.xOf, frame.yOf, "#d2a8ff", 2, false);
  drawLegend(ctx, [{ label: "FFT", color: "#d2a8ff" }], frame.plot.left + 8, 10);

  let peakIndex = 0;
  for (let index = 1; index < points.length; index++) {
    if (points[index].value > points[peakIndex].value) peakIndex = index;
  }
  drawCursor(ctx, frame, width, height, points[peakIndex].time, points[peakIndex].value, "#f2cc60",
    "PEAK " + formatFrequencyTick(points[peakIndex].time) + " Hz / " + formatMv(points[peakIndex].value), "right");

  if (els.fftInfo) {
    const parts = [];
    if (data.samples) parts.push(data.samples + " samples");
    if (data.dt_ms) parts.push(data.dt_ms + " ms spacing");
    if (data.nyquist_hz) parts.push("Nyquist " + formatFrequencyTick(data.nyquist_hz) + " Hz");
    if (data.dominant_hz) parts.push("peak " + formatFrequencyTick(data.dominant_hz) + " Hz");
    els.fftInfo.textContent = parts.join(" | ") || "no data";
  }
}

async function loadFft() {
  try {
    drawFft(await api("/api/fft"));
  } catch (error) {
    console.error(error);
    drawFft({ frequencies: [], magnitudes: [], message: error.message });
  }
}

function scheduleFftRefresh() {
  if (fftTimer) return;
  fftTimer = setTimeout(() => {
    fftTimer = null;
    loadFft();
  }, 1500);
}

function renderAnalysisStats() {
  if (!els.analysisStats) return;
  const rows = [];
  const points = analysisHistory;

  if (!points.length) {
    rows.push(["Samples", "0"]);
  } else {
    const times = timeValues(points);
    let min = Infinity;
    let max = -Infinity;
    let minIndex = 0;
    let maxIndex = 0;
    let total = 0;
    let count = 0;
    for (let index = 0; index < points.length; index++) {
      const value = Number(points[index].diff_mv);
      if (!Number.isFinite(value)) continue;
      total += value;
      count += 1;
      if (value < min) {
        min = value;
        minIndex = index;
      }
      if (value > max) {
        max = value;
        maxIndex = index;
      }
    }
    const current = Number(points[points.length - 1].diff_mv) || 0;
    const start = Number(points[0].diff_mv) || 0;
    const recentBase = Number(points[Math.max(0, points.length - 21)].diff_mv) || 0;
    const elapsed = times[times.length - 1] || 0;
    const average = count ? total / count : 0;
    rows.push(["Current", formatMv(current)]);
    rows.push(["Start", formatMv(start)]);
    rows.push(["Minimum", formatMv(min) + " @ " + formatSeconds(times[minIndex])]);
    rows.push(["Maximum", formatMv(max) + " @ " + formatSeconds(times[maxIndex])]);
    rows.push(["Swing", formatMv(max - min)]);
    rows.push(["Net change", formatMv(current - start)]);
    rows.push(["Recent change", formatMv(current - recentBase)]);
    rows.push(["Average", formatMv(average)]);
    rows.push(["Elapsed", formatSeconds(elapsed)]);
    rows.push(["Samples", String(points.length)]);
  }

  if (latestBest) {
    rows.push(["Best", formatMv(latestBest.best_mv) + " @ " + formatPos(latestBest.best_pos_us)]);
  }
  if (latestMax) {
    rows.push(["Firmware max", formatMv(latestMax.max_mv)]);
  }

  els.analysisStats.innerHTML = "";
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.appendChild(name);
    row.appendChild(data);
    els.analysisStats.appendChild(row);
  }
}

function addAnalysisEvent(event) {
  const fields = event.fields || {};
  if (event.type === "READING") {
    analysisHistory.push({
      ms: Number(fields.ms) || 0,
      epoch: Number(event.epoch) || 0,
      on_mv: Number(fields.on_mv) || 0,
      off_mv: Number(fields.off_mv) || 0,
      diff_mv: Number(fields.diff_mv) || 0,
    });
    if (analysisHistory.length > 20000) analysisHistory.shift();
  } else if (event.type === "BEST") {
    latestBest = fields;
  } else if (event.type === "MAX") {
    latestMax = fields;
  } else if ((event.type === "PULSE" && scanNumber(fields.stage, 0) < 4) ||
             event.type === "SEEKDIR" || event.type === "DONE") {
    controlHistory.push({
      type: event.type,
      ms: Number(fields.ms) || 0,
      dir: Number(fields.dir) || 0,
      us: Number(fields.us) || 0,
      stage: Number(fields.stage) || 0,
      stage_name: fields.stage_name || "",
      d_mv: Number(fields.d_mv) || 0,
    });
    if (controlHistory.length > 20000) controlHistory.shift();
  }
}

function refreshAnalysis() {
  if (els.analysisView && els.analysisView.classList.contains("active")) {
    drawAnalysis();
    drawVoltage();
    drawControl();
    scheduleFftRefresh();
  } else {
    renderAnalysisStats();
  }
}

async function loadAnalysis() {
  const data = await api("/api/analysis");
  analysisHistory = [];
  latestBest = null;
  latestMax = null;
  analysisHoverIndex = null;
  for (const event of data.events || []) addAnalysisEvent(event);
  drawAnalysis();
  drawVoltage();
  drawControl();
  renderAnalysisStats();
}

async function loadInitial() {
  const [stateData, historyData] = await Promise.all([
    api("/api/state"),
    api("/api/history?since=0&limit=1000"),
  ]);
  applyState(stateData);
  for (const event of historyData.events) handleEvent(event, true);
  drawReadings();
  drawAnalysis();
  drawVoltage();
  drawControl();
  renderScan();
}

els.refreshPorts.addEventListener("click", refreshPorts);
els.connect.addEventListener("click", connect);
els.disconnect.addEventListener("click", disconnect);
els.resetData.addEventListener("click", resetData);
els.refreshFft.addEventListener("click", loadFft);
els.sendCommand.addEventListener("click", () => sendCommand());
els.commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") sendCommand();
});
for (const tab of els.tabs) {
  tab.addEventListener("click", () => {
    for (const item of els.tabs) item.classList.toggle("active", item === tab);
    for (const view of document.querySelectorAll(".view")) {
      view.classList.toggle("active", view.id === tab.dataset.view);
    }
    analysisHoverIndex = null;
    drawReadings();
    drawAnalysis();
    drawVoltage();
    drawControl();
    drawFft(fftPayload);
    renderScan();
    renderRecovery();
    if (tab.dataset.view === "analysisView") loadFft();
    if (tab.dataset.view === "scanView") loadLatestScan();
    if (tab.dataset.view === "recoveryView") {
      loadLatestRecovery();
      refreshRecoveryTarget();
    }
  });
}
els.analysisChart.addEventListener("mousemove", (event) => {
  if (!analysisHistory.length) return;
  const rect = els.analysisChart.getBoundingClientRect();
  const plot = plotArea(rect.width, rect.height);
  const times = timeValues(analysisHistory);
  const maxTime = Math.max(1, times[times.length - 1] || 1);
  const xTicks = axisTicks(0, maxTime, 5).filter((value) => value >= 0);
  const xMax = xTicks[xTicks.length - 1] || 1;
  const time = Math.max(0, Math.min(xMax, ((event.clientX - rect.left - plot.left) / plot.width) * xMax));
  let nearest = 0;
  let distance = Infinity;
  for (let index = 0; index < times.length; index++) {
    const current = Math.abs(times[index] - time);
    if (current < distance) {
      distance = current;
      nearest = index;
    }
  }
  analysisHoverIndex = nearest;
  drawAnalysis(false);
});
els.analysisChart.addEventListener("mouseleave", () => {
  analysisHoverIndex = null;
  drawAnalysis(false);
});
document.getElementById("sampleOnce").addEventListener("click", manualAction(sampleOnce));
document.getElementById("recordNote").addEventListener("click", manualAction(recordNote));
els.scanStart.addEventListener("click", manualAction(startScan));
els.scanStop.addEventListener("click", manualAction(stopScan));
els.markTop.addEventListener("click", manualAction(markScanTop));
function openChartDialog(dialog, plot) {
  if (!dialog) return;
  if (!dialog.open) dialog.showModal();
  if (window.Plotly && plot) requestAnimationFrame(() => window.Plotly.Plots.resize(plot));
}

els.openDiffChart.addEventListener("click", () => openChartDialog(els.scanDiffDialog, els.scanDiffChart));
els.closeDiffChart.addEventListener("click", () => {
  if (els.scanDiffDialog && els.scanDiffDialog.open) els.scanDiffDialog.close();
});
els.openHeatmapChart.addEventListener("click", () => openChartDialog(els.scanHeatmapDialog, els.scanHeatmapChart));
els.closeHeatmapChart.addEventListener("click", () => {
  if (els.scanHeatmapDialog && els.scanHeatmapDialog.open) els.scanHeatmapDialog.close();
});
els.ledOn.addEventListener("click", manualAction(() => setLed(true)));
els.ledOff.addEventListener("click", manualAction(() => setLed(false)));
els.recoverStart.addEventListener("click", manualAction(startRecovery));
els.recoverStop.addEventListener("click", manualAction(stopRecovery));
document.getElementById("saveLabels").addEventListener("click", manualAction(saveLabels));
document.getElementById("applyPulseSettings").addEventListener("click", manualAction(applyPulseSettings));
document.getElementById("pulseAOn").addEventListener("click", manualAction(() => sendCommand("MOTOR A")));
document.getElementById("pulseBOn").addEventListener("click", manualAction(() => sendCommand("MOTOR B")));
document.getElementById("pulseOff").addEventListener("click", manualAction(() => sendCommand("MOTOR OFF")));
els.pulseFreq.addEventListener("input", () => updatePulseWidth(derivedWidthUs(els.pulseFreq.value, els.pulseDuty.value)));
els.pulseDuty.addEventListener("input", () => updatePulseWidth(derivedWidthUs(els.pulseFreq.value, els.pulseDuty.value)));
for (const input of [els.rcR, els.rcC, els.rcX, els.fdemHz, els.rcNsamp]) {
  input.addEventListener("input", updateSamplingInfo);
}
els.applySampling.addEventListener("click", manualAction(applySamplingSettings));
els.applyAutoConfig.addEventListener("click", manualAction(applyAutoConfigSettings));
els.labelA.addEventListener("input", () => setLabels({ pulse_a: els.labelA.value.trim() || "A" }));
els.labelB.addEventListener("input", () => setLabels({ pulse_b: els.labelB.value.trim() || "B" }));
els.ports.addEventListener("change", () => {
  els.connect.disabled = !els.ports.value || Boolean(els.connection.classList.contains("connected"));
});
window.addEventListener("resize", () => {
  drawReadings();
  drawAnalysis();
  drawVoltage();
  drawControl();
  drawFft(fftPayload);
});

function startStream() {
  stream = new EventSource("/api/stream");
  stream.onmessage = (event) => {
    try {
      handleEvent(JSON.parse(event.data), false);
    } catch (error) {
      console.error(error);
    }
  };
}

function startRemotePolling() {
  if (remotePollTimer) return;
  const poll = async () => {
    try {
      const data = await api("/api/history?since=" + lastSeq + "&limit=500");
      for (const event of data.events) handleEvent(event, false);
    } catch (error) {
      console.error(error);
    }
    remotePollTimer = setTimeout(poll, 1000);
  };
  remotePollTimer = setTimeout(poll, 1000);
}

setInterval(async () => {
  try {
    applyState(await api("/api/state"));
  } catch (error) {
    console.error(error);
  }
}, 2000);

async function start() {
  updateManualDisabled(false);
  updatePulseWidth();
  updateSamplingInfo();
  drawReadings();
  drawAnalysis();
  drawVoltage();
  drawControl();
  drawFft(fftPayload);
  renderScan();
  renderRecovery();
  refreshRecoveryTarget().catch(console.error);
  await refreshPorts().catch(console.error);
  await loadInitial().catch(console.error);
  await loadAnalysis().catch(console.error);
  await loadFft();
  if (remoteMode) startRemotePolling();
  else startStream();
}

start();
