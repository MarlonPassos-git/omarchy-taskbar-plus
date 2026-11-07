      FocusScope {
        id: taskbarPanel
        anchors.fill: parent
        visible: root.taskbarSettingsOpen
        z: 30
        function moveFocus(direction) {
          var controls = [pinControl, workspaceControl, workspaceName, saveSettings, cancelSettings]
          var current = -1
          for (var i = 0; i < controls.length; i++) {
            if (controls[i].activeFocus) { current = i; break }
          }
          for (var step = 1; step <= controls.length; step++) {
            var next = (current + direction * step + controls.length) % controls.length
            if (controls[next].enabled) {
              controls[next].forceActiveFocus()
              return
            }
          }
        }
        function handleNavigation(event, editingText) {
          var control = event.modifiers === Qt.ControlModifier
          var plain = event.modifiers === Qt.NoModifier && !editingText
          var forward = event.key === Qt.Key_J || (plain && event.key === Qt.Key_L)
          var backward = event.key === Qt.Key_K || (plain && event.key === Qt.Key_H)
          if ((plain || control) && (forward || backward)) {
            taskbarPanel.moveFocus(forward ? 1 : -1)
            return true
          }
          if (plain && event.key === Qt.Key_I && workspaceName.enabled) {
            workspaceName.forceActiveFocus()
            return true
          }
          return false
        }
        Keys.onPressed: function(event) {
          if (!taskbarPanel.handleNavigation(event, workspaceName.activeFocus)
              && event.key === Qt.Key_Escape) root.closeTaskbarSettings()
          event.accepted = true
        }
        Rectangle { anchors.fill: parent; color: root.scrim }
        MouseArea { anchors.fill: parent; onClicked: root.closeTaskbarSettings() }
        BorderSurface {
          anchors.centerIn: parent
          width: Math.min(parent.width - Style.space(32), Style.space(400))
          height: settingsContent.implicitHeight + Style.space(36)
          padding: Style.space(18)
          color: root.background
          radius: root.cornerRadius
          borderSpec: Border.flat(root.selectedText, Style.normalBorderWidth)
          MouseArea { anchors.fill: parent; onClicked: {} }
          Column {
            id: settingsContent
            anchors.fill: parent
            anchors.margins: Style.space(18)
            spacing: Style.space(10)
            Text {
              width: parent.width
              textFormat: Text.PlainText
              text: root.taskbarAppLabel
              color: root.foreground
              font.family: root.fontFamily
              font.pixelSize: Style.font.title
              elide: Text.ElideRight
            }
            Toggle {
              id: pinControl
              width: parent.width
              label: "Fixado na taskbar"
              checked: root.taskbarDraftPinned
              enabled: !taskbarSave.running
              foreground: root.foreground
              accent: root.selectedText
              fontFamily: root.fontFamily
              onClicked: root.taskbarDraftPinned = !root.taskbarDraftPinned
              KeyNavigation.tab: workspaceControl
              KeyNavigation.backtab: cancelSettings
            }
            Toggle {
              id: workspaceControl
              width: parent.width
              label: "Usar workspace próprio"
              checked: root.taskbarDraftWorkspace
              enabled: !taskbarSave.running
              foreground: root.foreground
              accent: root.selectedText
              fontFamily: root.fontFamily
              onClicked: root.taskbarDraftWorkspace = !root.taskbarDraftWorkspace
              KeyNavigation.tab: workspaceName
              KeyNavigation.backtab: pinControl
            }
            Text {
              textFormat: Text.PlainText
              text: "Nome do workspace"
              color: root.foreground
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }
            TextField {
              id: workspaceName
              width: parent.width
              enabled: root.taskbarDraftWorkspace && !taskbarSave.running
              opacity: enabled ? 1 : 0.45
              foreground: root.foreground
              accent: root.selectedText
              font.family: root.fontFamily
              // Intercept only modified navigation here: unmodified h/j/k/l/i
              // belong to the name, including the text field's cursor commands.
              Keys.onPressed: function(event) {
                event.accepted = taskbarPanel.handleNavigation(event, true)
              }
              KeyNavigation.tab: saveSettings
              KeyNavigation.backtab: workspaceControl
            }
            Text {
              width: parent.width
              visible: root.taskbarError !== ""
              textFormat: Text.PlainText
              text: root.taskbarError
              color: Color.urgent
              wrapMode: Text.WordWrap
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }
            Row {
              spacing: Style.space(10)
              Button {
                id: saveSettings
                text: "Salvar"
                focusable: true
                enabled: !taskbarSave.running
                foreground: root.foreground
                accent: root.selectedText
                fontFamily: root.fontFamily
                onClicked: root.saveTaskbarSettings()
                KeyNavigation.tab: cancelSettings
                KeyNavigation.backtab: workspaceName
              }
              Button {
                id: cancelSettings
                text: "Cancelar"
                focusable: true
                enabled: !taskbarSave.running
                foreground: root.foreground
                accent: root.selectedText
                fontFamily: root.fontFamily
                onClicked: root.closeTaskbarSettings()
                KeyNavigation.tab: pinControl
                KeyNavigation.backtab: saveSettings
              }
            }
          }
        }
      }
