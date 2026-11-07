import QtQuick
import Quickshell

// Reuse the installed dock's terminal-entry association rather than maintaining
// a second implementation. AppLibrary is capability-scoped away from bar
// widgets on Omarchy 4.5, so launching also supports its official CLI path.
QtObject {
  id: root

  property string omarchyPath: Quickshell.env("OMARCHY_PATH") || "/usr/share/omarchy"
  property var appLibrary: null
  property var desktopEntries: DesktopEntries.applications.values
  property var dockModel: null
  property var claims: Object.create(null)
  signal launchRequested(var command)

  readonly property var terminalEntries: {
    var out = []
    var entries = root.desktopEntries || []
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i]
      if (entry.runInTerminal || String(entry.execString || "").indexOf("--app-id=") >= 0)
        out.push({ id: entry.id, execString: entry.execString,
          command: entry.command, runInTerminal: entry.runInTerminal })
    }
    return out
  }

  onTerminalEntriesChanged: root.claims = Object.create(null)
  onDockModelChanged: root.claims = Object.create(null)
  Component.onCompleted: {
    try {
      var url = Qt.resolvedUrl(root.omarchyPath + "/shell/plugins/dock/DockModel.js")
      root.dockModel = Qt.createQmlObject(
        'import QtQml\nimport ' + JSON.stringify(String(url)) + ' as DockModel\n'
        + 'QtObject { function claimingEntryId(appId, entries) {'
        + ' return typeof DockModel.claimingEntryId === "function"'
        + ' ? DockModel.claimingEntryId(appId, entries) : "" } }', root, "NativeDockModel")
    } catch (error) {
      // Older hosts retain class-based matching; never prevent the bar loading.
      console.warn(JSON.stringify({ event: "taskbar-native-app-matching-unavailable", reason: String(error) }))
    }
  }

  function desktopId(appId) {
    var model = root.dockModel
    var entries = root.terminalEntries
    var id = String(appId || "")
    if (!model || !id) return ""
    if (!Object.prototype.hasOwnProperty.call(root.claims, id))
      root.claims[id] = model.claimingEntryId(id, entries)
    return root.claims[id]
  }

  // Preserve the raw identities for explicit class rules and add the desktop
  // identity for icons, grouping and rules, including command-socket snapshots.
  function resolveWindows(windows) {
    return windows.map(function(window) {
      var resolved = Object.assign({}, window)
      resolved.desktopId = root.desktopId(window.appId || window.cls)
      return resolved
    })
  }

  function launch(entry, desktopId, label) {
    if (root.appLibrary) {
      root.appLibrary.launch(desktopId, label)
      return
    }
    if (entry && entry.runInTerminal) {
      var command = Array.prototype.filter.call(entry.command || [], function(word) {
        return !/^%[a-zA-Z]$/.test(String(word))
      })
      if (command.length > 0) {
        root.launchRequested(["omarchy-launch-tui"].concat(command))
        return
      }
    }
    root.launchRequested(["uwsm-app", "--", "gtk-launch", desktopId + ".desktop"])
  }
}
