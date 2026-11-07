  // taskbar-menu-integration 4.0.4 panel-v3
  property bool taskbarAvailable: false
  property bool taskbarSettingsOpen: false
  property string taskbarAppId: ""
  property string taskbarAppLabel: ""
  property bool taskbarDraftPinned: false
  property bool taskbarDraftWorkspace: false
  property string taskbarError: ""
  property string taskbarRequestId: ""
  readonly property var taskbarEntry: {
    var config = root.shell ? root.shell.shellConfig : null
    var layout = config && config.bar ? config.bar.layout : null
    if (!layout) return null
    var sections = ["left", "center", "right"]
    for (var s = 0; s < sections.length; s++) {
      var entries = layout[sections[s]] || []
      for (var i = 0; i < entries.length; i++) {
        if (entries[i] && entries[i].id === "io.github.joeyvigil.taskbar") return entries[i]
      }
    }
    return null
  }
  readonly property bool taskbarOperational: root.taskbarAvailable && !!root.taskbarEntry
  readonly property var taskbarPins: {
    var result = ({})
    var apps = root.taskbarOperational ? root.taskbarEntry.apps || [] : []
    for (var i = 0; i < apps.length; i++) {
      var id = typeof apps[i] === "string" ? apps[i] : apps[i] && apps[i].desktopId
      if (id) result[String(id)] = true
    }
    return result
  }
  Connections {
    target: root
    function onOpenedChanged() {
      root.taskbarSettingsOpen = false
      if (root.opened && !taskbarProbe.running) taskbarProbe.running = true
    }
  }
  Process {
    id: taskbarProbe
    command: ["omarchy-shell", "io.github.joeyvigil.taskbar", "appState", ""]
    property string output: ""
    stdout: StdioCollector { onStreamFinished: taskbarProbe.output = text }
    onExited: function(code) {
      try {
        var state = JSON.parse(output)
        root.taskbarAvailable = code === 0 && typeof state.pinned === "boolean"
      } catch (e) { root.taskbarAvailable = false }
    }
  }
  function requestTaskbarSettings(index) {
    if (!root.taskbarOperational || root.dmenuActive || root.activeMenu !== "apps"
        || taskbarRead.running || taskbarSave.running || taskbarToggle.running) return
    var row = displayModel.get(index)
    if (!row || row.kind !== "app" || !row.appId) return
    root.cursorActive = true
    root.selectedIndex = index
    root.taskbarRequestId = row.appId
    root.taskbarAppLabel = row.label
    root.taskbarError = ""
    taskbarRead.output = ""
    taskbarRead.command = ["omarchy-shell", "io.github.joeyvigil.taskbar", "appState", row.appId]
    taskbarRead.running = true
  }
  function closeTaskbarSettings() {
    if (taskbarSave.running) return
    root.taskbarSettingsOpen = false
    keyCatcher.forceActiveFocus()
  }
  function saveTaskbarSettings() {
    if (taskbarSave.running) return
    if (root.taskbarDraftWorkspace && (!workspaceName.text.trim() || /[\u0000-\u001f\u007f,]/.test(workspaceName.text))) {
      root.taskbarError = 'Nome do workspace ' + JSON.stringify(workspaceName.text) + ': informe um nome não vazio, sem vírgulas ou caracteres de controle.'
      workspaceName.forceActiveFocus()
      return
    }
    taskbarSave.output = ""
    taskbarSave.command = ["omarchy-shell", "io.github.joeyvigil.taskbar", "configure",
      root.taskbarAppId, String(root.taskbarDraftPinned), String(root.taskbarDraftWorkspace),
      root.taskbarDraftWorkspace ? workspaceName.text : "--clear"]
    taskbarSave.running = true
  }
  Process {
    id: taskbarRead
    property string output: ""
    stdout: StdioCollector { onStreamFinished: taskbarRead.output = text }
    onExited: function(code) {
      if (!root.opened) return
      try {
        var state = JSON.parse(output)
        if (code !== 0 || typeof state.pinned !== "boolean") throw new Error("Plugin indisponível")
        root.taskbarAppId = root.taskbarRequestId
        root.taskbarDraftPinned = state.pinned
        root.taskbarDraftWorkspace = state.ownWorkspace
        workspaceName.text = state.workspace || root.taskbarAppLabel
        root.taskbarSettingsOpen = true
        pinControl.forceActiveFocus()
      } catch (e) {
        root.taskbarAvailable = false
        console.warn(JSON.stringify({ event: "taskbar-settings-read-failed", error: String(e) }))
      }
    }
  }
  Process {
    id: taskbarSave
    property string output: ""
    stdout: StdioCollector { onStreamFinished: taskbarSave.output = text }
    onExited: function(code) {
      if (code === 0 && output.trim() === "ok") root.closeTaskbarSettings()
      else root.taskbarError = "Não foi possível salvar: " + (output.trim() || "plugin indisponível")
    }
  }
  function toggleSelectedTaskbarPin() {
    if (!root.taskbarOperational || root.dmenuActive || root.activeMenu !== "apps" || !root.cursorActive
        || root.selectedIndex < 0 || root.selectedIndex >= displayModel.count
        || taskbarToggle.running || taskbarRead.running) return
    var row = displayModel.get(root.selectedIndex)
    if (!row || row.kind !== "app" || !row.appId) return
    taskbarToggle.command = ["omarchy-shell", "io.github.joeyvigil.taskbar", "toggle", row.appId]
    taskbarToggle.running = true
  }
  Process {
    id: taskbarToggle
    stdout: StdioCollector {
      onStreamFinished: {
        var result = String(text || "").trim()
        if (result !== "pinned" && result !== "unpinned")
          console.warn(JSON.stringify({ event: "taskbar-pin-toggle-failed", result: result }))
      }
    }
  }
