#!/usr/bin/env python3
"""Patch the Omarchy 4.0.4 Apps menu for Taskbar pins and workspace settings."""

import argparse
import difflib
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

MENU = Path('/usr/share/omarchy/shell/plugins/menu/Menu.qml')
STATE = Path.home() / '.local/state/omarchy-taskbar/menu-integration'
BACKUP = STATE / 'Menu.qml.original'
RECORD = STATE / 'state.json'
VERSION = '4.0.4-1'
LEGACY_MARKER = '// taskbar-menu-integration 4.0.4'
MARKER = LEGACY_MARKER + ' panel-v3'
TEMPLATES = Path(__file__).parent / 'menu'


def fail(message):
    raise SystemExit(f'menu-integration: {message}')


def replace_once(source, before, after):
    if source.count(before) != 1:
        fail(f'incompatible Menu.qml: expected one occurrence of {before[:60]!r}')
    return source.replace(before, after, 1)


def legacy_patch(source):
    if LEGACY_MARKER in source:
        fail('Menu.qml already contains the Taskbar integration')
    source = replace_once(source,
        '  property bool deleteConfirmOpen: false\n',
        '''  // taskbar-menu-integration 4.0.4
  readonly property var taskbarPins: {
    var config = root.shell ? root.shell.shellConfig : null
    var layout = config && config.bar ? config.bar.layout : null
    var sections = ["left", "center", "right"]
    var result = ({})
    if (!layout) return result
    for (var s = 0; s < sections.length; s++) {
      var entries = layout[sections[s]] || []
      for (var i = 0; i < entries.length; i++) {
        var widget = entries[i]
        if (!widget || widget.id !== "io.github.joeyvigil.taskbar") continue
        var apps = widget.apps || []
        for (var j = 0; j < apps.length; j++) {
          var id = typeof apps[j] === "string" ? apps[j] : apps[j] && apps[j].desktopId
          if (id) result[String(id)] = true
        }
      }
    }
    return result
  }

  function toggleSelectedTaskbarPin() {
    if (root.dmenuActive || root.activeMenu !== "apps" || !root.cursorActive
        || root.selectedIndex < 0 || root.selectedIndex >= displayModel.count
        || taskbarToggle.running) return
    var row = displayModel.get(root.selectedIndex)
    if (!row || row.kind !== "app" || !row.appId) return
    taskbarToggle.command = ["omarchy-shell", "io.github.joeyvigil.taskbar", "toggle", row.appId]
    taskbarToggle.running = true
  }

  Process {
    id: taskbarToggle
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: {
        var result = String(text || "").trim()
        if (result !== "pinned" && result !== "unpinned")
          console.warn("taskbar: pin toggle failed: " + result)
      }
    }
  }

  property bool deleteConfirmOpen: false
''')
    source = replace_once(source,
        '          if (event.key === Qt.Key_Delete) {\n',
        '''          if (event.key === Qt.Key_P && event.modifiers === Qt.ControlModifier) {
            root.toggleSelectedTaskbarPin()
            event.accepted = true
          } else if (event.key === Qt.Key_Delete) {
''')
    source = replace_once(source,
        '              readonly property bool isApp: row.kind === "app"\n',
        '''              readonly property bool isApp: row.kind === "app"
              readonly property bool taskbarPinned: row.isApp && !!root.taskbarPins[row.appId]
''')
    source = replace_once(source,
        '              Row {\n                id: trail\n',
        '''              Row {
                id: trail
''')
    source = replace_once(source,
        '                spacing: 0\n\n                Text {\n                  textFormat: Text.PlainText\n                  visible: false\n',
        '''                spacing: 0

                Text {
                  textFormat: Text.PlainText
                  visible: row.taskbarPinned
                  text: "📌"
                  color: row.hasCursor ? root.selectedText : root.foreground
                  font.pixelSize: Style.font.bodySmall
                  anchors.verticalCenter: parent.verticalCenter
                }

                Text {
                  textFormat: Text.PlainText
                  visible: false
''')
    return source


def patch(source):
    source = legacy_patch(source)
    start = source.index('  ' + LEGACY_MARKER)
    end = source.index('  property bool deleteConfirmOpen: false', start)
    source = source[:start] + (TEMPLATES / 'settings-state.qml').read_text() + '\n' + source[end:]
    source = replace_once(source, '        Keys.onPressed: function(event) {\n',
        '        Keys.onPressed: function(event) {\n'
        '          if (root.taskbarSettingsOpen) { event.accepted = true; return }\n')
    source = replace_once(source,
        '          if (event.key === Qt.Key_P && event.modifiers === Qt.ControlModifier) {\n',
        '          if (event.key === Qt.Key_P && event.modifiers === (Qt.ControlModifier | Qt.ShiftModifier)) {\n'
        '            root.requestTaskbarSettings(root.selectedIndex)\n'
        '            event.accepted = true\n'
        '          } else if (event.key === Qt.Key_P && event.modifiers === Qt.ControlModifier) {\n')
    source = replace_once(source, '      Column {\n        anchors.fill: parent\n',
        (TEMPLATES / 'settings-panel.qml').read_text() + '\n      Column {\n        anchors.fill: parent\n'
        '        enabled: !root.taskbarSettingsOpen\n')
    source = replace_once(source, '                width: Style.space(14)\n',
        '                width: implicitWidth\n')
    source = replace_once(source, '              MouseArea {\n                id: mouseArea\n',
        '''              Button {
                id: appSettingsButton
                z: 2
                visible: row.isApp && root.taskbarOperational && !root.taskbarSettingsOpen
                  && root.taskbarEntry && root.taskbarEntry.showAppSettingsButton !== false
                  && (row.hasCursor || mouseArea.containsMouse || settingsHover.hovered)
                text: "⋯"
                width: Style.space(28)
                height: Style.space(28)
                anchors.right: parent.right
                anchors.rightMargin: root.rowReservedBorderRight + Style.space(6)
                anchors.verticalCenter: parent.verticalCenter
                foreground: row.hasCursor ? root.selectedText : root.foreground
                accent: root.selectedText
                fontFamily: root.fontFamily
                onClicked: root.requestTaskbarSettings(row.index)
                HoverHandler { id: settingsHover }
              }
              PanelToolTip {
                visible: row.isApp && !root.taskbarSettingsOpen && mouseArea.containsMouse
                text: "Enter / Abrir"
                  + (root.taskbarOperational ? "\\nCtrl+P / " + (row.taskbarPinned ? "Desfixar" : "Fixar")
                    + "\\nCtrl+Shift+P / Configurar" : "")
                  + "\\nDelete / Desinstalar"
              }
              MouseArea {
                id: mouseArea
''')
    source = replace_once(source,
        '                anchors.rightMargin: root.rowReservedBorderRight + Style.space(8)\n'
        '                y: contentColumn.y + labelText.y + (labelText.height - height) / 2\n',
        '                anchors.rightMargin: root.rowReservedBorderRight + (row.isApp && root.taskbarEntry\n'
        '                  && root.taskbarEntry.showAppSettingsButton !== false ? Style.space(40) : Style.space(8))\n'
        '                y: contentColumn.y + labelText.y + (labelText.height - height) / 2\n')
    source = replace_once(source, '  property int cardWidth: Math.min(root.dmenuActive ?',
        '  property int cardWidth: Math.min(root.taskbarSettingsOpen ? Style.space(420) : root.dmenuActive ?')
    source = replace_once(source, '  function cancel() {\n',
        '  function cancel() {\n    if (root.taskbarSettingsOpen) { root.closeTaskbarSettings(); return }\n')
    source = replace_once(source, '  property int cardHeight: root.dmenuActive\n',
        '  property int cardHeight: root.taskbarSettingsOpen ? Math.max(Style.space(390), settingsContent.implicitHeight + Style.space(60)) : root.dmenuActive\n')
    return source


def panel_v2_patch(source):
    """Reproduce the shipped panel patch exactly for a managed upgrade."""
    updated = patch(source)
    updated = replace_once(updated, MARKER, LEGACY_MARKER + ' panel-v2')
    return replace_once(updated, (TEMPLATES / 'settings-panel.qml').read_text(),
                        (TEMPLATES / 'previous/settings-panel-v2.qml').read_text())


def patch_input(original):
    """Upgrade only the exact recorded output, deriving from the original backup."""
    if LEGACY_MARKER.encode() not in original:
        return original
    if not RECORD.exists() or not BACKUP.exists():
        fail('patched menu has no recorded installation')
    record = json.loads(RECORD.read_text())
    if digest(original) != record['patchedSha256']:
        fail('installed menu changed since setup; refusing to overwrite it')
    backup = BACKUP.read_bytes()
    if digest(backup) != record['originalSha256']:
        fail('backup checksum mismatch')
    known = [legacy_patch(backup.decode()).encode(), panel_v2_patch(backup.decode()).encode(),
             patch(backup.decode()).encode()]
    if original not in known:
        fail('recorded patch is not a known integration version')
    return backup


def digest(data):
    return hashlib.sha256(data).hexdigest()


def installed_version():
    completed = subprocess.run(['pacman', '-Q', 'omarchy'], capture_output=True, text=True, check=True)
    if completed.stdout.strip() != f'omarchy {VERSION}':
        fail(f'expected Omarchy {VERSION}; found {completed.stdout.strip()}')


def install(data):
    with tempfile.NamedTemporaryFile(mode='wb', prefix='taskbar-menu-', delete=False) as staging:
        staging.write(data)
        path = Path(staging.name)
    try:
        subprocess.run(['pkexec', '/usr/bin/install', '-m', '0644', str(path), str(MENU)], check=True)
    finally:
        path.unlink(missing_ok=True)


def validate_qml(data):
    with tempfile.TemporaryDirectory(prefix='taskbar-menu-check-') as directory:
        result = Path(directory) / 'Menu.qml'
        result.write_bytes(data)
        subprocess.run(['qmllint', str(result)], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['check', 'apply', 'revert'])
    parser.add_argument('--source', type=Path, default=MENU, help='Menu.qml copy for check')
    args = parser.parse_args()
    if args.action != 'check' and args.source != MENU:
        fail('--source is only valid with check')
    installed_version()
    original = args.source.read_bytes()

    if args.action == 'check':
        updated = patch(patch_input(original).decode()).encode()
        validate_qml(updated)
        print('Compatible; patched temporary copy passed qmllint')
        print(''.join(difflib.unified_diff(original.decode().splitlines(True), updated.decode().splitlines(True),
                                            fromfile='Menu.qml', tofile='Menu.qml.patched')))
        return

    if args.action == 'apply':
        base = patch_input(original)
        updated = patch(base.decode()).encode()
        validate_qml(updated)
        if original == updated:
            print('Already applied')
            return
        if RECORD.exists() and LEGACY_MARKER.encode() not in original:
            fail('existing setup state requires review before applying')
        STATE.mkdir(parents=True, exist_ok=True)
        if BACKUP.exists():
            if digest(BACKUP.read_bytes()) != digest(base):
                fail('existing backup differs from installed menu')
        else:
            BACKUP.write_bytes(base)
        install(updated)
        RECORD.write_text(json.dumps({'originalSha256': digest(base), 'patchedSha256': digest(updated)}, indent=2) + '\n')
        print(f'Applied; backup: {BACKUP}')
        return

    if not BACKUP.exists() or not RECORD.exists():
        fail('no recorded installation to revert')
    record = json.loads(RECORD.read_text())
    if digest(original) != record['patchedSha256']:
        fail('installed menu changed since setup; refusing to overwrite it')
    backup = BACKUP.read_bytes()
    if digest(backup) != record['originalSha256']:
        fail('backup checksum mismatch')
    install(backup)
    RECORD.unlink()
    BACKUP.unlink()
    print('Restored original Menu.qml')


if __name__ == '__main__':
    main()
