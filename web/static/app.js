const els = {
  ports: document.getElementById("ports"),
  refreshPorts: document.getElementById("refreshPorts"),
  connect: document.getElementById("connect"),
  disconnect: document.getElementById("disconnect"),
  connection: document.getElementById("connection"),
  portInfo: document.getElementById("portInfo"),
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
  rawChart: document.getElementById("rawChart"),
  tabs: document.querySelectorAll(".tab"),
  liveView: document.getElementById("liveView"),
  manualView: document.getElementById("manualView"),
  modState: document.getElementById("modState"),
  pulseState: document.getElementById("pulseState"),
  captureState: document.getElementById("captureState"),
  sampleLabel: document.getElementById("sampleLabel"),
  labelA: document.getElementById("labelA"),
  labelB: document.getElementById("labelB"),
  labelPreview: document.getElementById("labelPreview"),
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
let latestRaw = null;

function formatV(mv) {
  const value = Number(mv || 0) / 1000;
  return value.toFixed(3) + " V";
}

function formatPos(us) {
  return String(Number(us || 0)) + " us";
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "request failed");
  }
  return data;
}

function setBadge(element, on, onText, offText) {
  element.textContent = on ? onText : offText;
  element.className = "badge " + (on ? "connected" : "disconnected");
}

function widthText(us) {
  const value = Math.max(1, Math.round(Number(us) || 1));
  return value < 1000 ? value + " us" : (value / 1000).toFixed(1) + " ms";
}

function derivedWidthUs(freq, duty) {
  const hz = Math.max(1, Math.min(5000, Number(freq) || 10));
  const pct = Math.max(10, Math.min(90, Number(duty) || 50));
  return Math.max(1, Math.round(1000000 / hz * pct / 100));
}

function pulseWidthText(freq, duty, widthUs) {
  const reported = Math.round(Number(widthUs) || 0);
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
  if (document.activeElement !== els.pulseFreq) els.pulseFreq.value = String(Number(manual.freq_hz || 10));
  if (document.activeElement !== els.pulseDuty) els.pulseDuty.value = String(Number(manual.duty_pct || 50));
  updatePulseWidth(widthUs);

  const rows = [
    ["D9", d9High ? "HIGH" : "LOW"],
    ["DIRECTION", direction],
    ["FREQ", String(Number(manual.freq_hz || 0)) + " Hz"],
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
}

function updateManualDisabled(connected) {
  const ids = ["sampleOnce", "pulseAOn", "pulseBOn", "pulseOff", "applyPulseSettings"];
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
  els.msampleInfo.textContent = "capture " + (sample.capture_id || 0) + " - 10 readings";

  const highReadings = sample.raw_high || sample.raw.slice(0, 5);
  const lowReadings = sample.raw_low || sample.raw.slice(5, 10);
  const highMillivolts = sample.mv_high || sample.mv.slice(0, 5);
  const lowMillivolts = sample.mv_low || sample.mv.slice(5, 10);
  const highRawAverage = averageValues(highReadings);
  const lowRawAverage = averageValues(lowReadings);
  const highMvAverage = averageValues(highMillivolts);
  const lowMvAverage = averageValues(lowMillivolts);

  const averages = [
    ["D9 HIGH average raw", formatSampleAverage(highRawAverage)],
    ["D9 HIGH average mV", formatSampleAverage(highMvAverage)],
    ["D9 LOW average raw", formatSampleAverage(lowRawAverage)],
    ["D9 LOW average mV", formatSampleAverage(lowMvAverage)],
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
  for (let i = 0; i < 10; i++) {
    const row = document.createElement("tr");
    const values = [i < 5 ? "D9 HIGH" : "D9 LOW", String(i < 5 ? i + 1 : i - 4), String(sample.raw[i] || 0), String(sample.mv[i] || 0)];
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

async function applyPulseSettings() {
  const freq = Math.max(1, Math.min(5000, Number(els.pulseFreq.value) || 10));
  const duty = Math.max(10, Math.min(90, Number(els.pulseDuty.value) || 50));
  els.pulseFreq.value = String(freq);
  els.pulseDuty.value = String(duty);
  updatePulseWidth(derivedWidthUs(freq, duty));
  await sendCommand("FREQ " + freq);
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
  const connected = Boolean(state.connected);
  els.connection.textContent = connected ? "CONNECTED " + (state.port || "") : "DISCONNECTED";
  els.connection.className = "badge " + (connected ? "connected" : "disconnected");
  els.connect.disabled = connected || !els.ports.value;
  els.disconnect.disabled = !connected;
  els.portInfo.textContent = connected ? "Baud " + state.baud : "";
  updateManualDisabled(connected);
}

function applyState(state) {
  if (!state) return;
  updateConnection(state);
  els.mode.textContent = state.mode || "SAMPLE";
  els.status.textContent = state.status || "IDLE";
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
  if (!initial && event.seq <= lastSeq) return;
  lastSeq = Math.max(lastSeq, Number(event.seq || 0));
  appendEventRow(event);

  const fields = event.fields || {};
  if (event.type === "MODE") {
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
      ts: event.ts,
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
  } else if (event.type === "RAW") {
    latestRaw = fields;
    drawRaw();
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
  } else if (event.type === "ACK" || event.type === "ERR") {
    els.lastResponse.textContent = event.type + " " + fields.cmd;
  }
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

function drawLegend(ctx, entries) {
  let x = 10;
  for (const entry of entries) {
    ctx.fillStyle = entry.color;
    ctx.fillRect(x, 10, 10, 10);
    ctx.fillStyle = "#8b949e";
    ctx.fillText(entry.label, x + 14, 19);
    x += 90;
  }
}

function drawReadings() {
  const { ctx, width, height } = prepareCanvas(els.readingsChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  if (!readingHistory.length) {
    ctx.fillText("Waiting for READING events", 12, 30);
    return;
  }

  const series = [
    { key: "on_mv", label: "ON", color: "#56d364" },
    { key: "off_mv", label: "OFF", color: "#58a6ff" },
    { key: "diff_mv", label: "DIFF", color: "#f2cc60" },
  ];

  let min = 0;
  let max = 1;
  for (const point of readingHistory) {
    for (const item of series) {
      const value = Number(point[item.key] || 0);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (max === min) max = min + 1;

  const top = 34;
  const bottom = height - 18;
  const y = (value) => bottom - ((value - min) / (max - min)) * (bottom - top);
  const x = (index) => 10 + (index / Math.max(1, readingHistory.length - 1)) * (width - 20);

  ctx.strokeStyle = "#263042";
  ctx.beginPath();
  ctx.moveTo(10, bottom);
  ctx.lineTo(width - 10, bottom);
  ctx.stroke();

  for (const item of series) {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    readingHistory.forEach((point, index) => {
      const px = x(index);
      const py = y(Number(point[item.key] || 0));
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  ctx.lineWidth = 1;
  drawLegend(ctx, series);
  ctx.fillStyle = "#7d8ca3";
  ctx.fillText(formatV(min), 10, height - 4);
  ctx.fillText(formatV(max), width - 80, height - 4);
}

function drawRaw() {
  const { ctx, width, height } = prepareCanvas(els.rawChart);
  ctx.fillStyle = "#8b949e";
  ctx.font = "12px monospace";

  if (!latestRaw || !latestRaw.values.length) {
    ctx.fillText("Waiting for RAW event", 12, 30);
    return;
  }

  const values = latestRaw.values;
  const phases = latestRaw.phases || [];
  const baseline = height - 20;
  const top = 28;
  const slot = (width - 20) / values.length;
  const barWidth = Math.max(1, slot - 2);

  for (let index = 0; index < values.length; index++) {
    const value = Number(values[index] || 0);
    const barHeight = (Math.min(value, 1023) / 1023) * (baseline - top);
    ctx.fillStyle = phases[index] ? "#56d364" : "#58a6ff";
    ctx.fillRect(10 + index * slot, baseline - barHeight, barWidth, barHeight);
  }

  ctx.strokeStyle = "#263042";
  ctx.beginPath();
  ctx.moveTo(10, baseline);
  ctx.lineTo(width - 10, baseline);
  ctx.stroke();

  drawLegend(ctx, [
    { label: "NPN ON", color: "#56d364" },
    { label: "NPN OFF", color: "#58a6ff" },
  ]);
  ctx.fillStyle = "#7d8ca3";
  ctx.fillText("Capture " + latestRaw.capture_id + "  samples " + latestRaw.count, 10, height - 5);
}

async function loadInitial() {
  const [stateData, historyData] = await Promise.all([
    api("/api/state"),
    api("/api/history?since=0&limit=1000"),
  ]);
  applyState(stateData);
  for (const event of historyData.events) handleEvent(event, true);
  drawReadings();
  drawRaw();
}

els.refreshPorts.addEventListener("click", refreshPorts);
els.connect.addEventListener("click", connect);
els.disconnect.addEventListener("click", disconnect);
els.sendCommand.addEventListener("click", () => sendCommand());
els.commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") sendCommand();
});
for (const button of document.querySelectorAll("button[data-cmd]")) {
  button.addEventListener("click", () => sendCommand(button.dataset.cmd));
}
for (const tab of els.tabs) {
  tab.addEventListener("click", () => {
    for (const item of els.tabs) item.classList.toggle("active", item === tab);
    const live = tab.dataset.view === "liveView";
    els.liveView.classList.toggle("active", live);
    els.manualView.classList.toggle("active", !live);
    drawReadings();
    drawRaw();
  });
}
document.getElementById("sampleOnce").addEventListener("click", manualAction(sampleOnce));
document.getElementById("recordNote").addEventListener("click", manualAction(recordNote));
document.getElementById("saveLabels").addEventListener("click", manualAction(saveLabels));
document.getElementById("applyPulseSettings").addEventListener("click", manualAction(applyPulseSettings));
document.getElementById("pulseAOn").addEventListener("click", manualAction(() => sendCommand("MOTOR A")));
document.getElementById("pulseBOn").addEventListener("click", manualAction(() => sendCommand("MOTOR B")));
document.getElementById("pulseOff").addEventListener("click", manualAction(() => sendCommand("MOTOR OFF")));
els.pulseFreq.addEventListener("input", () => updatePulseWidth(derivedWidthUs(els.pulseFreq.value, els.pulseDuty.value)));
els.pulseDuty.addEventListener("input", () => updatePulseWidth(derivedWidthUs(els.pulseFreq.value, els.pulseDuty.value)));
els.labelA.addEventListener("input", () => setLabels({ pulse_a: els.labelA.value.trim() || "A" }));
els.labelB.addEventListener("input", () => setLabels({ pulse_b: els.labelB.value.trim() || "B" }));
els.ports.addEventListener("change", () => {
  els.connect.disabled = !els.ports.value || Boolean(els.connection.classList.contains("connected"));
});
window.addEventListener("resize", () => {
  drawReadings();
  drawRaw();
});

const stream = new EventSource("/api/stream");
stream.onmessage = (event) => {
  try {
    handleEvent(JSON.parse(event.data), false);
  } catch (error) {
    console.error(error);
  }
};

setInterval(async () => {
  try {
    applyState(await api("/api/state"));
  } catch (error) {
    console.error(error);
  }
}, 2000);

updateManualDisabled(false);
updatePulseWidth();
refreshPorts().catch(console.error);
loadInitial().catch(console.error);
drawReadings();
drawRaw();
