import assert from "node:assert/strict"
import { test } from "vitest"
import * as AppModel from "../AppModel.mjs"

test("accepts settings wrappers and skips unusable entries", () => {
  assert.deepEqual(AppModel.normalizeApps("editor"), [])
  assert.deepEqual(AppModel.normalizeApps({}), [])
  const apps = AppModel.normalizeApps({
    0: "editor",
    1: null,
    2: {},
    3: { match: "player" },
    length: 4,
  })
  assert.deepEqual(
    apps.map((pin) => pin.key),
    ["editor", "player"]
  )
  assert.deepEqual(AppModel.serialize([null, ...apps]), ["editor", { match: "player" }])
})

test("treats malformed and inherited matcher names as literal configuration cases", () => {
  const windows = [
    { address: "1", cls: "constructor" },
    { address: "2", cls: "editor" },
  ]
  const [invalid, literal] = AppModel.normalizeApps([{ match: "[" }, { match: "constructor" }])
  assert.deepEqual(AppModel.windowsFor(invalid, windows), [])
  assert.deepEqual(AppModel.windowsFor(literal, windows), [windows[0]])
  const running = AppModel.unpinnedRecords([], [{ cls: "editor" }, { cls: "__proto__" }])
  assert.deepEqual(
    running.map((record) => record.desktopId),
    ["__proto__", "editor"]
  )
})

test("uses the window identity and settings when rendering app initials and launchers", () => {
  const pinned = AppModel.normalizeApps(["editor", { desktopId: "player", matchTitle: true }])
  const running = AppModel.unpinnedRecords(pinned, [{ cls: "browser" }])
  const windows = [{ cls: "editor" }]
  assert.equal(AppModel.fallbackInitial("org.omarchy.herdr"), "H")
  assert.equal(AppModel.fallbackInitial(" "), "?")
  assert.equal(AppModel.defaultCovers("org.omarchy.herdr", "herdr"), true)
  assert.equal(AppModel.defaultCovers("org.telegram.desktop", "desktop"), false)
  assert.equal(AppModel.defaultCovers("", "editor"), false)
  assert.equal(AppModel.anyMatchTitle([null, ...pinned]), true)
  assert.equal(AppModel.anyMatchTitle([null, pinned[0]]), false)
  assert.deepEqual(AppModel.launcherSlots(pinned, running, windows, false), [...pinned, ...running])
  assert.deepEqual(AppModel.launcherSlots(pinned, running, windows, true), [pinned[1]])
  assert.equal(AppModel.sameKeys(pinned, [...pinned]), true)
  assert.equal(AppModel.sameKeys(pinned, pinned.slice(1)), false)
  assert.equal(AppModel.sameKeys(pinned, [...pinned].reverse()), false)
})

test("previews only local workspaces, bounds icons and preserves configured slots", () => {
  const groups = AppModel.workspacePreviewGroups(
    [
      null,
      { id: 2, name: "2", monitorName: "DP-1" },
      { id: -4, name: "Notes", monitorName: "DP-1" },
      { id: -2, name: "Empty", monitorName: "DP-1" },
      { id: -3, name: "special:magic", monitorName: "DP-1" },
      { id: 6, name: "6", monitorName: "DP-2" },
    ],
    [
      { address: "a", workspace: "2", title: "Document" },
      { address: "b", workspace: "2" },
      { address: "c", workspace: "Notes" },
    ],
    "DP-1",
    1,
    [3, "2", 2, 0, "invalid"]
  )

  assert.deepEqual(
    groups.map(({ name, overflow }) => [name, overflow]),
    [
      ["2", 1],
      ["3", 0],
      ["Notes", 0],
    ]
  )
  assert.deepEqual(groups[0].windows, [
    { address: "a", appId: "", desktopId: "", cls: "", title: "Document", workspace: "2" },
  ])
  assert.equal(AppModel.workspaceIndicatorText("0", false, true), "0")
  assert.notEqual(AppModel.workspaceIndicatorText("0", true, true), "0")
})
