import QtQuick
import QtTest
import "../../HyprlandSnapshot.mjs" as Snapshot

TestCase {
  name: "HyprlandSnapshot"

  function test_normalizesMappedWindowsAndTheActiveAddress() {
    const snapshot = Snapshot.parse(JSON.stringify([
      [
        { address: "0x1234", class: "obsidian", title: "Notes", workspace: { name: "Notes" } },
        { address: "0x5678", mapped: false }
      ],
      [{ id: -7, name: "Notes", monitor: "DP-1" }],
      [{ name: "DP-1", activeWorkspace: { id: -7 } }],
      { address: "0x1234" }
    ]))

    compare(snapshot.windows.length, 1)
    compare(snapshot.windows[0].address, "1234")
    compare(snapshot.windows[0].cls, "obsidian")
    compare(snapshot.windows[0].workspace, "Notes")
    compare(snapshot.workspaces[0].monitorName, "DP-1")
    compare(snapshot.activeAddress, "1234")
  }

  function test_activeWorkspaceIsSpecificToTheRequestedMonitor() {
    const snapshot = Snapshot.parse(JSON.stringify([
      [], [],
      [{ name: "DP-1", activeWorkspace: { id: -7 } }, { name: "HDMI-A-1" }],
      {}
    ]))

    compare(Snapshot.activeWorkspace(snapshot, "DP-1"), -7)
    compare(Snapshot.activeWorkspace(snapshot, "HDMI-A-1"), 0)
    compare(Snapshot.activeWorkspace(snapshot, "disconnected"), 0)
  }

  function test_reportsMalformedSnapshot() {
    try {
      Snapshot.parse(JSON.stringify([[], [], [], null]))
    } catch (error) {
      compare(error.message, "Invalid Hyprland snapshot: expected [clients, workspaces, monitors, activewindow]")
      return
    }
    fail("The invalid snapshot should raise a validation error")
  }
}
