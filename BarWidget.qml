import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Hyprland
import Quickshell.Io
import qs.Commons
import qs.Ui
import "AppModel.js" as AppModel

// Workspace switcher and pinned application launcher for the Omarchy bar.
//
// Open windows appear inside workspace pills. Closed pins remain launchers;
// clicking one opens the app. With workspace pills disabled, pinned and open
// apps use the original icon strip and clicking a running app focuses it.
// Independent rules route newly opened windows to named workspaces.
//
// Pins are edited through the Omarchy Apps menu and stored in shell.json.
BarWidget {
  id: root
  moduleName: "io.github.joeyvigil.taskbar"

  // Prefer the host's launch and icon service when exposed. Omarchy 4.5 scopes
  // AppLibrary to menu plugins, so bar widgets also support the native CLI.
  readonly property var appLibrary: bar && bar.shell ? bar.shell.appLibrary : null

  NativeApps {
    id: nativeApps
    appLibrary: root.appLibrary
    onDesktopEntriesChanged: root.entrySerial++
    onLaunchRequested: function(command) {
      if (root.bar) root.bar.run(command.map(function(word) { return Util.shellQuote(word) }).join(" "))
    }
  }

  readonly property var workspaceRules: AppModel.effectiveWorkspaceRules(root.settings)
  property var windowRoutingState: null
  readonly property bool primary: root.bar && (typeof root.bar.moduleWidgets !== "function"
    || root.bar.moduleWidgets(root.moduleName)[0] === root)
  function peers() {
    return root.bar && typeof root.bar.moduleWidgets === "function"
      ? root.bar.moduleWidgets(root.moduleName) : [root]
  }
  onPrimaryChanged: {
    root.windowRoutingState = null
    if (!root.primary) {
      iconScan.refreshPending = false
      iconScan.running = false
    }
    Qt.callLater(root.shareIconIndex)
  }

  ListModel { id: workspaceModel }
  ListModel { id: launcherModel }
  onWorkspaceGroupsChanged: AppModel.syncKeys(workspaceModel, root.workspaceGroups.map(function(group) { return String(group.id) }))
  onDisplaySlotsChanged: AppModel.syncKeys(launcherModel, root.displaySlots.map(function(record) { return record.key }))
  function workspaceGroup(key) {
    for (var i = 0; i < root.workspaceGroups.length; i++)
      if (String(root.workspaceGroups[i].id) === key) return root.workspaceGroups[i]
    return null
  }
  function launcherRecord(key) {
    for (var i = 0; i < root.displaySlots.length; i++)
      if (root.displaySlots[i].key === key) return root.displaySlots[i]
    return null
  }

  readonly property var pinned: AppModel.normalizeApps(root.setting("apps", []))
  readonly property int iconSize: Math.max(8, root.setting("iconSize", 17))
  readonly property int gap: Math.max(0, root.setting("spacing", 2))
  readonly property bool runningIndicator: root.setting("runningIndicator", true) === true
  readonly property bool dimWhenClosed: root.setting("dimWhenClosed", true) === true
  readonly property bool cycleWindows: root.setting("cycleWindows", true) === true
  readonly property bool showRunningApps: root.setting("showRunningApps", true) === true
  readonly property bool showWorkspaceApps: root.setting("showWorkspaceApps", true) === true
  readonly property bool workspaceActiveDot: root.setting("workspaceActiveDot", true) === true
  readonly property int workspaceMaxIcons: Math.max(1, Math.min(20, Number(root.setting("workspaceMaxIcons", 4)) || 4))
  readonly property int workspaceIconSize: Math.max(8,
    Math.min(root.barSize - Style.space(6), root.boundedSetting("workspaceIconSize", 16, 8, 24)))
  readonly property int workspaceGroupGap: root.boundedSetting("workspaceGroupGap", 5, 0, 24)
  readonly property int workspacePillPadding: root.boundedSetting("workspacePillPadding", 8, 0, 24)
  readonly property int workspaceLabelGap: root.boundedSetting("workspaceLabelGap", 7, 0, 24)
  readonly property int workspaceIconGap: root.boundedSetting("workspaceIconGap", 5, 0, 24)
  readonly property int workspacePillRadius: root.boundedSetting("workspacePillRadius", 9, 0, 24)
  readonly property real workspaceActiveOpacity: root.boundedSetting("workspaceActiveOpacity", 0.26, 0, 1)
  readonly property real workspaceOccupiedOpacity: root.boundedSetting("workspaceOccupiedOpacity", 0.10, 0, 1)
  property var monitorBlocks: ({})
  property var knownWorkspaceBlocks: ({})
  property int workspaceBlock: 0
  onMonitorBlocksChanged: root.refreshWorkspaceBlock()
  onScreenDescriptionChanged: root.refreshWorkspaceBlock()
  onScreenActiveWorkspaceIdChanged: root.refreshWorkspaceBlock()

  function refreshWorkspaceBlock() {
    if (!root.screenName) return
    var block = AppModel.monitorWorkspaceBlock(root.monitorBlocks, root.screenName,
      root.screenActiveWorkspaceId, root.screenDescription, root.knownWorkspaceBlocks[root.screenName])
    root.knownWorkspaceBlocks[root.screenName] = block
    root.workspaceBlock = block
  }
  readonly property var workspaceSlotsByMonitor: root.setting("workspaceSlotsByMonitor", {})
  readonly property var workspaceSlotIds: AppModel.monitorWorkspaceSlots(
    root.workspaceBlock, root.workspaceSlotsByMonitor[root.screenName])

  FileView {
    path: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state") + "/omarchy/monitor-workspaces"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.monitorBlocks = AppModel.monitorWorkspaceBlocks(text())
    onLoadFailed: root.monitorBlocks = ({})
  }

  function boundedSetting(key, fallback, minimum, maximum) {
    var value = Number(root.setting(key, fallback))
    return isFinite(value) ? Math.max(minimum, Math.min(maximum, value)) : fallback
  }

  // Open apps that nothing pinned claims. These appear in the classic strip
  // and supply icon metadata to workspace pills.
  //
  // Two guards, cheapest first. Every window event reaches here, and the
  // continuous windowtitle ones can change neither which apps are open nor
  // which are claimed, so a fingerprint of the windows is compared before any
  // matching happens. Past that, the list is still only *reassigned* when the
  // set really moved, because handing the Repeater a fresh array tears down
  // and rebuilds every icon.
  property var unpinnedApps: []

  // Deliberately not "": that is the real fingerprint of an empty window list.
  readonly property string noFingerprint: "\u0000"
  property string lastFingerprint: root.noFingerprint

  function refreshUnpinned() {
    if (!root.showRunningApps) {
      if (root.unpinnedApps.length > 0) root.unpinnedApps = []
      return
    }

    var fingerprint = AppModel.windowFingerprint(root.windows,
      AppModel.anyMatchTitle(root.pinned))
    if (fingerprint === root.lastFingerprint) return
    root.lastFingerprint = fingerprint

    var next = AppModel.unpinnedRecords(root.pinned, root.windows)
    if (AppModel.sameKeys(next, root.unpinnedApps)) return
    root.unpinnedApps = next
  }

  // Tracks `windows` rather than `windowSerial`: a shell restart repopulates
  // the toplevel list without Hyprland emitting any event, so a serial-only
  // trigger leaves the strip empty until the user happens to open or close
  // something. `windows` re-evaluates on both.
  onWindowsChanged: {
    root.refreshUnpinned()
    root.refreshDisplaySlots(false)
    workspacePreviewTimer.restart()
  }
  // Editing the pins changes what counts as unclaimed even when not a single
  // window moved, so the fingerprint has to be dropped rather than compared.
  onPinnedChanged: {
    root.forgetFingerprint()
    root.refreshDisplaySlots(true)
  }
  onShowRunningAppsChanged: root.forgetFingerprint()
  onShowWorkspaceAppsChanged: {
    root.refreshDisplaySlots(true)
    workspacePreviewTimer.restart()
  }
  onUnpinnedAppsChanged: root.refreshDisplaySlots(false)
  onWorkspaceMaxIconsChanged: workspacePreviewTimer.restart()
  onWorkspaceSlotIdsChanged: workspacePreviewTimer.restart()
  onScreenNameChanged: {
    root.refreshWorkspaceBlock()
    workspacePreviewTimer.restart()
  }
  Component.onCompleted: {
    root.refreshWorkspaceBlock()
    Qt.callLater(root.shareIconIndex)
    root.refreshUnpinned()
    root.refreshDisplaySlots(true)
    workspacePreviewTimer.restart()
  }

  function forgetFingerprint() {
    root.lastFingerprint = root.noFingerprint
    root.refreshUnpinned()
  }

  // One model for both kinds: the slot delegate, handlePress, launch and focus
  // are all written against a record and neither needs to know the difference.
  readonly property var slots: root.pinned.concat(root.unpinnedApps)
  property var displaySlots: []

  function refreshDisplaySlots(force) {
    var next = AppModel.launcherSlots(root.pinned, root.unpinnedApps,
      root.windows, root.showWorkspaceApps)
    if (!force && AppModel.sameKeys(next, root.displaySlots)) return
    root.displaySlots = next
  }

  readonly property int slotSize: root.iconSize + Style.spaceReal(9)

  // Hyprland's toplevel objects notify on their own properties, but a list of
  // them does not re-emit when a member's class or title changes. Bumping a
  // serial on every window event gives the descriptor binding something to
  // depend on.
  property int windowSerial: 0
  property int entrySerial: 0

  readonly property string activeAddress: Hyprland.activeToplevel
    ? String(Hyprland.activeToplevel.address || "") : ""

  // Flatten live toplevels into the plain descriptors AppModel matches against.
  function windowDescriptors() {
    var serial = root.windowSerial // binding dependency, see above
    var out = []
    var values = Hyprland.toplevels ? Hyprland.toplevels.values : []
    for (var i = 0; i < values.length; i++) {
      var toplevel = values[i]
      if (!toplevel) continue
      var ipc = toplevel.lastIpcObject || {}
      out.push({
        address: String(toplevel.address || ""),
        appId: toplevel.wayland ? String(toplevel.wayland.appId || "") : "",
        cls: String(ipc["class"] || ""),
        title: String(toplevel.title || ""),
        workspace: toplevel.workspace ? String(toplevel.workspace.name || "") : "",
        toplevel: toplevel
      })
    }
    return nativeApps.resolveWindows(out)
  }

  readonly property var windows: root.windowDescriptors()

  readonly property string screenName: {
    var hostWindow = root.QsWindow ? root.QsWindow.window : null
    return hostWindow && hostWindow.screen ? String(hostWindow.screen.name || "") : ""
  }
  readonly property var screenMonitor: {
    var monitors = Hyprland.monitors ? Hyprland.monitors.values : []
    for (var i = 0; i < monitors.length; i++) {
      var monitor = monitors[i]
      if (!monitor || String(monitor.name || "") !== root.screenName) continue
      return monitor
    }
    return null
  }
  readonly property string screenDescription: root.screenMonitor
    ? String(root.screenMonitor.description || root.screenMonitor.name || "") : ""
  readonly property int screenActiveWorkspaceId: root.screenMonitor
    ? root.screenMonitor.activeWorkspace ? root.screenMonitor.activeWorkspace.id : 0
    : Hyprland.focusedWorkspace ? Hyprland.focusedWorkspace.id : 0

  function workspaceDescriptors() {
    var all = Hyprland.workspaces ? Hyprland.workspaces.values : []
    var out = []
    for (var i = 0; i < all.length; i++) {
      var workspace = all[i]
      if (!workspace) continue
      out.push({
        id: workspace.id,
        name: String(workspace.name || ""),
        monitorName: workspace.monitor ? String(workspace.monitor.name || "") : ""
      })
    }
    return out
  }

  property var workspaceGroups: []
  property string workspaceGroupSignature: "\u0000"

  function refreshWorkspaceGroups() {
    var next = root.showWorkspaceApps
      ? AppModel.workspacePreviewGroups(root.workspaceDescriptors(), root.windows,
        root.screenName, root.workspaceMaxIcons, root.workspaceSlotIds) : []
    // Toplevel title notifications are frequent. Reassigning an equivalent
    // array makes Repeater destroy and rebuild every pill and image, and can
    // collide with geometry updates while the shell handles Hyprland events.
    var parts = []
    for (var i = 0; i < next.length; i++) {
      var group = next[i]
      var windows = []
      for (var j = 0; j < group.windows.length; j++) {
        var window = group.windows[j]
        windows.push(String(window.address || "") + ":" + String(window.desktopId || window.appId || window.cls || ""))
      }
      parts.push(group.id + ":" + group.name + ":" + windows.join(",") + ":" + group.overflow)
    }
    var signature = parts.join("|")
    if (signature === root.workspaceGroupSignature) return
    root.workspaceGroupSignature = signature
    // Keep unchanged window arrays stable so inner icon delegates survive too.
    for (var k = 0; k < next.length; k++) {
      var previous = root.workspaceGroup(String(next[k].id))
      if (previous && JSON.stringify(previous) === JSON.stringify(next[k])) next[k] = previous
    }
    root.workspaceGroups = next
  }

  function workspaceIconInfo(window) {
    var record = null
    for (var i = 0; i < root.slots.length; i++) {
      var candidate = root.slots[i]
      if (AppModel.windowsFor(candidate, [window]).length > 0) {
        record = candidate
        break
      }
    }
    var id = record ? record.desktopId : String(window.desktopId || window.appId || window.cls || "")
    var entry = root.entryById(id)
    var icon = record && record.icon ? record.icon
      : entry && entry.icon ? String(entry.icon) : id
    var label = record ? root.labelFor(record)
      : entry && entry.name ? String(entry.name) : id
    return { source: root.iconSource(icon), label: label || "App" }
  }

  function focusWorkspace(group) {
    if (!root.bar || !group) return
    Hyprland.dispatch(AppModel.workspaceFocusExpression(group, root.workspaceBlock, root.screenName))
  }

  function entryById(desktopId) {
    var serial = root.entrySerial // binding dependency
    var id = String(desktopId || "")
    if (!id) return null
    try {
      var exact = DesktopEntries.byId(id)
      if (exact) return exact
    } catch (e) { }
    // heuristicLookup answers with *some* application rather than nothing, so
    // before the entry index is warm it will hand back an unrelated app and we
    // would paint its icon and name onto this slot. Keep the lookup — it is
    // what resolves "firefox" to org.mozilla.firefox — but only accept a
    // result whose id is actually related to the one asked for.
    try {
      var guess = DesktopEntries.heuristicLookup(id)
      if (guess && root.idsRelated(id, String(guess.id || ""))) return guess
    } catch (e) { }
    return null
  }

  function idsRelated(wanted, found) {
    if (!wanted || !found) return false
    var a = wanted.toLowerCase()
    var b = found.toLowerCase()
    return a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1
  }

  function desktopEntry(record) {
    return root.entryById(record ? record.desktopId : "")
  }

  function iconSource(name) {
    // AppLibrary resolves icons best, but since Omarchy 4.0.3 the shell facade
    // only hands it to plugins declaring kind "menu" (shell.qml,
    // manifestHasKind), so a bar widget has to resolve them itself.
    if (root.appLibrary) return root.appLibrary.iconSource(name)

    var value = String(name || "")
    if (!value) return ""
    if (value.indexOf("file://") === 0 || value.indexOf("image://") === 0) return value
    if (value.charAt(0) === "/") return Util.fileUrl(value)

    // Prefer the on-disk index. A themed lookup resolves nothing at all when
    // the configured icon theme is not installed, which is a state a user can
    // easily be in without knowing, and it also resolves an app name like
    // "zoom" to an unrelated action icon. This is the same trade AppLibrary
    // makes, for the same reasons.
    var indexed = root.iconIndex[value]
    if (indexed) {
      var url = Util.fileUrl(indexed)
      if (indexed.indexOf(root.userIconsPath) === 0 && root.iconThemeRevision !== "")
        return url + "?theme=" + root.iconThemeRevision
      return url
    }

    // Themed lookup last, with the existence check so a miss returns "" and
    // the delegate falls back to its letter tile rather than a broken image.
    return Quickshell.iconPath(value, true)
  }

  // Icon name -> absolute path, scanned from the XDG icon directories.
  //
  // Built a line at a time as the scan streams, so the whole listing is never
  // held in memory at once, and capped so a pathological icon tree cannot grow
  // it without bound. Published only when the scan ends, so the visible index
  // never contains a half-finished scan.
  property var iconIndex: ({})
  property var pendingIcons: null
  property int pendingCount: 0
  property string iconThemeRevision: ""
  readonly property string home: Quickshell.env("HOME")
  readonly property string userIconsPath: (Quickshell.env("XDG_DATA_HOME") || root.home + "/.local/share") + "/icons/"

  readonly property int iconIndexLimit: 20000

  function indexIconLine(path) {
    if (root.pendingCount >= root.iconIndexLimit) return
    var value = String(path || "").trim()
    if (!value) return
    var slash = value.lastIndexOf("/")
    var file = slash >= 0 ? value.slice(slash + 1) : value
    var dot = file.lastIndexOf(".")
    var name = dot > 0 ? file.slice(0, dot) : file
    if (!name) return

    if (!root.pendingIcons) root.pendingIcons = ({})
    // First hit wins, and the scan emits svg before png, so scalable icons
    // take precedence over bitmaps.
    if (root.pendingIcons[name] !== undefined) return
    root.pendingIcons[name] = value
    root.pendingCount++
  }

  function shareIconIndex() {
    var peers = root.peers()
    if (!peers.length) return
    var owner = peers[0]
    for (var i = 1; i < peers.length; i++) {
      peers[i].iconIndex = owner.iconIndex
      peers[i].iconThemeRevision = owner.iconThemeRevision
    }
  }

  function finishIconScan() {
    // An empty result means the scan was killed by its deadline or found
    // nothing. Keep whatever the previous scan produced rather than blanking
    // every icon on a transient failure.
    if (root.primary && root.pendingCount > 0) {
      root.iconIndex = root.pendingIcons
      root.shareIconIndex()
    }
    root.pendingIcons = null
    root.pendingCount = 0
  }

  function labelFor(record) {
    if (record && record.label) return record.label
    var entry = root.desktopEntry(record)
    if (entry && entry.name) return String(entry.name)
    return String(record && record.desktopId || "")
  }

  // ------------------------------------------------------------- launch/focus

  // The shell one-liner that focuses `descriptor` while holding the pointer
  // still. Split out from focusWindow so it can be inspected directly.
  function focusCommand(descriptor) {
    // Quickshell reports the address bare ("55bd…"); Hyprland's dispatcher
    // wants it prefixed. A bad address is only a warning there, exit 0, so
    // getting this wrong fails silently rather than reaching the fallback.
    var hex = String(descriptor.address || "")
    var target = "address:" + (hex.indexOf("0x") === 0 ? hex : "0x" + hex)
    var focusLua = 'hl.dsp.focus({ window = "' + target + '" })'
    return "p=$(hyprctl cursorpos 2>/dev/null | tr -d ' '); "
      // Hyprland's Lua parser rejects the legacy string form and exits 7,
      // which is what selects the fallback on older, non-Lua configs.
      + "hyprctl dispatch " + Util.shellQuote(focusLua) + " >/dev/null 2>&1 || "
      + "hyprctl dispatch focuswindow " + Util.shellQuote(target) + " >/dev/null 2>&1; "
      + 'case "$p" in *,*) hyprctl dispatch '
      + '"hl.dsp.cursor.move({ x = ${p%%,*}, y = ${p#*,} })" >/dev/null 2>&1 ;; esac'
  }

  function focusWindow(descriptor) {
    if (!descriptor) return
    var toplevel = descriptor.toplevel

    // Focusing warps the pointer to the centre of the target window, because
    // Hyprland's cursor:no_warps defaults to false. That drags the pointer off
    // the icon, so a second click lands on the window instead of the taskbar
    // and cycling through an app's windows can never get past the first one.
    //
    // So capture the pointer, focus, and put the pointer back — all in one
    // shell invocation. hyprctl dispatch returns only once the compositor has
    // processed it, so the restore cannot race the warp. Landing the pointer
    // back on the bar does not steal focus: it is a layer surface, and
    // follow_mouse only refocuses when the pointer is over a window.
    if (descriptor.address && root.bar && typeof root.bar.run === "function") {
      root.bar.run(root.focusCommand(descriptor))
      return
    }

    // No way to run commands: fall back to the compositor's own
    // foreign-toplevel activation, which switches workspace but warps.
    if (toplevel && toplevel.wayland && typeof toplevel.wayland.activate === "function") {
      toplevel.wayland.activate()
    }
  }

  function launch(record) {
    if (!record) return
    if (record.exec) {
      if (root.bar) root.bar.run(record.exec)
      return
    }
    if (!record.desktopId) return

    // A running-app record carries the window's own class, which is often but
    // not always a desktop entry id, so resolve it to a real entry before
    // launching. Stored pins are left alone deliberately: entryById falls back
    // to a heuristic lookup that accepts substrings in both directions, and
    // letting that rewrite an id the user chose is the substitution bc1459d
    // was written to close.
    var launchId = record.desktopId
    if (record.unpinned) {
      var entry = root.desktopEntry(record)
      if (entry && entry.id) launchId = String(entry.id)
    }

    nativeApps.launch(DesktopEntries.byId(launchId), launchId, root.labelFor(record))
  }

  function handlePress(record, button) {
    if (button === Qt.MiddleButton) {
      root.launch(record)
      return
    }
    if (button === Qt.RightButton) {
      // The Apps menu owns pinning; right-clicking a running icon opens a new instance.
      root.launch(record)
      return
    }
    var matched = AppModel.windowsFor(record, root.windows)
    if (matched.length === 0) {
      root.launch(record)
      return
    }
    var index = AppModel.nextWindowIndex(matched, root.activeAddress, root.cycleWindows)
    root.focusWindow(matched[index])
  }

  // ----------------------------------------------------------------- editing

  function layoutEntryIn(config) {
    var layout = config && config.bar ? config.bar.layout : null
    if (!layout) return null
    var sections = ["left", "center", "right"]
    for (var s = 0; s < sections.length; s++) {
      var list = layout[sections[s]]
      if (!Array.isArray(list)) continue
      for (var i = 0; i < list.length; i++) {
        var entry = list[i]
        if (entry && Util.canonicalWidgetId(String(entry.id || "")) === root.moduleName) return entry
      }
    }
    return null
  }

  // Merge the current entry and persist pin/rule edits together. Never base an
  // edit on normalized display records, which discard custom configuration.
  // Omarchy 4.0.3 capability-scopes mutateShellConfig to kind "bar", but lets
  // bar widgets write their own entry through updateEntryInline. Read injected
  // settings at write time; each edit completes inside one input event.
  function mutateSettings(operation) {
    var host = root.bar ? root.bar.shell : null
    if (!host) return false
    if (typeof host.updateEntryInline === "function") {
      var next = operation(root.settings || {})
      if (next && JSON.stringify(next) === JSON.stringify(AppModel.copySettings(root.settings || {}))) return true
      return next ? host.updateEntryInline(root.moduleName, next) === true : false
    }
    // Preserve the ungated mutation path for pre-4.0.3 hosts.
    if (typeof host.mutateShellConfig !== "function") return false
    var edited = false
    var saved = host.mutateShellConfig(function(config) {
      var entry = root.layoutEntryIn(config)
      if (!entry) return
      var next = operation(entry)
      if (!next) return
      for (var key in next) entry[key] = next[key]
      edited = true
    })
    return saved === true && edited
  }

  function configureApp(desktopId, pinned, ownWorkspace, name) {
    var error = "save failed"
    var saved = root.mutateSettings(function(stored) {
      var result = AppModel.configureAppSettings(stored, desktopId, pinned,
        ownWorkspace, name, root.smartMatch(desktopId))
      if (result.error) { error = result.error; return null }
      return result.settings
    })
    return saved ? "ok" : error
  }

  // Best-effort window-class match for a newly pinned app, so the running
  // indicator works without the user ever learning what a window class is.
  // Returns "" when the id-derived default already covers the app.
  function smartMatch(desktopId) {
    var entry = root.entryById(desktopId)
    if (!entry) return ""

    var startupClass = String(entry.startupClass || "")
    if (startupClass && AppModel.plausibleWindowClass(startupClass)) {
      if (AppModel.defaultCovers(desktopId, startupClass)) return ""
      return "^" + AppModel.escapeRegex(startupClass) + "$"
    }

    var webapp = AppModel.webappPattern(String(entry.execString || ""))
    if (webapp) {
      // The pattern is a regex, so probe it against the class it describes.
      var probe = webapp.replace(/\\/g, "")
      if (AppModel.defaultCovers(desktopId, probe)) return ""
      return webapp
    }
    return ""
  }

  function pinApp(desktopId) {
    if (!desktopId) return "no id"
    if (AppModel.hasDesktopId(root.pinned, desktopId)) return "already pinned"
    return root.configureApp(desktopId, true, undefined, "")
  }

  function unpinApp(desktopId) {
    if (!AppModel.hasDesktopId(root.pinned, desktopId)) return "not pinned"
    return root.configureApp(desktopId, false, undefined, "")
  }

  function toggleApp(desktopId) {
    var pinned = !AppModel.hasDesktopId(root.pinned, desktopId)
    var result = root.configureApp(desktopId, pinned, undefined, "")
    return result === "ok" ? (pinned ? "pinned" : "unpinned") : result
  }

  implicitWidth: layout.implicitWidth
  implicitHeight: layout.implicitHeight

  FileView {
    // Omarchy 4.6 redraws icons in place. A different link revision means
    // paths changed too, so only then does an existing index need a rescan.
    path: root.primary ? root.home + "/.local/state/omarchy/current/icons.revision" : ""
    watchChanges: true
    preload: true
    printErrors: false
    property var linksRevision: null
    onPathChanged: linksRevision = null
    onFileChanged: reload()
    onLoadFailed: updateRevisions("")
    onLoaded: updateRevisions(text())
    function updateRevisions(contents) {
      if (!root.primary) return
      var revisions = contents.trim().split(/\s+/)
      var drawRevision = /^\d+$/.test(revisions[0]) ? revisions[0] : ""
      // A missing revision on 4.5 still starts the index. Ignore empty
      // reads after startup while a writer is replacing the revision.
      if (!drawRevision && linksRevision !== null) return
      var nextLinks = revisions[1] || ""
      if (linksRevision !== null && drawRevision === root.iconThemeRevision && nextLinks === linksRevision) return
      var refreshIndex = nextLinks === "" || nextLinks !== linksRevision
      linksRevision = nextLinks
      root.iconThemeRevision = drawRevision
      root.shareIconIndex()
      if (refreshIndex) iconScan.refresh()
    }
  }

  // App and device icons across the XDG icon dirs plus /usr/share/pixmaps.
  // Some entries use a device icon (a printer, say) rather than an app icon,
  // so both contexts are indexed. svg before png so the parser, which keeps
  // the first hit per name, prefers scalable icons.
  //
  // This runs in a long-lived shell process against directories a user can
  // point anywhere, so it is bounded on every axis: `timeout` ends a scan that
  // stalls on a slow or unresponsive mount, `-maxdepth` stops an unbounded
  // walk, awk drops the size variants of a name it has already seen (~6x fewer
  // lines on a machine with Papirus installed), `head` caps what can reach us
  // at all, and SplitParser hands over one line at a time so the listing is
  // never accumulated in memory.
  Process {
    id: iconScan
    property bool refreshPending: false
    function refresh() {
      if (running) refreshPending = true
      else running = true
    }
    command: ["bash", "-c",
      'dirs=("$HOME/.icons" "${XDG_DATA_HOME:-$HOME/.local/share}/icons");'
      + ' IFS=":" read -ra data_dirs <<< "${XDG_DATA_DIRS:-/usr/local/share:/usr/share}";'
      + ' for d in "${data_dirs[@]}"; do [[ -n $d ]] && dirs+=("$d/icons"); done;'
      + ' { for ext in svg png; do'
      + '     for base in "${dirs[@]}"; do'
      + '       [ -d "$base" ] && timeout 10 find "$base" -maxdepth 6 \\( -path "*/apps/*" -o -path "*/devices/*" \\) -name "*.$ext" 2>/dev/null;'
      + '     done;'
      + '     timeout 5 find /usr/share/pixmaps -maxdepth 1 -name "*.$ext" 2>/dev/null;'
      + '   done; }'
      + ' | awk -F/ \'!seen[$NF]++\' | head -n 20000']
    stdout: SplitParser {
      splitMarker: "\n"
      onRead: function(line) { root.indexIconLine(line) }
    }
    onExited: {
      root.finishIconScan()
      var refreshAgain = root.primary && refreshPending
      refreshPending = false
      if (refreshAgain) running = true
    }
  }

  HyprlandConnection {
    id: connection
    eventSocketPath: Hyprland.eventSocketPath
    monitoringEnabled: root.primary
    routingEnabled: root.primary && root.workspaceRules.length > 0
    onRoutingEnabledChanged: root.windowRoutingState = null
    onSnapshotRead: function(snapshot) {
      if (!root.bar) return
      var peers = typeof root.bar.moduleWidgets === "function"
        ? root.bar.moduleWidgets(root.moduleName) : [root]
      var result = AppModel.trackNewWindows(root.windowRoutingState,
        root.workspaceRules, nativeApps.resolveWindows(snapshot.windows), snapshot.activeAddress)
      root.windowRoutingState = result.state
      if (peers.length > 0 && peers[0] !== root) return
      for (var i = 0; i < result.moves.length; i++) {
        var dispatcher = AppModel.workspaceDispatcher(result.moves[i])
        if (dispatcher) Hyprland.dispatch(dispatcher)
      }
    }
  }

  Timer {
    id: workspacePreviewTimer
    interval: 40
    repeat: false
    onTriggered: root.refreshWorkspaceGroups()
  }

  IpcHandler {
    target: "io.github.joeyvigil.taskbar"

    function pin(desktopId: string): string { return root.pinApp(desktopId) }
    function unpin(desktopId: string): string { return root.unpinApp(desktopId) }
    function workspace(desktopId: string, name: string): string {
      return root.configureApp(desktopId, undefined, name !== "--clear", name)
    }
    function configure(desktopId: string, pinned: bool, ownWorkspace: bool, name: string): string {
      return root.configureApp(desktopId, pinned, ownWorkspace, name)
    }
    function appState(desktopId: string): string {
      var state = AppModel.appConfiguration(root.settings, desktopId)
      state.showAppSettingsButton = root.setting("showAppSettingsButton", true) === true
      return JSON.stringify(state)
    }
    function list(): string { return JSON.stringify(AppModel.serialize(root.pinned)) }
    function state(): string {
      var peers = root.bar && typeof root.bar.moduleWidgets === "function"
        ? root.bar.moduleWidgets(root.moduleName) : [root]
      var views = []
      for (var i = 0; i < peers.length; i++) {
        var peer = peers[i]
        var groups = []
        for (var j = 0; j < peer.workspaceGroups.length; j++) {
          var group = peer.workspaceGroups[j]
          groups.push({ id: group.id, name: group.name, label: group.label,
            indicator: AppModel.workspaceIndicatorText(group.label,
              group.id === peer.screenActiveWorkspaceId, peer.workspaceActiveDot),
            addresses: group.windows.map(function(window) { return window.address }) })
        }
        views.push({ screen: peer.screenName, activeWorkspace: peer.screenActiveWorkspaceId,
          groups: groups })
      }
      return JSON.stringify({ source: "events", connectionFailed: connection.connectionFailed,
        screen: root.screenName, activeWorkspace: root.screenActiveWorkspaceId,
        activeAddress: root.activeAddress, windows: root.windows.length,
        routingReady: !!(root.windowRoutingState && root.windowRoutingState.initialized),
        workspaceViews: views })
    }
    function toggle(desktopId: string): string { return root.toggleApp(desktopId) }
  }

  Connections {
    target: Hyprland
    function onRawEvent(event) {
      connection.noteEvent(event.name, event.data)
      // openwindow, closewindow, movewindow, windowtitle, activewindow[v2].
      var name = String(event.name || "")
      if (name === "closewindow")
        root.windowRoutingState = AppModel.forgetClosedWindow(root.windowRoutingState, event.data)
      if (name.indexOf("window") !== -1) root.windowSerial++
      if (name === "moveworkspacev2" || name === "changeworkspaceid"
          || (name === "workspacev2" && Hyprland.focusedMonitor && Hyprland.focusedMonitor.name === root.screenName)) {
        Hyprland.refreshMonitors()
        Hyprland.refreshWorkspaces()
      }
      if (name.indexOf("workspace") !== -1) workspacePreviewTimer.restart()
    }
  }

  Connections {
    target: root.appLibrary
    ignoreUnknownSignals: true
    function onAppsChanged() { root.entrySerial++ }
  }

  GridLayout {
    id: layout
    anchors.fill: parent
    columns: root.vertical ? 1 : Math.max(1, root.workspaceGroups.length + root.displaySlots.length)
    columnSpacing: root.vertical ? 0 : root.showWorkspaceApps ? Style.space(root.workspaceGroupGap) : root.gap
    rowSpacing: root.vertical ? root.showWorkspaceApps ? Style.space(root.workspaceGroupGap) : root.gap : 0

    Repeater {
      model: workspaceModel

      Rectangle {
        id: workspacePill
        required property string itemKey
        readonly property var group: root.workspaceGroup(itemKey) || ({ id: 0, windows: [], overflow: 0, label: "" })
        readonly property color foreground: root.bar ? root.bar.barForeground : "white"
        readonly property bool active: root.screenActiveWorkspaceId === group.id
        readonly property bool occupied: group.windows.length > 0

        implicitWidth: occupied
          ? root.vertical ? root.barSize - Style.space(4)
            : Math.max(root.barSize - Style.space(4),
              workspaceContents.implicitWidth + Style.space(root.workspacePillPadding) * 2)
          : root.vertical ? root.barSize : Style.space(20)
        implicitHeight: occupied
          ? root.vertical ? workspaceContents.implicitHeight + Style.space(root.workspacePillPadding) * 2
            : root.barSize - Style.space(4)
          : root.barSize
        radius: Math.min(root.workspacePillRadius, Math.min(width, height) / 2)
        color: occupied
          ? Qt.rgba(foreground.r, foreground.g, foreground.b,
            active ? root.workspaceActiveOpacity : root.workspaceOccupiedOpacity)
          : "transparent"

        WidgetButton {
          visible: !workspacePill.occupied
          bar: root.bar
          text: AppModel.workspaceIndicatorText(workspacePill.group.label,
            workspacePill.active, root.workspaceActiveDot)
          opacity: workspacePill.active ? 1 : 0.5
          horizontalMargin: 6
          verticalPadding: 6
          fixedWidth: workspacePill.width
          fixedHeight: workspacePill.height
          onPressed: function(button) {
            if (button === Qt.LeftButton) root.focusWorkspace(workspacePill.group)
          }
        }

        GridLayout {
          id: workspaceContents
          anchors.centerIn: parent
          columns: root.vertical ? 1 : 2
          columnSpacing: Style.space(root.workspaceLabelGap)
          rowSpacing: Style.space(root.workspaceLabelGap)
          visible: workspacePill.occupied

          Text {
            visible: workspacePill.group.id > 0
            text: AppModel.workspaceIndicatorText(workspacePill.group.label,
              workspacePill.active, root.workspaceActiveDot)
            Layout.minimumWidth: root.workspaceIconSize
            Layout.preferredWidth: root.workspaceIconSize
            Layout.maximumWidth: root.workspaceIconSize
            Layout.minimumHeight: root.workspaceIconSize
            Layout.preferredHeight: root.workspaceIconSize
            Layout.maximumHeight: root.workspaceIconSize
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            color: workspacePill.foreground
            opacity: workspacePill.active ? 1 : workspacePill.occupied ? 0.8 : 0.55
            font.family: Style.font.family
            font.pixelSize: Style.font.bodySmall
            font.bold: workspacePill.active
            renderType: Text.NativeRendering
          }

          GridLayout {
            columns: root.vertical ? 1 : Math.max(1,
              workspacePill.group.windows.length + (workspacePill.group.overflow > 0 ? 1 : 0))
            columnSpacing: Style.space(root.workspaceIconGap)
            rowSpacing: Style.space(root.workspaceIconGap)

            Repeater {
              model: workspacePill.group.windows

              Item {
                id: workspaceApp
                required property var modelData
                readonly property var info: root.workspaceIconInfo(modelData)
                implicitWidth: root.workspaceIconSize
                implicitHeight: root.workspaceIconSize

                Image {
                  id: workspaceImage
                  anchors.centerIn: parent
                  width: root.workspaceIconSize
                  height: root.workspaceIconSize
                  sourceSize.width: root.workspaceIconSize * 3
                  sourceSize.height: root.workspaceIconSize * 3
                  source: workspaceApp.info.source
                  fillMode: Image.PreserveAspectFit
                  asynchronous: true
                  smooth: true
                  visible: status === Image.Ready
                }

                Text {
                  anchors.centerIn: parent
                  text: AppModel.fallbackInitial(workspaceApp.info.label)
                  color: workspacePill.foreground
                  font.pixelSize: root.workspaceIconSize
                  visible: workspaceImage.status !== Image.Ready
                }
              }
            }

            Text {
              visible: workspacePill.group.overflow > 0
              text: "+" + workspacePill.group.overflow
              color: workspacePill.foreground
              font.pixelSize: Style.font.bodySmall
            }
          }
        }

        MouseArea {
          anchors.fill: parent
          visible: workspacePill.occupied
          acceptedButtons: Qt.LeftButton
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: root.focusWorkspace(workspacePill.group)
        }
      }
    }

    Repeater {
      model: launcherModel

      WidgetButton {
        id: slot
        required property string itemKey
        readonly property var modelData: root.launcherRecord(itemKey) || ({})

        readonly property var matched: AppModel.windowsFor(modelData, root.windows)
        readonly property bool running: matched.length > 0
        readonly property bool focused: {
          if (!running || root.activeAddress === "") return false
          for (var i = 0; i < matched.length; i++) {
            if (matched[i].address === root.activeAddress) return true
          }
          return false
        }

        readonly property var entry: root.desktopEntry(modelData)
        readonly property string iconName: {
          if (modelData.icon) return modelData.icon
          return entry && entry.icon ? String(entry.icon) : String(modelData.desktopId || "")
        }
        readonly property string appLabel: root.labelFor(modelData)

        bar: root.bar
        labelVisible: false
        hasVisualContent: true
        dimmed: root.dimWhenClosed && !running
        tooltipText: appLabel + (matched.length > 1 ? " (" + matched.length + " windows)" : "")
        fixedWidth: root.vertical ? root.barSize : root.slotSize
        fixedHeight: root.vertical ? root.slotSize : root.barSize

        onPressed: function(button) { root.handlePress(slot.modelData, button) }

        Image {
          id: iconImage
          visible: status === Image.Ready
          anchors.centerIn: parent
          // Leave room for the indicator so the icon stays optically centered.
          anchors.verticalCenterOffset: root.runningIndicator && !root.vertical ? -1 : 0
          anchors.horizontalCenterOffset: root.runningIndicator && root.vertical ? 1 : 0
          width: root.iconSize
          height: root.iconSize
          sourceSize.width: root.iconSize * 2
          sourceSize.height: root.iconSize * 2
          fillMode: Image.PreserveAspectFit
          asynchronous: true
          smooth: true
          source: root.iconSource(slot.iconName)
        }

        // Icon lookups fail for entries with no themed icon; a letter tile
        // keeps the slot readable instead of leaving a hole in the bar.
        Text {
          visible: iconImage.status !== Image.Ready
          anchors.centerIn: iconImage
          text: AppModel.fallbackInitial(slot.appLabel)
          color: slot.focused ? slot.activeColor : slot.foreground
          font.family: slot.fontFamily
          font.pixelSize: Style.font.bodySmall
          renderType: Text.NativeRendering
        }

        Rectangle {
          visible: root.runningIndicator && slot.running
          readonly property int extent: slot.matched.length > 1 ? 10 : 5
          width: root.vertical ? 2 : extent
          height: root.vertical ? extent : 2
          radius: 1
          color: slot.focused ? slot.activeColor : slot.foreground
          x: root.vertical ? 2 : (slot.width - width) / 2
          y: root.vertical ? (slot.height - height) / 2 : slot.height - height - 3

          Behavior on color {
            ColorAnimation { duration: 160 }
          }
        }
      }
    }


  }
}
