const controlRules = {
  pulseFreq: { label: "Frequency", type: "number", min: 1, max: 60 },
  pulseDuty: { label: "Duty cycle", type: "number", min: 10, max: 90, integer: true },
  rcR: { label: "R", type: "number", min: 1 },
  rcC: { label: "C", type: "number", min: 1e-12 },
  rcX: { label: "Settle factor", type: "number", min: 1, max: 5 },
  fdemHz: { label: "F_dem", type: "number", min: 1, max: 60 },
  rcNsamp: { label: "N_samp", type: "number", min: 1, max: 64, integer: true },
  manualCount: { label: "Manual samples", type: "number", min: 1, max: 10, integer: true },
  seekRuns: { label: "Runs per side", type: "number", min: 1, max: 5, integer: true },
  seekWidthUs: { label: "Seek width", type: "number", min: 100, max: 50000 },
  labelA: { label: "Direction A label", type: "text", required: true },
  labelB: { label: "Direction B label", type: "text", required: true },
  scanAxis: { label: "Scan axis", type: "text", allowed: ["vertical", "horizontal"], message: "Scan axis must be vertical or horizontal" },
  scanMode: { label: "Scan mode", type: "number", min: 1, max: 3, integer: true },
  scanSteps: { label: "Steps per pass", type: "number", min: 1, max: 200, integer: true, message: "Steps per pass must be 1-200" },
  recoverTarget: { label: "Target", type: "number", min: 1 },
  recoverGain: { label: "Kp (% duty/V)", type: "number", min: 0, max: 10 },
  recoverKi: { label: "Ki (% duty/V·s)", type: "number", min: 0, max: 10 },
  recoverKd: { label: "Kd (% duty·s/V)", type: "number", min: 0, max: 10 },
  recoverUpDuty: { label: "Up initial duty", type: "number", min: 0, max: 100 },
  recoverDownDuty: { label: "Down initial duty", type: "number", min: 0, max: 100 },
  recoverTol: { label: "Tolerance", type: "number", min: 0 },
  recoverMaxSteps: { label: "Max steps", type: "number", min: 1, max: 1000 },
  recoverNoiseSamples: { label: "Filter samples", type: "number", min: 1, max: 20, integer: true },
  recoverInterval: { label: "Interval", type: "number", min: 0, max: 1000, integer: true },
  recoverStable: { label: "Stable steps", type: "number", min: 1, max: 20, integer: true },
}

const commandRules = {
  START: { label: "Start" },
  STOP: { label: "Stop" },
  STATUS: { label: "Status" },
  HELP: { label: "Help" },
  MODE: { label: "Mode" },
  "MODE HILL": { label: "Hill mode" },
  "MODE SAMPLE": { label: "Sample mode" },
}

const scanAxisTitles = {
  vertical: "Vertical scan",
  horizontal: "Horizontal scan",
}

const controlState = {}

function currentScanAxis() {
  const input = document.getElementById("scanAxis")
  return input && input.value === "horizontal" ? "horizontal" : "vertical"
}

function oppositeDirection(direction, axis) {
  if (axis === "horizontal") return direction === "LEFT" ? "RIGHT" : "LEFT"
  return direction === "UP" ? "DOWN" : "UP"
}

function canonicalDirection(value, axis) {
  const words = String(value || "").toLowerCase().split(/[^a-z]+/).filter(Boolean)
  if (words.some((word) => word === "left" || word === "up" || word === "top")) {
    return axis === "horizontal" ? "LEFT" : "UP"
  }
  if (words.some((word) => word === "right" || word === "down" || word === "bottom")) {
    return axis === "horizontal" ? "RIGHT" : "DOWN"
  }
  return null
}

function scanDirections() {
  const axis = currentScanAxis()
  const aInput = document.getElementById("labelA")
  const bInput = document.getElementById("labelB")
  const a = canonicalDirection(aInput ? aInput.value : "", axis)
  const b = canonicalDirection(bInput ? bInput.value : "", axis)
  let travelA = axis === "horizontal" ? "RIGHT" : "DOWN"
  let travelB = oppositeDirection(travelA, axis)
  if (a && (!b || a !== b)) {
    travelA = a
    travelB = b || oppositeDirection(a, axis)
  } else if (b && !a) {
    travelB = b
    travelA = oppositeDirection(b, axis)
  }
  const startA = oppositeDirection(travelA, axis)
  const startB = oppositeDirection(travelB, axis)
  return {
    axis,
    travelA,
    travelB,
    startA,
    startB,
    mode1: startA + " → " + travelA,
    mode2: startB + " → " + travelB,
  }
}

function updateScanAxisLabels() {
  const directions = scanDirections()
  const title = document.getElementById("scanViewTitle")
  const hint = document.getElementById("scanHint")
  const modeSelect = document.getElementById("scanMode")
  const markButton = document.getElementById("markTop")
  if (title) title.textContent = scanAxisTitles[directions.axis]
  if (hint) {
    hint.textContent = "BOTH starts at " + directions.startA + ", scans " + directions.travelA +
      ", then scans back to " + directions.startA + ". Pulse width is fixed from ACFG."
  }
  if (modeSelect) {
    for (const option of modeSelect.options) {
      const mode = Number(option.value)
      if (mode === 1) option.textContent = directions.mode1
      else if (mode === 2) option.textContent = directions.mode2
      else option.textContent = "BOTH"
    }
  }
  for (const button of document.querySelectorAll("[data-scan-mode]")) {
    const mode = Number(button.dataset.scanMode)
    const label = mode === 1 ? directions.mode1 : mode === 2 ? directions.mode2 : "BOTH"
    button.textContent = label
    button.setAttribute("aria-label", "Scan mode " + mode + ": " + label)
    const active = modeSelect && Number(modeSelect.value) === mode
    button.classList.toggle("active", active)
    button.setAttribute("aria-pressed", active ? "true" : "false")
  }
  if (markButton && modeSelect) {
    const mode = Number(modeSelect.value)
    const start = mode === 2 ? directions.startB : directions.startA
    markButton.textContent = "Mark " + start + " end"
  }
}

function parseControlValue(rule, rawValue) {
  const text = String(rawValue === undefined || rawValue === null ? "" : rawValue).trim()
  if (!text) return null
  if (rule.allowed && !rule.allowed.includes(text)) return null
  if (rule.type === "text") return text
  const value = Number(text)
  if (!Number.isFinite(value)) return null
  if (rule.integer && !Number.isInteger(value)) return null
  if (rule.min !== undefined && value < rule.min) return null
  if (rule.max !== undefined && value > rule.max) return null
  return value
}

function reportControlError(message) {
  const output = document.getElementById("lastResponse")
  if (output) output.textContent = message
}

function validateControl(id, announce) {
  const rule = controlRules[id]
  const input = document.getElementById(id)
  if (!rule || !input) return true
  const value = parseControlValue(rule, input.value)
  const valid = value !== null
  controlState[id] = { valid, value }
  input.classList.toggle("invalid", !valid)
  input.setAttribute("aria-invalid", valid ? "false" : "true")
  if (!valid && announce) reportControlError(rule.message || "INVALID " + rule.label.toUpperCase())
  return valid
}

function validateAllControls(announce) {
  let valid = true
  for (const id of Object.keys(controlRules)) {
    if (!validateControl(id, announce)) valid = false
  }
  return valid
}

function validateDependencies(ids, announce) {
  let valid = true
  for (const id of ids || []) {
    if (!validateControl(id, announce)) valid = false
  }
  return valid
}

function runQuickCommand(command) {
  const rule = commandRules[command]
  if (!rule) return false
  for (const id of rule.requires || []) {
    if (!validateControl(id, true)) return false
  }
  if (typeof window.sendCommand !== "function") {
    reportControlError("COMMAND UNAVAILABLE")
    return false
  }
  window.sendCommand(command)
  return true
}

for (const id of Object.keys(controlRules)) {
  const input = document.getElementById(id)
  if (!input) continue
  validateControl(id)
  input.addEventListener("input", () => validateControl(id))
  input.addEventListener("change", () => validateControl(id, true))
}

for (const button of document.querySelectorAll("button[data-cmd]")) {
  button.addEventListener("click", () => runQuickCommand(button.dataset.cmd))
}

const scanAxisInput = document.getElementById("scanAxis")
const scanModeInput = document.getElementById("scanMode")
if (scanAxisInput) scanAxisInput.addEventListener("change", updateScanAxisLabels)
if (scanModeInput) scanModeInput.addEventListener("change", updateScanAxisLabels)
for (const id of ["labelA", "labelB"]) {
  const input = document.getElementById(id)
  if (input) {
    input.addEventListener("input", updateScanAxisLabels)
    input.addEventListener("change", updateScanAxisLabels)
  }
}
for (const button of document.querySelectorAll("[data-scan-mode]")) {
  button.addEventListener("click", () => {
    if (!scanModeInput) return
    scanModeInput.value = button.dataset.scanMode
    scanModeInput.dispatchEvent(new Event("change", { bubbles: true }))
  })
}
updateScanAxisLabels()

window.ControlRegistry = {
  rules: controlRules,
  commands: commandRules,
  state: controlState,
  axis: currentScanAxis,
  directions: scanDirections,
  canonical: canonicalDirection,
  opposite: oppositeDirection,
  refreshScanLabels: updateScanAxisLabels,
  value: (id) => controlState[id] ? controlState[id].value : null,
  validate: validateControl,
  validateAll: validateAllControls,
  validateDependencies,
  run: runQuickCommand,
}
