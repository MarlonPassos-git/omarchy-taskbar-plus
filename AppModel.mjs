// Pure helpers for the taskbar widget: normalizing pins and workspace rules,
// preserving settings edits, and deciding which windows belong to each record.
//
// The module is shared by bar instances and runs without QML globals.
// The widget hands in plain window descriptors
// ({ address, desktopId, appId, cls, title, workspace }) rather than live Hyprland objects.

// Settings arriving from shell.json have round-tripped through a QML
// `property var`, which stores JS arrays as QVariantList. Reading one back
// yields an array-*like* sequence wrapper that fails Array.isArray, so guard
// on duck-typed length instead and hand back a genuine array.
function toArray(value) {
  if (value === null || value === undefined) return []
  if (Array.isArray(value)) return value
  if (typeof value === "string") return []
  if (typeof value.length !== "number") return []
  return Array.from({ length: value.length }, (_, index) => value[index])
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

export function normalizeWorkspaceName(value) {
  var text = String(value || "").replace(/[\u0000-\u001f\u007f,]/g, "-")
  return text.trim().replace(/\s+/g, " ")
}

export function workspaceTarget(record) {
  var name = normalizeWorkspaceName(record?.workspace)
  return name ? "name:" + name : ""
}

// QML's JavaScript engine has no String.prototype.replaceAll().
const luaEscapes = {
  "\\": String.raw`\\`,
  '"': String.raw`\"`,
  "\n": String.raw`\n`,
  "\r": String.raw`\r`
}

export function luaQuoted(value) {
  const text = String(value || "")
  return '"' + text.replace(/[\\"\n\r]/g, (character) => luaEscapes[character]) + '"'
}

export function hyprlandAddressSelector(value) {
  var address = String(value || "").trim()
  if (!address) return ""
  var normalized = /^0x/i.test(address) ? address : "0x" + address
  return "address:" + normalized
}

export function workspaceDispatcher(move) {
  if (!move?.workspace || !move.address) return ""
  var workspace = luaQuoted(move.workspace)
  var window = luaQuoted(hyprlandAddressSelector(move.address))
  var follow = move.follow ? "true" : "false"
  return "hl.dsp.window.move({ workspace = " + workspace + ", window = " + window + ", follow = " + follow + " })"
}

// "org.telegram.desktop" -> "desktop" is useless as a match, but for ids like
// "com.mitchellh.ghostty" the trailing segment is what Hyprland reports. Keep
// both and let the matcher try either.
function idVariants(desktopId) {
  var id = String(desktopId || "")
  if (!id) return []
  var variants = [id]
  var parts = id.split(".")
  if (parts.length === 1) return variants
  // Qt's JavaScript engine does not implement Array.prototype.at().
  const tail = parts.pop()
  if (tail.length > 2 && tail !== "desktop") variants.push(tail)
  return variants
}

// The derived pattern for an entry with no explicit `match`: an alternation
// over the desktop id variants, anchored on word boundaries the same way
// omarchy-launch-or-focus does, so "code" does not match "codes".
function defaultPattern(desktopId) {
  var variants = idVariants(desktopId)
  if (variants.length === 0) return ""
  return String.raw`\b(${variants.map(escapeRegex).join("|")})\b`
}

// The pattern for one exact window class, as reported. Deliberately tighter
// than defaultPattern: that one is loose on purpose, which is right for a pin
// the user chose but would let two unrelated classes share an icon here.
function exactPattern(value) {
  return "^" + escapeRegex(value) + "$"
}

// Reverse-DNS window classes have a generic prefix; their useful first letter
// is in the final component (org.omarchy.herdr -> H).
export function fallbackInitial(label) {
  var text = String(label || "").trim()
  if (/^(org|com|io|net|dev)\./i.test(text)) text = text.slice(text.lastIndexOf(".") + 1)
  return text ? text.charAt(0).toUpperCase() : "?"
}

// An explicit `match` is used as a raw regex, deliberately without the word
// boundaries the derived pattern adds. Auto-filled web app patterns end
// mid-token (chrome-discord.com__channels_@me-Default), where a trailing \b
// would never fire because "_" is a word character.
// Compiled matchers live in the shared module scope, which lasts for the
// process and is shared by every bar instance. Keyed on the pattern text, so
// it never needs invalidating — the same pattern always compiles to the same
// matcher. Safe to share one RegExp: there is no /g or /y flag, so .test()
// never touches lastIndex.
const compiledMatchers = Object.create(null)

function matcherFor(record) {
  var pattern = record.match ? String(record.match) : defaultPattern(record.desktopId)
  if (!pattern) return null
  if (pattern in compiledMatchers) return compiledMatchers[pattern]

  var compiled = null
  try {
    compiled = new RegExp(pattern, "i")
  } catch (e) {
    // A bad user regex should disable that one button, not break the bar.
    compiled = null
  }
  compiledMatchers[pattern] = compiled
  return compiled
}

// True when the derived pattern already covers this window class, meaning the
// entry needs no explicit match stored.
export function defaultCovers(desktopId, cls) {
  var pattern = defaultPattern(desktopId)
  if (!pattern || !cls) return false
  try {
    return new RegExp(pattern, "i").test(String(cls))
  } catch (e) {
    return false
  }
}

// Omarchy web apps run through Chromium's --app mode, which builds the window
// class as chrome-<host>__<first-path-segment>...-Default. Host alone would
// collide across apps on one domain (Google Maps vs Google Photos), so keep
// the first path segment too.
export function webappPattern(execString) {
  var exec = String(execString || "")
  if (!exec.includes("omarchy-launch-webapp")) return ""
  var found = /https?:\/\/([^\s"']+)/.exec(exec)
  if (!found) return ""
  var target = found[1]
  var slash = target.indexOf("/")
  if (slash === -1) return escapeRegex(target)
  var host = target.substring(0, slash)
  var segment = target.substring(slash + 1).split("/")[0]
  if (!segment) return escapeRegex(host)
  return escapeRegex(host + "__" + segment)
}

// Accepts either a bare string ("chromium") or a full object. Everything the
// widget reads later is present on the returned record, so the QML side never
// has to re-check for undefined.
export function normalizeApp(entry, index) {
  var record = null

  if (typeof entry === "string") {
    record = { desktopId: entry }
  } else if (entry && typeof entry === "object") {
    record = {
      desktopId: String(entry.desktopId || entry.id || ""),
      match: String(entry.match || ""),
      exec: String(entry.exec || ""),
      icon: String(entry.icon || ""),
      label: String(entry.label || entry.tooltip || ""),
      matchTitle: entry.matchTitle === true,
      workspace: normalizeWorkspaceName(entry.workspace)
    }
  }

  if (!record) return null

  record.desktopId = String(record.desktopId || "")
  record.match = String(record.match || "")
  record.exec = String(record.exec || "")
  record.icon = String(record.icon || "")
  record.label = String(record.label || "")
  record.matchTitle = record.matchTitle === true
  record.workspace = normalizeWorkspaceName(record.workspace)

  // Nothing to launch and nothing to match against — drop it rather than
  // rendering a dead button.
  if (!record.desktopId && !record.exec && !record.match) return null

  record.key = record.desktopId || record.match || record.exec || ("app-" + index)
  return record
}

export function normalizeApps(list) {
  var entries = toArray(list)
  var out = []
  for (var i = 0; i < entries.length; i++) {
    var record = normalizeApp(entries[i], i)
    if (record) out.push(record)
  }
  return out
}

function windowMatches(record, matcher, window) {
  if (!matcher || !window) return false
  if (matcher.test(String(window.desktopId || ""))) return true
  if (matcher.test(String(window.appId || ""))) return true
  if (matcher.test(String(window.cls || ""))) return true
  if (record.matchTitle && matcher.test(String(window.title || ""))) return true
  return false
}

// Returns the subset of `windows` belonging to this record, in the order the
// compositor reported them so cycling is stable between clicks.
export function windowsFor(record, windows) {
  var matcher = matcherFor(record)
  if (!matcher) return []
  var all = toArray(windows)
  var out = []
  for (const window of all) {
    if (windowMatches(record, matcher, window)) out.push(window)
  }
  return out
}

// Windows that no pinned record claims, grouped into one synthetic record per
// application. The widget renders these after the pinned strip, so an app you
// never pinned still gets an icon while it is open and loses it when its last
// window closes — the way a Windows or macOS taskbar behaves.
function compareText(left, right) {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function unpinnedRecord(identity) {
  // Reuse the stored pin shape without writing synthetic records to shell.json.
  const record = normalizeApp({ desktopId: identity, match: exactPattern(identity) })
  record.unpinned = true
  record.key = "unpinned:" + identity
  return record
}

export function unpinnedRecords(pinned, windows) {
  const all = toArray(windows)
  if (!all.length) return []

  // Resolve each pinned matcher once rather than per window.
  const claims = toArray(pinned).map((record) => ({ record, matcher: matcherFor(record) }))
  const identities = new Map()
  for (const window of all) {
    if (claims.some(({ record, matcher }) => windowMatches(record, matcher, window))) continue
    // Prefer the launcher identity claimed by Omarchy's dock for terminal apps.
    const identity = String(window.desktopId || window.appId || window.cls || "")
    if (!identity) continue
    const key = identity.toLowerCase()
    if (!identities.has(key)) identities.set(key, identity)
  }

  // Keep icon positions stable when the compositor reorders focused windows.
  const keys = [...identities.keys()]
  keys.sort(compareText)
  return keys.map((key) => unpinnedRecord(identities.get(key)))
}

// True when any record matches on window titles. Titles change constantly, so
// the widget only has to fold them into its change check when a record asked.
export function anyMatchTitle(records) {
  var all = toArray(records)
  for (const record of all) {
    if (record?.matchTitle) return true
  }
  return false
}

// A cheap fingerprint of everything the unpinned set can depend on. Sorted, so
// the compositor reordering its own list does not read as a change, and title
// text is folded in only when some record matches on titles. Computing this
// first is what keeps the continuous windowtitle events off the matcher pass.
export function windowFingerprint(windows, includeTitles) {
  var all = toArray(windows)
  var parts = []
  for (const win of all) {
    var part = String(win.appId || win.cls || "")
    if (win.desktopId) part += "\u0001" + String(win.desktopId)
    if (includeTitles) part += "\u0001" + String(win.title || "")
    parts.push(part)
  }
  parts.sort(compareText)
  return parts.join("\u0002")
}

// Whether two record lists name the same apps in the same order. Handing the
// Repeater a fresh array tears down and rebuilds every icon, so the widget
// only reassigns when this says something actually moved.
export function sameKeys(a, b) {
  var left = toArray(a)
  var right = toArray(b)
  if (left.length !== right.length) return false
  for (var i = 0; i < left.length; i++) {
    if (left[i].key !== right[i].key) return false
  }
  return true
}

// Follow Omarchy's active workspace marker, with a numeric fallback setting.
export function workspaceIndicatorText(label, active, showActiveDot) {
  if (active && showActiveDot) return "\uDB85\uDCFB"
  return String(label)
}

function persistentWorkspaceGroups(slotIds) {
  const configured = toArray(slotIds)
  const slots = configured.length ? configured : [1, 2, 3, 4, 5]
  const groups = new Map()
  for (const slot of slots) {
    const id = Number(slot)
    if (!Number.isInteger(id) || id < 1 || groups.has(id)) continue
    groups.set(id, { id, name: String(id), label: localWorkspaceLabel(id), windows: [], overflow: 0 })
  }
  return groups
}

function workspaceWindows(windows, name) {
  const open = []
  for (const window of windows) {
    if (String(window.workspace || "") !== name) continue
    // Repeater delegates must not retain live Hyprland QObject wrappers.
    // Project to primitives before the compositor can destroy a toplevel;
    // see omacom/omarchy#8547 for this crash class.
    open.push({
      address: String(window.address || ""),
      appId: String(window.appId || ""),
      desktopId: String(window.desktopId || ""),
      cls: String(window.cls || ""),
      title: String(window.title || ""),
      workspace: name
    })
  }
  return open
}

function compareWorkspaces(left, right) {
  if (left.id > 0 && right.id <= 0) return -1
  if (left.id <= 0 && right.id > 0) return 1
  return left.id > 0 && right.id > 0 ? left.id - right.id : left.name.localeCompare(right.name)
}

// Persistent numeric slots followed by other open workspaces on this monitor.
// Named app workspaces are included; special scratchpads are not.
export function workspacePreviewGroups(workspaces, windows, monitorName, maxIcons, slotIds) {
  const persistent = persistentWorkspaceGroups(slotIds)
  const extra = []
  const allWindows = toArray(windows)
  const limit = Math.max(1, Math.min(20, Math.floor(Number(maxIcons) || 4)))

  for (const workspace of toArray(workspaces)) {
    const name = String(workspace?.name || "")
    if (!name || name.startsWith("special:")) continue
    if (monitorName && workspace.monitorName !== monitorName) continue

    const id = Number(workspace.id)
    const isNumeric = id > 0
    const open = workspaceWindows(allWindows, name)
    if (!open.length && !isNumeric) continue
    const group = {
      id,
      name,
      label: isNumeric ? localWorkspaceLabel(id) : name,
      windows: open.slice(0, limit),
      overflow: Math.max(0, open.length - limit)
    }
    if (persistent.has(id)) persistent.set(id, group)
    else extra.push(group)
  }

  const groups = [...persistent.values(), ...extra]
  groups.sort(compareWorkspaces)
  return groups
}

// In workspace mode, open apps already live inside their workspace pill.
export function launcherSlots(pinned, running, windows, workspaceMode) {
  if (!workspaceMode) return toArray(pinned).concat(toArray(running))
  var records = toArray(pinned)
  var closed = []
  for (const record of records) {
    if (!windowsFor(record, windows).length) closed.push(record)
  }
  return closed
}

export function workspaceMoves(records, windows, activeAddress) {
  var apps = toArray(records)
  var open = toArray(windows)
  var claimed = {}
  var moves = []
  for (const app of apps) {
    var target = workspaceTarget(app)
    if (!target) continue
    var matched = windowsFor(app, open)
    for (const window of matched) {
      var address = String(window.address || "")
      if (!address || claimed[address]) continue
      claimed[address] = true
      var current = String(window.workspace || "")
      if (current === target || current === target.substring(5)) continue
      moves.push({ address: address, workspace: target, follow: address === String(activeAddress || "") })
    }
  }
  return moves
}

// The caller supplies only authoritative complete snapshots. The first one
// is a baseline; later snapshots retain pending identities and retire closed
// addresses. Capture the rules at birth so edits cannot move existing windows.
export function trackNewWindows(state, rules, windows, activeAddress) {
  const previous = state || { initialized: false, windows: {} }
  const next = { initialized: true, windows: {} }
  const moves = []
  for (const window of toArray(windows)) {
    const address = String(window.address || "")
    if (!address) continue

    const tracked = previous.windows[address] || { done: !previous.initialized, rules: toArray(rules).slice() }
    const applicable = tracked.done ? null : tracked.rules.find((rule) =>
      workspaceTarget(rule) && windowMatches(rule, matcherFor(rule), window)
    )
    if (applicable) moves.push(...workspaceMoves([applicable], [window], activeAddress))
    next.windows[address] = applicable ? { done: true, rules: [] } : tracked
  }
  return { state: next, moves }
}

// A close event may precede the next snapshot, and the compositor can reuse
// that address immediately. Retire it without waiting for an empty snapshot.
export function forgetClosedWindow(state, address) {
  if (!state) return state
  var remaining = copyRecord(state.windows)
  delete remaining[String(address || "").replace(/^0x/i, "")]
  return { initialized: state.initialized, windows: remaining }
}

// Index of the window to focus. Without cycling that is always the first
// match; with cycling, a click while one of the app's windows is focused
// advances to the next one and wraps.
export function nextWindowIndex(windows, activeAddress, cycle) {
  if (!windows.length) return -1
  if (!cycle || !activeAddress) return 0
  for (var i = 0; i < windows.length; i++) {
    if (windows[i].address === activeAddress) return (i + 1) % windows.length
  }
  return 0
}

// StartupWMClass is only worth trusting when it looks like a real class.
// Arch's chromium.desktop ships `StartupWMClass=@@startup_wm_class`, an
// unsubstituted packaging template; storing that as a match produces an entry
// whose indicator can never fire. Anything that is not a plain class token
// falls back to the desktop-id pattern, which is usually right anyway.
export function plausibleWindowClass(value) {
  var text = String(value || "")
  if (!text || text.length > 128) return false
  return /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(text)
}

// ------------------------------------------------------------------ editing

export function hasDesktopId(records, desktopId) {
  var all = toArray(records)
  for (const record of all) {
    if (record?.desktopId === desktopId) return true
  }
  return false
}

// Explicit rules win over legacy pin workspaces, including custom match/exec
// records without a desktop entry. Both collections use the same matcher.
export function effectiveWorkspaceRules(settings) {
  var explicit = normalizeApps(settings?.workspaceRules)
  var legacy = normalizeApps(settings?.apps)
  var out = explicit.slice()
  const explicitKeys = new Set(explicit.map((record) => record.key))
  for (const record of legacy) {
    if (record.workspace && !explicitKeys.has(record.key)) out.push(record)
  }
  return out
}

function copyRecord(value) {
  var copy = {}
  for (var key in value) copy[key] = value[key]
  return copy
}

export function copySettings(value) {
  var copy = copyRecord(value)
  delete copy.id
  return copy
}

// Migrate before any edit, so removing a pin cannot discard its legacy rule
// and clearing a rule cannot expose a legacy value again. Keep raw records
// and unrelated settings intact rather than round-tripping through serialize.
function migrateWorkspaceSettings(settings) {
  var next = copySettings(settings || {})
  var explicit = toArray(next.workspaceRules).slice()
  var apps = toArray(next.apps)
  var pins = []
  for (var i = 0; i < apps.length; i++) {
    var raw = apps[i]
    var record = normalizeApp(raw, i)
    if (!record?.workspace) { pins.push(raw); continue }
    var found = false
    for (var j = 0; j < explicit.length; j++) {
      var rule = normalizeApp(explicit[j], j)
      if (rule && rule.key === record.key) { found = true; break }
    }
    if (!found) explicit.push(copyRecord(raw))
    var pin = copyRecord(raw)
    delete pin.workspace
    pins.push(pin)
  }
  next.apps = pins
  next.workspaceRules = explicit
  return next
}

function workspaceNameError(value) {
  var text = String(value || "")
  if (!text.trim() || /[\u0000-\u001f\u007f,]/.test(text))
    return "workspace " + JSON.stringify(text) + ": expected a non-empty name without commas or control characters"
  return ""
}

export function appConfiguration(settings, desktopId) {
  var rules = effectiveWorkspaceRules(settings)
  var workspace = ""
  for (const rule of rules) {
    if (rule.desktopId === desktopId) { workspace = rule.workspace; break }
  }
  return { pinned: hasDesktopId(normalizeApps(settings?.apps), desktopId),
    ownWorkspace: !!workspace, workspace: workspace }
}

function updateAppPins(apps, desktopId, pinned) {
  let existing = null
  const pins = []
  for (const entry of apps) {
    if (normalizeApp(entry)?.desktopId !== desktopId) {
      pins.push(entry)
      continue
    }
    existing = entry
    if (pinned !== false) pins.push(entry)
  }
  return { pins, existing }
}

function updateWorkspaceRules(rules, desktopId, ownWorkspace, name, app) {
  const updated = []
  const workspace = ownWorkspace ? normalizeWorkspaceName(name) : ""
  let pending = ownWorkspace
  for (const entry of rules) {
    if (normalizeApp(entry)?.desktopId !== desktopId) {
      updated.push(entry)
      continue
    }
    if (!pending) continue
    const rule = copyRecord(entry)
    rule.workspace = workspace
    updated.push(rule)
    pending = false
  }
  if (pending) {
    const rule = copyRecord(app)
    rule.workspace = workspace
    updated.push(rule)
  }
  return updated
}

// Undefined controls mean preserve that state (CLI pin/workspace operations).
// A complete panel edit supplies both controls and yields one settings object.
export function configureAppSettings(settings, desktopId, pinned, ownWorkspace, name, match) {
  if (!desktopId) return { error: "desktopId: expected a non-empty desktop entry id" }
  if (ownWorkspace === true) {
    const error = workspaceNameError(name)
    if (error) return { error }
  }

  const next = migrateWorkspaceSettings(settings)
  const { pins, existing } = updateAppPins(next.apps, desktopId, pinned)
  const source = existing || next.workspaceRules.find((rule) => normalizeApp(rule)?.desktopId === desktopId)
  const app = source && typeof source === "object" ? copyRecord(source) : { desktopId }
  delete app.workspace
  if (!source && match) app.match = match
  if (pinned === true && !existing) pins.push(Object.keys(app).length > 1 ? app : desktopId)
  next.apps = pins
  if (ownWorkspace !== undefined) {
    next.workspaceRules = updateWorkspaceRules(next.workspaceRules, desktopId, ownWorkspace, name, app)
  }
  return { settings: next }
}

// Back to the shape shell.json wants. Entries carrying nothing but a desktop
// id collapse to the bare string form, so hand-written configs stay readable
// when exported through the list command.
export function serialize(records) {
  const out = []
  for (const record of toArray(records)) {
    if (!record) continue
    const object = {}
    for (const field of ["desktopId", "match", "exec", "icon", "label"]) {
      if (record[field]) object[field] = record[field]
    }
    if (record.matchTitle) object.matchTitle = true
    if (record.workspace) object.workspace = record.workspace
    out.push(record.desktopId && Object.keys(object).length === 1 ? record.desktopId : object)
  }
  return out
}

// Omarchy assigns a persistent block of ten workspaces per monitor.
export function monitorWorkspaceBlocks(text) {
  var blocks = { connectors: {}, identities: {} }
  var lines = String(text || "").split("\n")
  for (const line of lines) {
    var fields = line.split("\t")
    if (fields.length < 3 || !/^\d+$/.test(fields[0])) continue
    var block = Number(fields[0])
    if (fields[1]) blocks.connectors[fields[1]] = block
    if (!fields[2]) continue
    // Omarchy suffixes indistinguishable displays with " #2", " #3", etc.
    // Their shared description cannot identify a connector on its own.
    var description = fields[2].replace(/ #\d+$/, "")
    blocks.identities[description] = blocks.identities[description] === undefined ? block : null
  }
  return blocks
}

// The file can retain a physical identity with an empty/old connector. Prefer
// that assignment, then a numeric workspace, then this monitor's last block;
// named workspace IDs are negative and cannot identify a numeric block.
export function monitorWorkspaceBlock(blocks, name, activeId, description, previousBlock) {
  var connectors = blocks.connectors || {}
  var identities = blocks.identities || {}
  if (connectors[name] !== undefined) return connectors[name]
  if (description && typeof identities[description] === "number") return identities[description]
  if (activeId > 0) return Math.floor((activeId - 1) / 10)
  return Number.isInteger(previousBlock) && previousBlock >= 0 ? previousBlock : 0
}

export function monitorWorkspaceSlots(block, configuredSlots) {
  var slots = toArray(configuredSlots)
  if (!slots.length) slots = [1, 2, 3, 4, 5]
  return slots.filter(function(slot) {
    return Number.isInteger(Number(slot)) && Number(slot) >= 1 && Number(slot) <= 10
  }).map(function(slot) { return block * 10 + Number(slot) })
}

export function localWorkspaceLabel(id) {
  var slot = (id - 1) % 10 + 1
  return slot === 10 ? "0" : String(slot)
}

export function workspaceFocusExpression(group, block, monitorName) {
  if (group.id > 0 && Math.floor((group.id - 1) / 10) === block)
    return "o.workspaces.focus(" + ((group.id - 1) % 10 + 1) + ", " + luaQuoted(monitorName) + ")"
  var target = group.id > 0 ? String(group.id) : "name:" + group.name
  return "hl.dsp.focus({ workspace = " + luaQuoted(target) + " })"
}

// Reconcile stable keys without replacing delegates that remain visible.
export function syncKeys(model, keys) {
  for (var i = 0; i < keys.length; i++) {
    if (i < model.count && model.get(i).itemKey === keys[i]) continue
    var found = -1
    for (var j = i + 1; j < model.count; j++) {
      if (model.get(j).itemKey === keys[i]) { found = j; break }
    }
    if (found >= 0) model.move(found, i, 1)
    else model.insert(i, { itemKey: keys[i] })
  }
  if (model.count > keys.length) model.remove(keys.length, model.count - keys.length)
}
