.pragma library

// hyprctl addresses include 0x; Quickshell descriptors use bare hex addresses.
function address(value) {
  return String(value || "").replace(/^0x/, "")
}

function parse(text) {
  var parts = JSON.parse(text)
  if (!Array.isArray(parts) || parts.length !== 4
      || !Array.isArray(parts[0]) || !Array.isArray(parts[1])
      || !Array.isArray(parts[2]) || !parts[3] || typeof parts[3] !== "object") {
    throw new Error("Invalid Hyprland snapshot: expected [clients, workspaces, monitors, activewindow]")
  }
  return {
    windows: parts[0].filter(function(client) { return client.mapped !== false }).map(function(client) {
      return {
        address: address(client.address), cls: String(client.class || ""),
        appId: "", title: String(client.title || ""),
        workspace: String(client.workspace && client.workspace.name || "")
      }
    }),
    workspaces: parts[1].map(function(workspace) {
      return { id: workspace.id, name: String(workspace.name || ""),
        monitorName: String(workspace.monitor || "") }
    }),
    monitors: parts[2],
    activeAddress: address(parts[3].address)
  }
}

function activeWorkspace(snapshot, screenName) {
  for (var i = 0; i < snapshot.monitors.length; i++) {
    var monitor = snapshot.monitors[i]
    if (monitor.name === screenName) return monitor.activeWorkspace ? monitor.activeWorkspace.id : 0
  }
  return 0
}
