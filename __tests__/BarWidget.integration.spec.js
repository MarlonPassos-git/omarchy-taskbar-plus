const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")

const omarchyPath = process.env.OMARCHY_PATH || "/usr/share/omarchy"
const hasHost = fs.existsSync(path.join(omarchyPath, "shell/Ui/BarWidget.qml"))
const hasQs = spawnSync("qs", ["--version"]).status === 0

test("bar indexes icons on 4.5 and refreshes both monitors from 4.6 icon revisions", {
  skip: !hasQs || !hasHost ? "requires Quickshell and Omarchy bar components" : false
}, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taskbar-icons-"))
  try {
    const plugin = path.join(directory, "plugin")
    const home = path.join(directory, "home")
    const runtime = path.join(directory, "runtime")
    const dataHome = path.join(directory, "data home")
    const userIcons = path.join(dataHome, "icons/hicolor/scalable/apps")
    const systemData = path.join(directory, "system")
    const systemIcons = path.join(systemData, "icons/hicolor/scalable/apps")
    const revision = path.join(home, ".local/state/omarchy/current/icons.revision")
    for (const dir of [plugin, userIcons, systemIcons, path.dirname(revision)]) fs.mkdirSync(dir, { recursive: true })
    fs.mkdirSync(runtime, { mode: 0o700 })
    for (const name of ["BarWidget.qml", "AppModel.js", "NativeApps.qml", "HyprlandConnection.qml", "HyprlandSnapshot.js"])
      fs.copyFileSync(path.join(__dirname, "..", name), path.join(plugin, name))
    for (const name of ["Commons", "Ui"])
      fs.symlinkSync(path.join(omarchyPath, "shell", name), path.join(directory, name))

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>'
    fs.writeFileSync(path.join(userIcons, "taskbar-themed-test.svg"), svg)
    fs.writeFileSync(path.join(systemIcons, "taskbar-system-test.svg"), svg)
    fs.writeFileSync(path.join(directory, "shell.qml"), `import QtQuick
import Quickshell
import Quickshell.Io
import "plugin" as Taskbar

ShellRoot {
  id: root
  property int stage: 0
  property string systemSource: ""

  QtObject {
    id: host
    property var shell: null
    property bool vertical: false
    property int barSize: 30
    function moduleWidgets(id) { return [first, second] }
  }
  Taskbar.BarWidget { id: first; bar: host; settings: ({showWorkspaceApps: false}) }
  Taskbar.BarWidget { id: second; bar: host; settings: ({showWorkspaceApps: false}) }
  Image { id: themedImage; source: second.iconSource("taskbar-themed-test") }
  FileView { id: stamp; path: ${JSON.stringify(revision)}; blockWrites: true }
  FileView { id: newIcon; path: ${JSON.stringify(path.join(userIcons, "taskbar-new-test.svg"))}; blockWrites: true }

  function check(ok, message) { if (!ok) throw new Error(message) }

  Timer {
    interval: 50
    running: true
    repeat: true
    onTriggered: {
      try {
        var firstUrl = first.iconSource("taskbar-themed-test")
        var secondUrl = second.iconSource("taskbar-themed-test")
        if (root.stage === 0) {
          if (!firstUrl.startsWith("file:") || themedImage.status !== Image.Ready) return
          root.check(firstUrl === secondUrl && !firstUrl.includes("?theme="), "4.5 fallback did not load the shared index")
          root.systemSource = second.iconSource("taskbar-system-test")
          root.check(root.systemSource.startsWith("file:"), "missing system icon")
          stamp.setText("100\\t1\\n")
        } else if (root.stage === 1) {
          if (!secondUrl.endsWith("?theme=100")) return
          root.check(firstUrl === secondUrl, "first revision did not reach both widgets")
          // Introduce a new path and let its link revision trigger discovery.
          newIcon.setText(${JSON.stringify(svg)})
          stamp.setText("200\\t2\\n")
        } else if (root.stage === 2) {
          if (!secondUrl.endsWith("?theme=200") || !second.iconSource("taskbar-new-test").startsWith("file:")) return
          stamp.setText("300\\t2\\n")
        } else {
          if (!secondUrl.endsWith("?theme=300") || themedImage.status !== Image.Ready) return
          root.check(firstUrl === secondUrl, "redraw revision did not reach both widgets")
          root.check(second.iconSource("taskbar-system-test") === root.systemSource, "redraw invalidated a system icon")
          console.log("ICON_REVISIONS_OK")
          Qt.quit()
        }
        root.stage++
      } catch (error) { console.error(String(error)); Qt.quit() }
    }
  }
}`)

    const result = spawnSync("qs", ["-p", directory, "--no-color"], {
      env: { ...process.env, HOME: home, XDG_DATA_HOME: dataHome, XDG_DATA_DIRS: systemData,
        XDG_RUNTIME_DIR: runtime, QT_QPA_PLATFORM: "offscreen", HYPRLAND_INSTANCE_SIGNATURE: "", OMARCHY_PATH: omarchyPath },
      encoding: "utf8", timeout: 15000
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout + result.stderr, /ICON_REVISIONS_OK/)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
