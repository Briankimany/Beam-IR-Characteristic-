const configCache = {
  key: "hillclimb.ui.config.v1",
  version: 1,
  nodes: Array.from(document.querySelectorAll("[data-cache-key]")),
  tabs: Array.from(document.querySelectorAll(".tab")),
  status: document.getElementById("cacheState"),
  clearButton: document.getElementById("clearSettings"),
  values: {},
  view: "analysisView",
  timer: null,
  available: true,
}

const configDefaults = {}
for (const node of configCache.nodes) configDefaults[node.id] = node.value

function setCacheStatus(text, kind) {
  if (!configCache.status) return
  configCache.status.textContent = text
  configCache.status.className = "badge " + kind
}

function applyCachedView(view) {
  for (const tab of configCache.tabs) {
    const active = tab.dataset.view === view
    tab.classList.toggle("active", active)
    if (active) tab.setAttribute("aria-current", "page")
    else tab.removeAttribute("aria-current")
  }
  for (const panel of document.querySelectorAll(".view")) {
    panel.classList.toggle("active", panel.id === view)
  }
  configCache.view = view
}

function loadConfigCache() {
  try {
    const raw = localStorage.getItem(configCache.key)
    if (!raw) {
      setCacheStatus("LOCAL", "local")
      return
    }
    const parsed = JSON.parse(raw)
    if (parsed.version !== configCache.version) {
      localStorage.removeItem(configCache.key)
      setCacheStatus("LOCAL", "local")
      return
    }
    configCache.values = parsed.values && typeof parsed.values === "object" ? parsed.values : {}
    for (const node of configCache.nodes) {
      const value = configCache.values[node.id]
      if (value !== undefined && value !== null) node.value = String(value)
    }
    if (parsed.view) applyCachedView(parsed.view)
    setCacheStatus("CACHED", "cached")
  } catch {
    configCache.available = false
    setCacheStatus("LOCAL ONLY", "error")
  }
}

function persistConfigCache() {
  if (!configCache.available) return
  configCache.timer = null
  for (const node of configCache.nodes) configCache.values[node.id] = node.value
  try {
    localStorage.setItem(
      configCache.key,
      JSON.stringify({
        version: configCache.version,
        view: configCache.view,
        values: configCache.values,
      })
    )
    setCacheStatus("CACHED", "cached")
  } catch {
    configCache.available = false
    setCacheStatus("LOCAL ONLY", "error")
  }
}

function scheduleConfigCache() {
  if (configCache.timer !== null) clearTimeout(configCache.timer)
  configCache.timer = setTimeout(persistConfigCache, 250)
}

function clearConfigCache() {
  for (const node of configCache.nodes) node.value = configDefaults[node.id]
  applyCachedView("analysisView")
  try {
    localStorage.removeItem(configCache.key)
    setCacheStatus("LOCAL", "local")
  } catch {
    configCache.available = false
    setCacheStatus("LOCAL ONLY", "error")
  }
}

loadConfigCache()
for (const node of configCache.nodes) {
  node.addEventListener("input", scheduleConfigCache)
  node.addEventListener("change", scheduleConfigCache)
}
for (const tab of configCache.tabs) {
  tab.addEventListener("click", () => {
    applyCachedView(tab.dataset.view)
    scheduleConfigCache()
  })
}
if (configCache.clearButton) configCache.clearButton.addEventListener("click", clearConfigCache)
window.addEventListener("pagehide", () => {
  if (configCache.timer !== null) persistConfigCache()
})
window.ConfigCache = { persist: persistConfigCache, clear: clearConfigCache }
