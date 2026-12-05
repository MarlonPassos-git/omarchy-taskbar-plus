import assert from "node:assert/strict"
import { test } from "vitest"
import { activeWorkspace, parse } from "../HyprlandSnapshot.mjs"

test("normalizes optional data while keeping the known workspace and monitor", () => {
  const monitor = { name: "DP-1", activeWorkspace: { id: -4 } }
  const snapshot = parse(
    JSON.stringify([
      [{ address: "0x12" }, { address: "0x13", mapped: false }],
      [{ id: -4 }],
      [monitor, { name: "HDMI-A-1" }],
      { address: "0x12" },
    ])
  )
  assert.deepEqual(snapshot.windows, [
    { address: "12", appId: "", cls: "", title: "", workspace: "" },
  ])
  assert.deepEqual(snapshot.workspaces, [{ id: -4, name: "", monitorName: "" }])
  assert.equal(snapshot.activeAddress, "12")
  assert.equal(activeWorkspace(snapshot, "DP-1"), -4)
  assert.equal(activeWorkspace(snapshot, "HDMI-A-1"), 0)
  assert.equal(activeWorkspace(snapshot, "disconnected"), 0)
})

test.each([
  "{}",
  "[]",
  "[null,[],[],{}]",
  "[[],null,[],{}]",
  "[[],[],null,{}]",
  "[[],[],[],null]",
  "[[],[],[],1]",
])("rejects invalid snapshot shape %s", (text) =>
  assert.throws(() => parse(text), /Invalid Hyprland snapshot/)
)
