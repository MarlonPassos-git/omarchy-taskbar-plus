const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")

const hasQs = spawnSync("qs", ["--version"]).status === 0

test("connection notification offers the native Reiniciar action", { skip: !hasQs }, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taskbar-notification-"))
  try {
    for (const name of ["HyprlandConnection.qml", "HyprlandSnapshot.mjs"])
      fs.copyFileSync(path.join(__dirname, "..", name), path.join(directory, name))

    const notificationLog = path.join(directory, "notification.log")
    fs.writeFileSync(
      path.join(directory, "omarchy"),
      `#!/bin/bash
printf '%s\\0' "$@" > "$TASKBAR_NOTIFICATION_LOG"
`,
      { mode: 0o755 }
    )
    fs.writeFileSync(
      path.join(directory, "shell.qml"),
      `import QtQuick
import Quickshell
ShellRoot {
  HyprlandConnection {
    monitoringEnabled: true
    Component.onCompleted: reportFailure("test")
  }
  Timer { interval: 1000; running: true; onTriggered: Qt.quit() }
}
`
    )

    const result = spawnSync("qs", ["-p", directory, "--no-color"], {
      env: {
        ...process.env,
        QT_QPA_PLATFORM: "offscreen",
        PATH: `${directory}:${process.env.PATH}`,
        TASKBAR_NOTIFICATION_LOG: notificationLog,
      },
      encoding: "utf8",
      timeout: 15000,
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    const args = fs.readFileSync(notificationLog, "utf8").split("\0").slice(0, -1)
    assert.deepEqual(args.slice(0, 3), ["notification", "send", "--transient"])
    assert.deepEqual(args.slice(-5), ["--action", "Reiniciar", "omarchy", "restart", "shell"])
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
