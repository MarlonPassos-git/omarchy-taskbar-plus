const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")

const omarchyPath = process.env.OMARCHY_PATH || "/usr/share/omarchy"
const hasNativeDock = fs.existsSync(path.join(omarchyPath, "shell/plugins/dock/DockModel.js"))
const hasQs = spawnSync("qs", ["--version"]).status === 0

test("native terminal identities drive grouping, pins, workspace rules and launch commands", {
  skip: !hasQs || !hasNativeDock ? "requires Quickshell and the installed Omarchy dock" : false
}, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taskbar-native-apps-"))
  try {
    for (const name of ["NativeApps.qml", "AppModel.js"])
      fs.copyFileSync(path.join(__dirname, "..", name), path.join(directory, name))
    fs.writeFileSync(path.join(directory, "shell.qml"), `import QtQuick
import Quickshell
import "AppModel.js" as AppModel
ShellRoot {
  id: root
  property var commands: []
  property var launches: []
  function check(ok, message) { if (!ok) throw new Error(message) }
  NativeApps {
    id: nativeApps
    omarchyPath: ${JSON.stringify(omarchyPath)}
    desktopEntries: [
      { id: "editor", command: ["/usr/bin/nvim", "%F"], runInTerminal: true },
      { id: "btop", execString: "/usr/bin/btop", command: ["/usr/bin/btop"], runInTerminal: true },
      { id: "git-ui", execString: "omarchy-launch-tui --app-id=my.git lazygit", command: [], runInTerminal: false }
    ]
    onLaunchRequested: function(command) { root.commands.push(command) }
  }
  NativeApps {
    id: unavailable
    omarchyPath: "/nonexistent-taskbar-test"
    desktopEntries: []
  }
  QtObject {
    id: library
    function launch(id, label) { root.launches.push([id, label]) }
  }
  Timer {
    interval: 1
    running: true
    onTriggered: {
      try {
        // Adapted from Omarchy v4.5.0's terminal-entry recognition cases:
        // https://github.com/omacom/omarchy/blob/v4.5.0/test/shell.d/dock-test.sh#L86-L95
        root.check(nativeApps.desktopId("org.omarchy.btop") === "btop", "absolute terminal command not recognized")
        root.check(nativeApps.desktopId("org.omarchy.agent") === "", "unknown launcher identity incorrectly claimed")
        var raw = [
          {address:"1", appId:"org.omarchy.nvim", cls:"org.omarchy.nvim", workspace:"1"},
          {address:"2", appId:"my.git", cls:"my.git", workspace:"1"},
          {address:"3", appId:"Alacritty", cls:"Alacritty", workspace:"1"},
          {address:"4", appId:"", cls:"org.omarchy.nvim", workspace:"1"}
        ]
        var windows = nativeApps.resolveWindows(raw)
        root.check(windows[0].desktopId === "editor", "native TUI identity not resolved")
        root.check(windows[1].desktopId === "git-ui", "explicit app id not resolved")
        root.check(windows[2].desktopId === "", "ordinary terminal incorrectly identified")
        root.check(raw[0].desktopId === undefined, "raw snapshot mutated")
        var pins = AppModel.normalizeApps(["editor"])
        root.check(AppModel.windowsFor(pins[0], windows).length === 2, "terminal pin does not claim native and class-only windows")
        var running = AppModel.unpinnedRecords([], windows)
        root.check(running.length === 3, "terminal windows not grouped by desktop entry")
        var editor = running.filter(function(record) { return record.desktopId === "editor" })[0]
        root.check(AppModel.windowsFor(editor, windows).length === 2, "synthetic terminal record cannot focus its windows")
        root.check(AppModel.unpinnedRecords(pins, windows).length === 2, "terminal pin duplicated")
        var groups = AppModel.workspacePreviewGroups([{id:1,name:"1",monitorName:"DP-1"}], windows, "DP-1", 4, [1])
        root.check(groups[0].windows[0].desktopId === "editor", "workspace icon lost desktop identity")
        var rules = AppModel.normalizeApps([{desktopId:"editor",workspace:"Editor"}])
        var baseline = AppModel.trackNewWindows(null, rules, [], "")
        var routed = AppModel.trackNewWindows(baseline.state, rules, windows, "1")
        root.check(routed.moves.length === 2 && routed.moves[0].workspace === "name:Editor", "terminal workspace rules do not match")
        var oldFingerprint = AppModel.windowFingerprint(windows, false)
        nativeApps.desktopEntries = [{id:"new-editor",command:["nvim"],runInTerminal:true}]
        var refreshed = nativeApps.resolveWindows(raw)
        root.check(refreshed[0].desktopId === "new-editor", "desktop-entry update retained stale association")
        root.check(AppModel.windowFingerprint(refreshed, false) !== oldFingerprint, "entry changes do not refresh running apps")
        root.check(unavailable.resolveWindows(raw)[0].appId === raw[0].appId, "missing native dock lost raw identity")
        root.check(unavailable.resolveWindows(raw)[0].desktopId === "", "missing native dock invented identity")

        nativeApps.launch({runInTerminal:true,command:["nvim","a b.txt","%F","$(touch /tmp/should-not-run)"]}, "editor", "Editor")
        root.check(JSON.stringify(root.commands[0]) === JSON.stringify(["omarchy-launch-tui","nvim","a b.txt","$(touch /tmp/should-not-run)"]), "TUI launch arguments changed")
        nativeApps.launch({runInTerminal:false}, "browser", "Browser")
        root.check(JSON.stringify(root.commands[1]) === JSON.stringify(["uwsm-app","--","gtk-launch","browser.desktop"]), "graphical launch changed")
        nativeApps.appLibrary = library
        nativeApps.launch({runInTerminal:true,command:["nvim"]}, "editor", "Editor")
        root.check(root.commands.length === 2 && root.launches[0][0] === "editor", "available native library bypassed")
        console.log("NATIVE_APPS_OK")
      } catch (error) { console.error(String(error)) }
      Qt.quit()
    }
  }
}`)
    const result = spawnSync("qs", ["-p", directory, "--no-color"], {
      env: { ...process.env, QT_QPA_PLATFORM: "offscreen" },
      encoding: "utf8", timeout: 15000
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout + result.stderr, /NATIVE_APPS_OK/)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
