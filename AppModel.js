.pragma library

// Pure helpers for the taskbar widget: normalizing pins and workspace rules,
// preserving settings edits, and deciding which windows belong to each record.
//
// Deliberately free of QML globals so it can stay a `.pragma library` shared
// across every bar instance. The widget hands in plain window descriptors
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
  var out = []
  for (var i = 0; i < value.length; i++) out.push(value[i])
  return out
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function normalizeWorkspaceName(value) {
  var text = String(value || "").replace(/[\u0000-\u001f\u007f,]/g, "-")
  return text.trim().replace(/\s+/g, " ")
}

function workspaceTarget(record) {
  var name = normalizeWorkspaceName(record && record.workspace)
  return name ? "name:" + name : ""
}

function luaQuoted(value) {
  var text = String(value || "")
  var escaped = text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
  return '"' + escaped.replace(/\n/g, "\\n").replace(/\r/g, "\\r") + '"'
}

function hyprlandAddressSelector(value) {
  var address = String(value || "").trim()
  if (!address) return ""
  var normalized = /^0x/i.test(address) ? address : "0x" + address
  return "address:" + normalized
}

function workspaceDispatcher(move) {
  if (!move || !move.workspace || !move.address) return ""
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
  var tail = parts[parts.length - 1]
  if (parts.length > 1 && tail.length > 2 && tail !== "desktop") variants.push(tail)
  return variants
}

// The derived pattern for an entry with no explicit `match`: an alternation
// over the desktop id variants, anchored on word boundaries the same way
// omarchy-launch-or-focus does, so "code" does not match "codes".
function defaultPattern(desktopId) {
  var variants = idVariants(desktopId)
  if (variants.length === 0) return ""
  var escaped = []
  for (var i = 0; i < variants.length; i++) escaped.push(escapeRegex(variants[i]))
  return "\\b(" + escaped.join("|") + ")\\b"
}

// The pattern for one exact window class, as reported. Deliberately tighter
// than defaultPattern: that one is loose on purpose, which is right for a pin
// the user chose but would let two unrelated classes share an icon here.
function exactPattern(value) {
  return "^" + escapeRegex(value) + "$"
}

// Reverse-DNS window classes have a generic prefix; their useful first letter
// is in the final component (org.omarchy.herdr -> H).
function fallbackInitial(label) {
  var text = String(label || "").trim()
  if (/^(org|com|io|net|dev)\./i.test(text)) text = text.slice(text.lastIndexOf(".") + 1)
  return text ? text.charAt(0).toUpperCase() : "?"
}

// An explicit `match` is used as a raw regex, deliberately without the word
// boundaries the derived pattern adds. Auto-filled web app patterns end
// mid-token (chrome-discord.com__channels_@me-Default), where a trailing \b
// would never fire because "_" is a word character.
// Compiled matchers live on the .pragma library scope, which lasts for the
// process and is shared by every bar instance. Keyed on the pattern text, so
// it never needs invalidating — the same pattern always compiles to the same
// matcher. Safe to share one RegExp: there is no /g or /y flag, so .test()
// never touches lastIndex.
var compiledMatchers = {}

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
function defaultCovers(desktopId, cls) {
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
function webappPattern(execString) {
  var exec = String(execString || "")
  if (exec.indexOf("omarchy-launch-webapp") === -1) return ""
  var found = /https?:\/\/([^\s"']+)/.exec(exec)
  if (!found) return ""
  var target = found[1].replace(/\/+$/, "")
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
function normalizeApp(entry, index) {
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

function normalizeApps(list) {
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
function windowsFor(record, windows) {
  var matcher = matcherFor(record)
  if (!matcher) return []
  var all = toArray(windows)
  var out = []
  for (var i = 0; i < all.length; i++) {
    if (windowMatches(record, matcher, all[i])) out.push(all[i])
  }
  return out
}

// Windows that no pinned record claims, grouped into one synthetic record per
// application. The widget renders these after the pinned strip, so an app you
// never pinned still gets an icon while it is open and loses it when its last
// window closes — the way a Windows or macOS taskbar behaves.
function unpinnedRecords(pinned, windows) {
  var all = toArray(windows)
  if (!all.length) return []

  // Resolve each pinned matcher once rather than per window.
  var pins = toArray(pinned)
  var claims = []
  for (var p = 0; p < pins.length; p++) {
    claims.push({ record: pins[p], matcher: matcherFor(pins[p]) })
  }

  // Lowered identity -> the identity as the window actually reported it. The
  // one map both de-duplicates and orders: its keys are already lowercased, so
  // they sort without a comparator.
  var byKey = {}
  for (var i = 0; i < all.length; i++) {
    var win = all[i]
    var claimed = false
    for (var c = 0; c < claims.length; c++) {
      if (windowMatches(claims[c].record, claims[c].matcher, win)) {
        claimed = true
        break
      }
    }
    if (claimed) continue

    // Terminal windows can carry a launcher-assigned identity; prefer the
    // desktop entry claimed by Omarchy's dock, retaining raw class fallbacks.
    var identity = String(win.desktopId || win.appId || win.cls || "")
    if (!identity) continue
    var key = identity.toLowerCase()
    if (!(key in byKey)) byKey[key] = identity
  }

  // Sorted, because the compositor reorders its toplevel list as focus moves
  // and an icon that changes place under the pointer is worse than no icon.
  var keys = Object.keys(byKey).sort()
  var out = []
  for (var k = 0; k < keys.length; k++) {
    var id = byKey[keys[k]]
    // Built through normalizeApp so a synthetic record has exactly the shape a
    // stored one does and the widget never has to ask which kind it is holding.
    var record = normalizeApp({ desktopId: id, match: exactPattern(id) }, k)
    if (!record) continue
    // Not from shell.json: never written back. serialize() whitelists fields,
    // so synthetic state cannot reach the config even by accident.
    record.unpinned = true
    // Namespaced so it cannot collide with a stored pin for the same id.
    record.key = "unpinned:" + id
    out.push(record)
  }
  return out
}

// True when any record matches on window titles. Titles change constantly, so
// the widget only has to fold them into its change check when a record asked.
function anyMatchTitle(records) {
  var all = toArray(records)
  for (var i = 0; i < all.length; i++) {
    if (all[i] && all[i].matchTitle) return true
  }
  return false
}

// A cheap fingerprint of everything the unpinned set can depend on. Sorted, so
// the compositor reordering its own list does not read as a change, and title
// text is folded in only when some record matches on titles. Computing this
// first is what keeps the continuous windowtitle events off the matcher pass.
function windowFingerprint(windows, includeTitles) {
  var all = toArray(windows)
  var parts = []
  for (var i = 0; i < all.length; i++) {
    var win = all[i]
    var part = String(win.appId || win.cls || "")
    if (win.desktopId) part += "\u0001" + String(win.desktopId)
    if (includeTitles) part += "\u0001" + String(win.title || "")
    parts.push(part)
  }
  return parts.sort().join("\u0002")
}

// Whether two record lists name the same apps in the same order. Handing the
// Repeater a fresh array tears down and rebuilds every icon, so the widget
// only reassigns when this says something actually moved.
function sameKeys(a, b) {
  var left = toArray(a)
  var right = toArray(b)
  if (left.length !== right.length) return false
  for (var i = 0; i < left.length; i++) {
    if (left[i].key !== right[i].key) return false
  }
  return true
}

// Follow Omarchy's active workspace marker, with a numeric fallback setting.
function workspaceIndicatorText(label, active, showActiveDot) {
  if (active && showActiveDot) return "\uDB85\uDCFB"
  return String(label)
}

// Persistent numeric slots followed by other open workspaces on this monitor.
// Named app workspaces are included; special scratchpads are not.
function workspacePreviewGroups(workspaces, windows, monitorName, maxIcons, slotIds) {
  var allWorkspaces = toArray(workspaces)
  var allWindows = toArray(windows)
  var limit = Math.max(1, Math.min(20, Math.floor(Number(maxIcons) || 4)))
  var groups = []
  var seen = {}
  var slots = toArray(slotIds)
  if (!slots.length) slots = [1, 2, 3, 4, 5]

  for (var s = 0; s < slots.length; s++) {
    var slotId = Number(slots[s])
    if (!Number.isInteger(slotId) || slotId < 1 || seen[slotId]) continue
    seen[slotId] = true
    groups.push({ id: slotId, name: String(slotId), label: localWorkspaceLabel(slotId), windows: [], overflow: 0 })
  }

  for (var i = 0; i < allWorkspaces.length; i++) {
    var workspace = allWorkspaces[i]
    if (!workspace) continue
    var name = String(workspace.name || "")
    if (!name || name.indexOf("special:") === 0) continue
    if (monitorName && workspace.monitorName !== monitorName) continue

    var open = []
    for (var j = 0; j < allWindows.length; j++) {
      var window = allWindows[j]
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
    var id = Number(workspace.id)
    var group = {
      id: id,
      name: name,
      label: id > 0 ? localWorkspaceLabel(id) : name,
      windows: open.slice(0, limit),
      overflow: Math.max(0, open.length - limit)
    }
    if (seen[id] && id > 0) {
      for (var k = 0; k < groups.length; k++) {
        if (groups[k].id === id) {
          groups[k] = group
          break
        }
      }
    } else if (open.length || id > 0) {
      groups.push(group)
    }
  }

  groups.sort(function(a, b) {
    if (a.id > 0 && b.id <= 0) return -1
    if (a.id <= 0 && b.id > 0) return 1
    return a.id > 0 && b.id > 0 ? a.id - b.id : a.name.localeCompare(b.name)
  })
  return groups
}

// In workspace mode, open apps already live inside their workspace pill.
function launcherSlots(pinned, running, windows, workspaceMode) {
  if (!workspaceMode) return toArray(pinned).concat(toArray(running))
  var records = toArray(pinned)
  var closed = []
  for (var i = 0; i < records.length; i++) {
    if (!windowsFor(records[i], windows).length) closed.push(records[i])
  }
  return closed
}

function workspaceMoves(records, windows, activeAddress) {
  var apps = toArray(records)
  var open = toArray(windows)
  var claimed = {}
  var moves = []
  for (var i = 0; i < apps.length; i++) {
    var target = workspaceTarget(apps[i])
    if (!target) continue
    var matched = windowsFor(apps[i], open)
    for (var j = 0; j < matched.length; j++) {
      var address = String(matched[j].address || "")
      if (!address || claimed[address]) continue
      claimed[address] = true
      var current = String(matched[j].workspace || "")
      if (current === target || current === target.substring(5)) continue
      moves.push({ address: address, workspace: target, follow: address === String(activeAddress || "") })
    }
  }
  return moves
}

// The caller supplies only authoritative complete snapshots. The first one
// is a baseline; later snapshots retain pending identities and retire closed
// addresses. Capture the rules at birth so edits cannot move existing windows.
function trackNewWindows(state, rules, windows, activeAddress) {
  var previous = state || { initialized: false, windows: {} }
  var next = { initialized: true, windows: {} }
  var open = toArray(windows)
  var moves = []
  for (var i = 0; i < open.length; i++) {
    var window = open[i]
    var address = String(window.address || "")
    if (!address) continue
    var tracked = previous.windows[address]
    if (!tracked) tracked = { done: !previous.initialized, rules: toArray(rules).slice() }
    if (!tracked.done) {
      var applicable = null
      for (var j = 0; j < tracked.rules.length; j++) {
        var rule = tracked.rules[j]
        if (workspaceTarget(rule) && windowMatches(rule, matcherFor(rule), window)) {
          applicable = rule
          break
        }
      }
      if (applicable) {
        moves = moves.concat(workspaceMoves([applicable], [window], activeAddress))
        tracked = { done: true, rules: [] }
      }
    }
    next.windows[address] = tracked
  }
  return { state: next, moves: moves }
}

// A close event may precede the next snapshot, and the compositor can reuse
// that address immediately. Retire it without waiting for an empty snapshot.
function forgetClosedWindow(state, address) {
  if (!state) return state
  var remaining = copyRecord(state.windows)
  delete remaining[String(address || "").replace(/^0x/i, "")]
  return { initialized: state.initialized, windows: remaining }
}

// Index of the window to focus. Without cycling that is always the first
// match; with cycling, a click while one of the app's windows is focused
// advances to the next one and wraps.
function nextWindowIndex(windows, activeAddress, cycle) {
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
function plausibleWindowClass(value) {
  var text = String(value || "")
  if (!text || text.length > 128) return false
  return /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(text)
}

// ------------------------------------------------------------------ editing

function hasDesktopId(records, desktopId) {
  var all = toArray(records)
  for (var i = 0; i < all.length; i++) {
    if (all[i] && all[i].desktopId === desktopId) return true
  }
  return false
}

// Explicit rules win over legacy pin workspaces, including custom match/exec
// records without a desktop entry. Both collections use the same matcher.
function effectiveWorkspaceRules(settings) {
  var explicit = normalizeApps(settings && settings.workspaceRules)
  var legacy = normalizeApps(settings && settings.apps)
  var out = explicit.slice()
  for (var i = 0; i < legacy.length; i++) {
    if (!legacy[i].workspace) continue
    var found = false
    for (var j = 0; j < explicit.length; j++) {
      if (explicit[j].key === legacy[i].key) { found = true; break }
    }
    if (!found) out.push(legacy[i])
  }
  return out
}

function copyRecord(value) {
  var copy = {}
  for (var key in value) copy[key] = value[key]
  return copy
}

function copySettings(value) {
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
    if (!record || !record.workspace) { pins.push(raw); continue }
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

function appConfiguration(settings, desktopId) {
  var rules = effectiveWorkspaceRules(settings)
  var workspace = ""
  for (var i = 0; i < rules.length; i++) {
    if (rules[i].desktopId === desktopId) { workspace = rules[i].workspace; break }
  }
  return { pinned: hasDesktopId(normalizeApps(settings && settings.apps), desktopId),
    ownWorkspace: !!workspace, workspace: workspace }
}

// Undefined controls mean preserve that state (CLI pin/workspace operations).
// A complete panel edit supplies both controls and yields one settings object.
function configureAppSettings(settings, desktopId, pinned, ownWorkspace, name, match) {
  if (!desktopId) return { error: "desktopId: expected a non-empty desktop entry id" }
  if (ownWorkspace === true) {
    var error = workspaceNameError(name)
    if (error) return { error: error }
  }
  var next = migrateWorkspaceSettings(settings)
  var existing = null
  var pins = []
  for (var i = 0; i < next.apps.length; i++) {
    var record = normalizeApp(next.apps[i], i)
    if (record && record.desktopId === desktopId) {
      existing = next.apps[i]
      if (pinned !== false) pins.push(existing)
    } else pins.push(next.apps[i])
  }
  var source = existing
  if (!source) {
    for (var r = 0; r < next.workspaceRules.length; r++) {
      var savedRule = normalizeApp(next.workspaceRules[r], r)
      if (savedRule && savedRule.desktopId === desktopId) { source = next.workspaceRules[r]; break }
    }
  }
  var app = source && typeof source === "object" ? copyRecord(source) : { desktopId: desktopId }
  delete app.workspace
  if (!source && match) app.match = match
  if (pinned === true && !existing) pins.push(Object.keys(app).length > 1 ? app : desktopId)
  next.apps = pins
  if (ownWorkspace !== undefined) {
    var rules = []
    var replaced = false
    for (var j = 0; j < next.workspaceRules.length; j++) {
      var rule = normalizeApp(next.workspaceRules[j], j)
      if (rule && rule.desktopId === desktopId) {
        if (ownWorkspace && !replaced) {
          var updated = copyRecord(next.workspaceRules[j])
          updated.workspace = normalizeWorkspaceName(name)
          rules.push(updated)
          replaced = true
        }
      } else rules.push(next.workspaceRules[j])
    }
    if (ownWorkspace && !replaced) {
      var newRule = copyRecord(app)
      newRule.workspace = normalizeWorkspaceName(name)
      rules.push(newRule)
    }
    next.workspaceRules = rules
  }
  return { settings: next }
}

// Back to the shape shell.json wants. Entries carrying nothing but a desktop
// id collapse to the bare string form, so hand-written configs stay readable
// when exported through the list command.
function serialize(records) {
  var all = toArray(records)
  var out = []
  for (var i = 0; i < all.length; i++) {
    var record = all[i]
    if (!record) continue
    var object = {}
    var decorated = false
    if (record.desktopId) object.desktopId = record.desktopId
    if (record.match) { object.match = record.match; decorated = true }
    if (record.exec) { object.exec = record.exec; decorated = true }
    if (record.icon) { object.icon = record.icon; decorated = true }
    if (record.label) { object.label = record.label; decorated = true }
    if (record.matchTitle) { object.matchTitle = true; decorated = true }
    if (record.workspace) { object.workspace = record.workspace; decorated = true }
    out.push(!decorated && record.desktopId ? record.desktopId : object)
  }
  return out
}

// Omarchy 4.5 assigns a persistent block of ten workspaces per monitor.
function monitorWorkspaceBlocks(text) {
  var blocks = { connectors: {}, identities: {} }
  var lines = String(text || "").split("\n")
  for (var i = 0; i < lines.length; i++) {
    var fields = lines[i].split("\t")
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
function monitorWorkspaceBlock(blocks, name, activeId, description, previousBlock) {
  var connectors = blocks.connectors || {}
  var identities = blocks.identities || {}
  if (connectors[name] !== undefined) return connectors[name]
  if (description && typeof identities[description] === "number") return identities[description]
  if (activeId > 0) return Math.floor((activeId - 1) / 10)
  return Number.isInteger(previousBlock) && previousBlock >= 0 ? previousBlock : 0
}

function monitorWorkspaceSlots(block, configuredSlots) {
  var slots = toArray(configuredSlots)
  if (!slots.length) slots = [1, 2, 3, 4, 5]
  return slots.filter(function(slot) {
    return Number.isInteger(Number(slot)) && Number(slot) >= 1 && Number(slot) <= 10
  }).map(function(slot) { return block * 10 + Number(slot) })
}

function localWorkspaceLabel(id) {
  var slot = (id - 1) % 10 + 1
  return slot === 10 ? "0" : String(slot)
}

function workspaceFocusExpression(group, block, monitorName) {
  if (group.id > 0 && Math.floor((group.id - 1) / 10) === block)
    return "o.workspaces.focus(" + ((group.id - 1) % 10 + 1) + ", " + luaQuoted(monitorName) + ")"
  var target = group.id > 0 ? String(group.id) : "name:" + group.name
  return "hl.dsp.focus({ workspace = " + luaQuoted(target) + " })"
}

// Reconcile stable keys without replacing delegates that remain visible.
function syncKeys(model, keys) {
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
