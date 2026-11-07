      FocusScope {
        id: taskbarPanel
        anchors.fill: parent
        visible: root.taskbarSettingsOpen
        z: 30
        Keys.onPressed: function(event) {
          if (event.key === Qt.Key_Escape) root.closeTaskbarSettings()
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
