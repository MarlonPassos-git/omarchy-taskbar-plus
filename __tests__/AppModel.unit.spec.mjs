import assert from "node:assert/strict"
import fs from "node:fs"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import { test } from "vitest"

const modelPath = fileURLToPath(new URL("../AppModel.js", import.meta.url))
// Keep the original line numbers so coverage maps back to the QML library.
const modelSource = fs
  .readFileSync(modelPath, "utf8")
  .replace(/^\.pragma library(?=\r?\n|$)/, "// .pragma library")
const AppModel = {}
vm.createContext(AppModel)
vm.runInContext(modelSource, AppModel, { filename: modelPath })

test("normalizes and serializes pinned applications", () => {
  const records = AppModel.normalizeApps([
    "obsidian",
    { desktopId: "code", label: "Editor", matchTitle: true },
  ])

  assert.equal(records[0].desktopId, "obsidian")
  assert.deepEqual(JSON.parse(JSON.stringify(AppModel.serialize(records))), [
    "obsidian",
    { desktopId: "code", label: "Editor", matchTitle: true },
  ])
})

test("matches windows by desktop id and reported class", () => {
  const record = AppModel.normalizeApp("obsidian", 0)
  const windows = [
    { address: "1", cls: "md.obsidian.Obsidian" },
    { address: "2", appId: "spotify" },
  ]

  const matches = AppModel.windowsFor(record, windows)

  assert.deepEqual(JSON.parse(JSON.stringify(matches.map((window) => window.address))), ["1"])
})

test("shows unclaimed running apps once while keeping dedicated pins separate", () => {
  const pinned = AppModel.normalizeApps([{ desktopId: "obsidian", workspace: "Notes" }])
  const windows = [
    { appId: "Spotify", address: "1" },
    { appId: "md.obsidian.Obsidian", address: "2", workspace: "Notes" },
    { appId: "spotify", address: "3" },
    { cls: "Code", address: "4" },
  ]

  const running = AppModel.unpinnedRecords(pinned, windows)

  assert.deepEqual(JSON.parse(JSON.stringify(running.map((record) => record.desktopId))), [
    "Code",
    "Spotify",
  ])
  assert.equal(AppModel.windowsFor(running[1], windows).length, 2)
  assert.equal(AppModel.windowsFor(running[0], windows).length, 1)
  assert.equal(running[0].workspace, "")
  assert.deepEqual(JSON.parse(JSON.stringify(AppModel.serialize(pinned))), [
    { desktopId: "obsidian", workspace: "Notes" },
  ])
})

test("running app matches its reported class exactly", () => {
  const [running] = AppModel.unpinnedRecords([], [{ cls: "Code" }])

  assert.equal(AppModel.windowsFor(running, [{ cls: "Code" }]).length, 1)
  assert.equal(AppModel.windowsFor(running, [{ cls: "Codes" }]).length, 0)
})

test("recalculates running apps when a title-matched pin claims a window", () => {
  const pinned = AppModel.normalizeApps([
    { desktopId: "notes", match: "Project Notes", matchTitle: true },
  ])
  const previous = [{ appId: "browser", title: "Home" }]
  const claimed = [{ appId: "browser", title: "Project Notes" }]

  assert.equal(AppModel.unpinnedRecords(pinned, previous).length, 1)
  assert.equal(AppModel.unpinnedRecords(pinned, claimed).length, 0)
  assert.notEqual(
    AppModel.windowFingerprint(previous, true),
    AppModel.windowFingerprint(claimed, true)
  )
})

test("cycles to the next matching window", () => {
  const windows = [{ address: "1" }, { address: "2" }]

  assert.equal(AppModel.nextWindowIndex(windows, "1", true), 1)
  assert.equal(AppModel.nextWindowIndex(windows, "2", true), 0)
  assert.equal(AppModel.nextWindowIndex(windows, "2", false), 0)
})

test("derives a Chromium web app class pattern", () => {
  const command = "omarchy-launch-webapp https://discord.com/channels/@me"

  const pattern = AppModel.webappPattern(command)

  assert.equal(pattern, "discord\\.com__channels")
})

test("normalizes a readable dedicated workspace name", () => {
  assert.equal(AppModel.normalizeWorkspaceName("  Project,   Notes\n"), "Project- Notes-")
})

test("builds a named workspace selector", () => {
  assert.equal(AppModel.workspaceTarget({ workspace: "Obsidian" }), "name:Obsidian")
  assert.equal(AppModel.workspaceTarget({ workspace: "" }), "")
})

test("reads named workspace assignments independently of pins", () => {
  const settings = { apps: [], workspaceRules: [{ desktopId: "obsidian", workspace: "Obsidian" }] }

  assert.deepEqual(JSON.parse(JSON.stringify(AppModel.appConfiguration(settings, "obsidian"))), {
    pinned: false,
    ownWorkspace: true,
    workspace: "Obsidian",
  })
  assert.deepEqual(JSON.parse(JSON.stringify(AppModel.appConfiguration(settings, "YouTube"))), {
    pinned: false,
    ownWorkspace: false,
    workspace: "",
  })
})

test("plans every matching window into the app workspace", () => {
  const records = AppModel.normalizeApps([{ desktopId: "obsidian", workspace: "Obsidian" }])
  const windows = [
    { address: "1", cls: "md.obsidian.Obsidian", workspace: "3" },
    { address: "2", cls: "md.obsidian.Obsidian", workspace: "Obsidian" },
    { address: "3", cls: "md.obsidian.Obsidian", workspace: "4" },
    { address: "4", cls: "spotify", workspace: "5" },
  ]

  const moves = AppModel.workspaceMoves(records, windows, "3")

  assert.deepEqual(JSON.parse(JSON.stringify(moves)), [
    { address: "1", workspace: "name:Obsidian", follow: false },
    { address: "3", workspace: "name:Obsidian", follow: true },
  ])
})

test("updates workspace assignment without mutating the pin", () => {
  const settings = { apps: [{ desktopId: "obsidian", match: "Obsidian" }] }

  const enabled = AppModel.configureAppSettings(
    settings,
    "obsidian",
    undefined,
    true,
    "  Obsidian  "
  ).settings
  const disabled = AppModel.configureAppSettings(enabled, "obsidian", undefined, false, "").settings

  assert.equal(settings.apps[0].workspace, undefined)
  assert.equal(AppModel.appConfiguration(enabled, "obsidian").workspace, "Obsidian")
  assert.equal(enabled.apps[0].match, "Obsidian")
  assert.equal(AppModel.appConfiguration(disabled, "obsidian").workspace, "")
  assert.equal(AppModel.appConfiguration(disabled, "obsidian").pinned, true)
})

test("serializes the workspace assignment with the pinned app", () => {
  const records = AppModel.normalizeApps([{ desktopId: "obsidian", workspace: "Obsidian" }])

  assert.deepEqual(JSON.parse(JSON.stringify(AppModel.serialize(records))), [
    { desktopId: "obsidian", workspace: "Obsidian" },
  ])
})

test("escapes workspace values in the Hyprland Lua dispatcher", () => {
  const move = {
    address: "abc",
    workspace: 'name:Bob\'s "Notes"\\Archive',
    follow: true,
  }

  assert.equal(
    AppModel.workspaceDispatcher(move),
    'hl.dsp.window.move({ workspace = "name:Bob\'s \\"Notes\\"\\\\Archive", window = "address:0xabc", follow = true })'
  )
})

test("normalizes Quickshell window addresses for Hyprland", () => {
  assert.equal(AppModel.hyprlandAddressSelector("55a2701f33a0"), "address:0x55a2701f33a0")
  assert.equal(AppModel.hyprlandAddressSelector("0x55a2701f33a0"), "address:0x55a2701f33a0")
  assert.equal(AppModel.hyprlandAddressSelector(""), "")
})

test("quotes arbitrary text as a Lua string", () => {
  assert.equal(AppModel.luaQuoted('a\\b"c\nd'), '"a\\\\b\\"c\\nd"')
})

test("uses Omarchy physical monitor blocks and local slot labels", () => {
  const blocks = AppModel.monitorWorkspaceBlocks(
    "0\tHDMI-A-1\tLG\n1\tDP-1\tLG Wide\ninvalid\tDP-2\tBad\n"
  )
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", 2), 1)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "HDMI-A-1", 12), 0)
  assert.equal(AppModel.monitorWorkspaceBlock({}, "DP-1", 12), 1)
  const groups = AppModel.workspacePreviewGroups(
    [
      { id: 12, name: "12", monitorName: "DP-1" },
      { id: 20, name: "20", monitorName: "DP-1" },
      { id: -1337, name: "PrettyZap", monitorName: "DP-1" },
    ],
    [{ address: "abc", cls: "prettyzap", workspace: "PrettyZap" }],
    "DP-1",
    4,
    AppModel.monitorWorkspaceSlots(1)
  )
  assert.deepEqual(
    Array.from(groups, (g) => g.label),
    ["1", "2", "3", "4", "5", "0", "PrettyZap"]
  )
  assert.equal(groups[6].windows[0].cls, "prettyzap")
})

test("focuses local slots on the bar monitor and preserves named workspace selectors", () => {
  assert.equal(
    AppModel.workspaceFocusExpression({ id: 12, name: "12" }, 1, "DP-1"),
    'o.workspaces.focus(2, "DP-1")'
  )
  assert.equal(
    AppModel.workspaceFocusExpression({ id: 20, name: "20" }, 1, "DP-1"),
    'o.workspaces.focus(10, "DP-1")'
  )
  assert.equal(
    AppModel.workspaceFocusExpression({ id: -1337, name: "PrettyZap" }, 1, "DP-1"),
    'hl.dsp.focus({ workspace = "name:PrettyZap" })'
  )
})

test("preserves the legacy 1-5 left and 6-0 right layout over native blocks", () => {
  assert.deepEqual(
    Array.from(AppModel.monitorWorkspaceSlots(1, [1, 2, 3, 4, 5])),
    [11, 12, 13, 14, 15]
  )
  assert.deepEqual(
    Array.from(AppModel.monitorWorkspaceSlots(0, [6, 7, 8, 9, 10])),
    [6, 7, 8, 9, 10]
  )
  assert.deepEqual(
    Array.from(AppModel.monitorWorkspaceSlots(0, [6, 7, 8, 9, 10]), AppModel.localWorkspaceLabel),
    ["6", "7", "8", "9", "0"]
  )
})

test("keeps the monitor's numeric slots on named workspaces when connectors are absent", () => {
  const blocks = AppModel.monitorWorkspaceBlocks("0\t\tLG Full HD\n1\t\tLG Wide\n")
  const workspaces = [
    { id: 11, name: "11", monitorName: "DP-1" },
    { id: 13, name: "13", monitorName: "DP-1" },
    { id: 6, name: "6", monitorName: "HDMI-A-1" },
  ]
  for (const [index, name] of ["PrettyZap", "Obsidian", "YouTube", "ChatGPT"].entries()) {
    const named = { id: -1337 - index, name, monitorName: "DP-1" }
    const block = AppModel.monitorWorkspaceBlock(blocks, "DP-1", named.id, "LG Wide")
    const slots = AppModel.monitorWorkspaceSlots(block, [1, 2, 3, 4, 5])
    const groups = AppModel.workspacePreviewGroups(
      [...workspaces, named],
      [
        { address: "editor", workspace: "11" },
        { address: "browser", workspace: "13" },
        { address: "named-app", workspace: name },
      ],
      "DP-1",
      4,
      slots
    )

    assert.deepEqual(
      Array.from(groups, (group) => group.id),
      [11, 12, 13, 14, 15, named.id],
      name
    )
    assert.deepEqual(
      Array.from(groups, (group) => group.label),
      ["1", "2", "3", "4", "5", name],
      name
    )
    assert.equal(groups[5].windows[0].address, "named-app")
    assert.equal(
      AppModel.workspaceFocusExpression(groups[5], block, "DP-1"),
      `hl.dsp.focus({ workspace = "name:${name}" })`
    )
  }
  const rightBlock = AppModel.monitorWorkspaceBlock(blocks, "HDMI-A-1", -1341, "LG Full HD")
  assert.deepEqual(
    Array.from(AppModel.monitorWorkspaceSlots(rightBlock, [6, 7, 8, 9, 10])),
    [6, 7, 8, 9, 10]
  )
})

test("resolves a monitor's saved identity after a connector changes, even at a named-workspace cold start", () => {
  const blocks = AppModel.monitorWorkspaceBlocks("0\tHDMI-A-1\tLG Full HD\n1\tDP-1\tLG Wide\n")

  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-2", -1337, "LG Wide"), 1)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-2", 3, "LG Wide"), 1)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "HDMI-A-2", -1338, "LG Full HD", 1), 0)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", -1337, "LG Full HD", 0), 1)
})

test("retains the last known monitor block when the state file is unavailable on a named workspace", () => {
  const blocks = AppModel.monitorWorkspaceBlocks("")

  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", -1337, "LG Wide", 1), 1)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "HDMI-A-1", -1338, "LG Full HD", 0), 0)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", 23, "LG Wide", 1), 2)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", -1337, "LG Wide"), 0)
})

test("does not borrow another block from an ambiguous physical monitor description", () => {
  const blocks = AppModel.monitorWorkspaceBlocks("0\tDP-1\tIdentical LG\n1\t\tIdentical LG #2\n")

  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-1", -1337, "Identical LG", 1), 0)
  assert.equal(AppModel.monitorWorkspaceBlock(blocks, "DP-2", -1338, "Identical LG", 1), 1)
})
