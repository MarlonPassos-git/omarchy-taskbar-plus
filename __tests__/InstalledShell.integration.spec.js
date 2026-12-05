const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")

const { id: pluginId } = require("../manifest.json")

function query(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 10000 })
  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")}: ${result.error || result.stderr || result.stdout}`
  )
  return JSON.parse(result.stdout)
}

// Opt in: this checks the real desktop and persisted configuration, never
// modifies them. Run after login/restart to catch config lost before shutdown.
test("installed taskbar is persisted and visible on every connected monitor", {
  skip: process.env.TASKBAR_TEST_INSTALLED !== "1",
}, () => {
  const configPath = path.join(os.homedir(), ".config/omarchy/shell.json")
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"))
  const entries = Object.values(config.bar?.layout || {}).flat()
  const entry = entries.find(
    (value) => (typeof value === "string" ? value : value?.id) === pluginId
  )
  assert.ok(
    entry,
    `${configPath}: bar.layout is missing ${pluginId}; restore its saved entry including pins and workspace rules`
  )

  const plugins = query("omarchy-shell", ["shell", "listPlugins"])
  assert.equal(
    plugins.find((plugin) => plugin.id === pluginId)?.enabled,
    true,
    "Taskbar Plus must be enabled in the running shell"
  )

  const monitors = query("hyprctl", ["-j", "monitors"]).filter(
    (monitor) => !monitor.disabled && (!monitor.mirrorOf || monitor.mirrorOf === "none")
  )
  assert.ok(monitors.length > 0, "expected at least one connected monitor")
  const state = query("omarchy-shell", [pluginId, "state"])
  assert.equal(state.connectionFailed, false, "taskbar lost native Hyprland events")
  const geometry = query("omarchy-shell", ["shell", "debugBarGeometry"]).filter(
    (widget) =>
      widget.id === pluginId &&
      widget.visible &&
      widget.itemVisible &&
      widget.width > 0 &&
      widget.height > 0
  )
  assert.equal(
    geometry.length,
    monitors.length,
    "expected a visible taskbar on each connected monitor"
  )

  for (const monitor of monitors) {
    const view = state.workspaceViews.find((value) => value.screen === monitor.name)
    assert.ok(view, `missing taskbar view on ${monitor.name}`)
    assert.equal(
      view.activeWorkspace,
      monitor.activeWorkspace.id,
      `taskbar active workspace is stale on ${monitor.name}`
    )
    if (entry.showWorkspaceApps === false) continue
    const labels = view.groups
      .filter((group) => /^\d+$/.test(group.name))
      .map((group) => group.label)
    const slots = entry.workspaceSlotsByMonitor?.[monitor.name] || [1, 2, 3, 4, 5]
    for (const slot of slots)
      assert.ok(
        labels.includes(String(slot % 10)),
        `workspace ${slot % 10} is missing on ${monitor.name}`
      )
    assert.equal(
      new Set(labels).size,
      labels.length,
      `duplicate workspace labels on ${monitor.name}`
    )
  }
})
