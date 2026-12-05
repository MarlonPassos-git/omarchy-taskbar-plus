// hyprctl addresses include 0x; Quickshell descriptors use bare hex addresses.
function address(value) {
  return String(value || "").replace(/^0x/, "")
}

export function parse(text) {
  const parts = JSON.parse(text)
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
        workspace: String(client.workspace?.name || "")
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

export function activeWorkspace(snapshot, screenName) {
  for (const monitor of snapshot.monitors) {
    if (monitor.name === screenName) return monitor.activeWorkspace ? monitor.activeWorkspace.id : 0
  }
  return 0
}
