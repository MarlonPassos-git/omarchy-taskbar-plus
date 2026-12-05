import assert from "node:assert/strict"
import { test } from "vitest"
import * as AppModel from "../AppModel.mjs"

test("captures rules when a window appears and retires reused addresses on close", () => {
  const baseline = AppModel.trackNewWindows(null, [], [{ address: "1", cls: "editor" }])
  const rules = AppModel.normalizeApps([
    { desktopId: "editor" },
    { desktopId: "editor", workspace: "Writing" },
  ])
  const pending = AppModel.trackNewWindows(baseline.state, rules, [
    { address: "1", cls: "editor" },
    { address: "2" },
    {},
  ])
  assert.deepEqual(pending.moves, [])

  const settled = AppModel.trackNewWindows(
    pending.state,
    [],
    [{ address: "2", cls: "editor" }],
    "2"
  )
  assert.deepEqual(settled.moves, [{ address: "2", workspace: "name:Writing", follow: true }])

  const settledAgain = AppModel.trackNewWindows(settled.state, rules, [
    { address: "2", cls: "editor" },
  ])
  assert.deepEqual(settledAgain.moves, [])

  const afterClose = AppModel.forgetClosedWindow(settledAgain.state, "0x2")
  const reused = AppModel.trackNewWindows(afterClose, rules, [{ address: "2", cls: "editor" }])
  assert.deepEqual(reused.moves, [{ address: "2", workspace: "name:Writing", follow: false }])
})

test("preserves the first explicit workspace rule and raw pin fields when editing legacy settings", () => {
  const settings = {
    id: "legacy",
    unrelated: true,
    apps: [{ desktopId: "editor", icon: "custom", workspace: "Legacy" }, "browser"],
    workspaceRules: [
      { desktopId: "editor", workspace: "Explicit", match: "editor.*" },
      { desktopId: "editor", workspace: "Duplicate" },
      { desktopId: "browser", workspace: "Web" },
    ],
  }

  const current = AppModel.appConfiguration(settings, "editor")
  assert.deepEqual(current, { pinned: true, ownWorkspace: true, workspace: "Explicit" })

  const result = AppModel.configureAppSettings(settings, "editor", false, true, "  Writing desk  ")
  assert.deepEqual(result.settings, {
    unrelated: true,
    apps: ["browser"],
    workspaceRules: [
      { desktopId: "editor", workspace: "Writing desk", match: "editor.*" },
      { desktopId: "browser", workspace: "Web" },
    ],
  })
  assert.equal(settings.apps[0].workspace, "Legacy")
})

test("migrates a legacy workspace before unpinning and preserves its match when repinning", () => {
  const entry = { desktopId: "editor", exec: "editor --new", workspace: "Writing" }
  const { settings } = AppModel.configureAppSettings({ apps: [entry] }, "editor", false)
  assert.deepEqual(settings, { apps: [], workspaceRules: [entry] })

  const result = AppModel.configureAppSettings(settings, "editor", true, false)
  assert.deepEqual(result.settings, {
    apps: [{ desktopId: "editor", exec: "editor --new" }],
    workspaceRules: [],
  })
})

test("validates workspace names and keeps an inferred match for new pins", () => {
  assert.match(AppModel.configureAppSettings({}, "", true).error, /desktopId/)
  assert.match(AppModel.configureAppSettings({}, "maps", true, true, "Bad,Name").error, /Bad,Name/)
  assert.match(AppModel.configureAppSettings({}, "maps", true, true, " ").error, /non-empty/)
  assert.deepEqual(
    AppModel.configureAppSettings({}, "maps", true, true, "Travel", "maps__").settings,
    {
      apps: [{ desktopId: "maps", match: "maps__" }],
      workspaceRules: [{ desktopId: "maps", match: "maps__", workspace: "Travel" }],
    }
  )
})
