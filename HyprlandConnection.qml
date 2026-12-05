import QtQuick
import Quickshell.Io
import "HyprlandSnapshot.mjs" as HyprlandSnapshot

Item {
  id: root
  visible: false
  property string eventSocketPath: ""
  property bool monitoringEnabled: false
  property bool routingEnabled: false
  property int querySerial: 0
  onRoutingEnabledChanged: {
    querySerial++
    eventQueryTimer.stop()
    if (routingEnabled) eventQueryTimer.restart()
  }
  property bool connectionFailed: false
  property int eventSerial: 0
  property var nativeEvents: []
  property var pendingEvents: []
  signal snapshotRead(var value)
  Component.onCompleted: { if (root.routingEnabled) eventQueryTimer.restart() }

  onMonitoringEnabledChanged: {
    root.nativeEvents = []
    root.pendingEvents = []
    deliveryTimer.stop()
  }

  function reportFailure(reason) {
    if (!root.monitoringEnabled || root.connectionFailed) return
    root.connectionFailed = true
    console.warn(JSON.stringify({ event: "taskbar-hyprland-events-lost", reason: reason,
      nativeEventsReceived: root.eventSerial }))
    notification.running = true
  }

  function consume(events, line) {
    for (var i = 0; i < events.length; i++) {
      if (events[i].line === line) { events.splice(i, 1); return true }
    }
    return false
  }

  function pruneNativeEvents() {
    var cutoff = Date.now() - 2000
    while (root.nativeEvents.length && root.nativeEvents[0].time < cutoff)
      root.nativeEvents.shift()
  }

  function noteEvent(name, data) {
    root.eventSerial++
    // Focus and unrelated compositor events cannot introduce routing candidates.
    if (root.routingEnabled && /^(openwindow|closewindow|movewindow(?:v2)?|windowtitle(?:v2)?)$/.test(String(name))) {
      root.querySerial++
      eventQueryTimer.restart()
    }
    if (!root.monitoringEnabled || root.connectionFailed) return
    root.pruneNativeEvents()
    var line = String(name || "") + ">>" + String(data || "")
    var observed = root.consume(root.pendingEvents, line)
    // Any later native delivery proves the stream is alive. Events around
    // startup or a primary-widget change can reach only one of the readers.
    root.pendingEvents = []
    if (!observed)
      root.nativeEvents.push({ line: line, time: Date.now() })
  }

  function observeEvent(line) {
    if (!root.monitoringEnabled || root.connectionFailed || !line) return
    root.pruneNativeEvents()
    if (root.consume(root.nativeEvents, line)) return
    root.pendingEvents.push({ line: line, time: Date.now() })
    if (!deliveryTimer.running) deliveryTimer.start()
  }

  // A passive second reader only checks delivery. It never supplies widget
  // data or routes windows. Match both arrival orders; a quiet desktop is healthy.
  Socket {
    path: root.eventSocketPath
    connected: root.monitoringEnabled && root.eventSocketPath !== ""
    onError: root.reportFailure("event-socket-unavailable")
    parser: SplitParser {
      splitMarker: "\n"
      onRead: function(line) { root.observeEvent(line) }
    }
  }

  Timer {
    id: deliveryTimer
    interval: 1000
    onTriggered: {
      if (!root.pendingEvents.length || root.connectionFailed) return
      if (Date.now() - root.pendingEvents[0].time >= 750)
        root.reportFailure("native-events-not-delivered")
      else deliveryTimer.start()
    }
  }

  Process {
    id: notification
    command: ["omarchy", "notification", "send", "--transient",
      "--app-name", "Omarchy Taskbar Plus", "--urgency", "critical", "--expire-time", "0",
      "Taskbar: conexão com o Hyprland interrompida",
      "A taskbar parou de receber eventos e pode estar desatualizada.",
      "--action", "Reiniciar", "omarchy", "restart", "shell"]
    onExited: function(exitCode, exitStatus) {
      if (exitCode !== 0)
        console.warn(JSON.stringify({ event: "taskbar-connection-notification-failed", exitCode: exitCode }))
    }
  }

  Timer {
    id: eventQueryTimer
    interval: 60
    onTriggered: { if (root.routingEnabled && !routingQuery.running) routingQuery.running = true }
  }

  // Complete snapshots are still needed to baseline and route new windows.
  // Query at startup and after native events only; never poll or render them.
  Process {
    id: routingQuery
    property string output: ""
    property int serialAtStart: 0
    onStarted: { output = ""; serialAtStart = root.querySerial }
    command: ["timeout", "2", "bash", "-c",
      "set -e; printf '['; hyprctl -j clients; printf ','; hyprctl -j workspaces; "
      + "printf ','; hyprctl -j monitors; printf ','; hyprctl -j activewindow; printf ']'" ]
    stdout: StdioCollector { onStreamFinished: routingQuery.output = this.text }
    onExited: function(exitCode, exitStatus) {
      if (!root.routingEnabled) return
      if (serialAtStart !== root.querySerial) { eventQueryTimer.restart(); return }
      if (exitCode !== 0) return
      try {
        root.snapshotRead(HyprlandSnapshot.parse(routingQuery.output))
      } catch (error) {
        console.warn(JSON.stringify({ event: "taskbar-routing-query-failed", error: String(error) }))
      }
    }
  }
}
