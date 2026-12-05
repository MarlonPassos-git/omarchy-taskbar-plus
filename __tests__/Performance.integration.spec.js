const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")

const hasQs = spawnSync("qs", ["--version"]).status === 0

test("routing queries stay idle without rules and ignore focus events; keyed delegates survive changes", {
  skip: !hasQs,
}, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taskbar-performance-"))
  try {
    for (const name of ["HyprlandConnection.qml", "HyprlandSnapshot.mjs", "AppModel.mjs"])
      fs.copyFileSync(path.join(__dirname, "..", name), path.join(directory, name))
    fs.writeFileSync(
      path.join(directory, "hyprctl"),
      `#!/bin/bash
printf '%s\\n' "$*" >> "$TASKBAR_QUERY_LOG"
if [[ "$*" == *activewindow* ]]; then echo '{}'; else echo '[]'; fi
`,
      { mode: 0o755 }
    )
    fs.writeFileSync(
      path.join(directory, "shell.qml"),
      `import QtQuick
import Quickshell
import "AppModel.mjs" as AppModel
ShellRoot {
  id: root
  property int snapshots: 0
  property int stage: 0
  property var retained: null
  property int created: 0
  function check(ok, message) { if (!ok) throw new Error(message) }
  HyprlandConnection {
    id: connection
    onSnapshotRead: root.snapshots++
  }
  ListModel { id: keys }
  Item {
    Repeater {
      id: items
      model: keys
      Item {
        required property string itemKey
        Component.onCompleted: root.created++
      }
    }
  }
  Timer {
    interval: 250
    running: true
    repeat: true
    onTriggered: {
      try {
        if (root.stage === 0) {
          root.check(root.snapshots === 0, "disabled routing queried Hyprland")
          connection.routingEnabled = true
          AppModel.syncKeys(keys, ["a", "b"])
        } else if (root.stage === 1) {
          if (root.snapshots === 0) return
          root.check(root.snapshots === 1, "missing routing baseline")
          root.retained = items.itemAt(1)
          connection.noteEvent("activewindowv2", "abc")
          AppModel.syncKeys(keys, ["b", "a", "c"])
        } else if (root.stage === 2) {
          root.check(root.snapshots === 1, "focus caused an unnecessary query")
          root.check(items.itemAt(0) === root.retained && root.created === 3, "reorder recreated delegates")
          connection.noteEvent("openwindow", "abc")
          AppModel.syncKeys(keys, ["b"])
        } else if (root.stage === 3) {
          if (root.snapshots < 2) return
          root.check(root.snapshots === 2, "new window was not queried")
          root.check(items.itemAt(0) === root.retained && root.created === 3, "removal recreated retained delegate")
          connection.routingEnabled = false
          connection.noteEvent("windowtitlev2", "abc,title")
        } else {
          root.check(root.snapshots === 2, "disabled routing still queried")
          console.log("PERFORMANCE_OK")
          Qt.quit()
        }
        root.stage++
      } catch (error) { console.error(String(error)); Qt.quit() }
    }
  }
}`
    )
    const queryLog = path.join(directory, "queries.log")
    const result = spawnSync("qs", ["-p", directory, "--no-color"], {
      env: {
        ...process.env,
        QT_QPA_PLATFORM: "offscreen",
        PATH: `${directory}:${process.env.PATH}`,
        TASKBAR_QUERY_LOG: queryLog,
      },
      encoding: "utf8",
      timeout: 15000,
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout + result.stderr, /PERFORMANCE_OK/)
    assert.equal(fs.readFileSync(queryLog, "utf8").trim().split("\n").length, 8)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
