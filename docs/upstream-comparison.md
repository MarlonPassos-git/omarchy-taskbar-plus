# Taskbar Plus compared with Omarchy and marketplace plugins

Taskbar Plus suits people who want to keep an app one click away when it is closed, give its new windows a predictable destination, and see where its open windows are on the bar. You can use each feature independently.

Take YouTube. Omarchy 4.5 already binds `Super+Shift+Y` to its YouTube web app. Assign that web app to a named workspace such as `Video` in Plus. Whenever the shortcut, launcher, or terminal opens a **new matching window**, Plus sends it to `Video`. You can open several windows there, share the workspace with another app, or move a window elsewhere by hand. Pin YouTube as well if you want its launcher visible when closed. With workspace indicators enabled, its running icon appears inside the workspace where the window actually lives. An ordinary YouTube tab in a shared browser window has no separate window for Hyprland to place. [Omarchy's default app shortcuts](https://github.com/omacom/omarchy/blob/v4.5.0/default/hypr/bindings/applications.lua) · [Configure pins and routing](configuration.md#independent-workspace-rules)

## What comes from Omarchy and the original Taskbar?

| Option | What you get | When to choose it |
|---|---|---|
| Omarchy 4.5 Workspaces | Per-monitor workspace numbers, scroll to switch, and a layout indicator you can click to change layout. | You navigate by workspace and want the stock layout controls. [Workspaces widget](https://github.com/omacom/omarchy/blob/v4.5.0/shell/plugins/bar/widgets/Workspaces.qml) |
| Omarchy 4.5 Dock | Pinned and running apps, launch and focus actions, and drag to reorder on floating workspaces. | You use floating workspaces and want favorite launchers there. [Dock](https://github.com/omacom/omarchy/tree/v4.5.0/shell/plugins/dock) |
| Joey Vigil's Taskbar | Pinned launchers in the bar, running indicators, launch or focus, click again to cycle windows, and Omarchy web-app matching. A searchable `+` picker adds pins, and right-click actions reorder or remove them. | You want an app strip and prefer to manage favorites directly from it. [Original Taskbar](https://github.com/joeyvigil/omarchy-taskbar/tree/f8b17ca5e4d7091972d6299d21275c8b3913a7e5) |
| Taskbar Plus (this fork, 0.4.3) | Closed pins beside per-monitor workspace indicators, open app icons grouped inside them, and independent named-workspace rules. Clicking a group switches workspace. The classic app strip is still available. | You launch from several places and want the same destination each time. Manage pins and rules with the Taskbar commands on 4.5. [Configuration and CLI](configuration.md#from-the-command-line) |

Plus retains Joey's plugin ID and settings format. The original Taskbar and Plus cannot run side by side. In Plus, right-clicking a launcher opens a new instance. The Apps-menu pinning shortcuts shown in older Plus screenshots require the legacy menu patch for Omarchy 4.0.4-1. [Installation and compatibility](../README.md#install) · [Legacy menu integration](configuration.md#legacy-menu-patch-and-reversal)

## Marketplace snapshot, 30 November 2026

The marketplace catalog generated at 15:24 UTC contained **7,195 listings** (7,152 community and 43 built-in). **Eight** community listings contained `taskbar` in their display name, ignoring case. All eight carried the marketplace status *Available*. The first table below covers all eight. The second adds selected plugins that overlap in workflow under other names. This fork shares Joey's ID; the separately listed **Taskbar+** belongs to **jmr85**. [Marketplace catalog](https://plugins.omarchy.org/catalog.json)

The dates below are the catalog's repository update dates (UTC). Six of the eight taskbar repositories show a November update. The other two, Joey Vigil’s and marcho78’s, show September updates. Activity can include documentation changes. They do not establish ongoing support or compatibility with Omarchy 4.5. Feature descriptions come from the listings and linked projects.

### All eight taskbar listings

| Project | Workflow | Listed version | Repository updated |
|---|---|---|---|
| [Taskbar (joeyvigil)](https://github.com/joeyvigil/omarchy-taskbar/tree/f8b17ca5e4d7091972d6299d21275c8b3913a7e5) | The upstream app strip and pin picker described above. | 0.4.2 | 2026-09-29 |
| [Taskbar+ (jmr85)](https://github.com/jmr85/omarchy-taskbar-plus/tree/f668bc090f1f4ccda239877ca2b6908c01e29076) | Another fork of Joey’s Taskbar. Hover for a window list, scroll to cycle, or move selected windows to a workspace. | 1.0.0 | 2026-11-23 |
| [Omarchy Taskbar (gsus67)](https://github.com/gsus67/omarchy-taskbar/tree/919ca960d687b6e033c0ae6cc86795edf5046eb8) | Pinned and running apps on any screen edge or alongside the Omarchy bar. Supports imported launchers. | 1.0.1 | 2026-11-23 |
| [Taskbar (0xEsmail)](https://github.com/0xEsmail/omarchy-taskbar/tree/cca7ddedb334239b3c45290e93f9b6fc11f63a1e) | Windows-style pinned and running apps, thumbnail previews, jump lists, and click to minimize. | 1.0.0 | 2026-11-21 |
| [Taskbar (marcho78)](https://github.com/marcho78/omarchy-taskbar/tree/a0d255b6434561c9aae1e91c219d8ae4178393e8) | One chip per open window. Click the focused window to minimize it to a scratchpad and click again to restore it. | 0.1.0 | 2026-09-14 |
| [Workspace Taskbar (rahulcodepython)](https://github.com/rahulcodepython/omarchy-workspace-taskbar/tree/f4edd755d1e6853f7c92567a63fe1efb4c262e71) | Open windows on the active workspace, with click-to-focus and centering for scrolling layouts. | 1.0.0 | 2026-11-07 |
| [Workspace Taskbar (slinn-01)](https://github.com/slinn-01/omarchy-taskbar/tree/f9c3ed494b7e7b1d51a938890a3ade00b7242bc3) | A bottom bar grouping open windows by workspace. Clicking an icon jumps to that window. | 0.1.1 | 2026-11-05 |
| [Blue View Taskbar (frank-blueview-ai)](https://github.com/frank-blueview-ai/omarchy-lockable-taskbar/tree/ca71b14117416e8439e12d88d2610437c477c461) | A taskbar with a persistent layout lock. | 1.0.1 | 2026-11-23 |

### Alternatives for workspace navigation and app placement

| Project | Workflow | Listed version | Repository updated |
|---|---|---|---|
| [Workspaces with Window Icons (deda)](https://github.com/deda/omarchy-workspaces-icons/tree/5d3fd95f5ce6d6a0bb37b5bde262f8f550881b1b) | Per-monitor workspace numbers with an icon for each window. Choose it if seeing which apps are on each workspace is enough. | 1.3.0 | 2026-11-12 |
| [Hotbar (GreyforgeLabs)](https://github.com/GreyforgeLabs/omarchy-hotbar/tree/4adbef5f172310294314747bd8d568da00e690a7) | Fixed launcher slots, a drawer for other running apps, and activation by slot number for keyboard bindings. | 0.4.0 | 2026-10-26 |
| [OmaHarbor (anelcelik)](https://github.com/anelcelik/omaharbor/tree/a29f2185d17db74d26767f1ff850a34339b1dc37) | Combines a workspace switcher with pins and previews. Its context menu chooses a destination for one new instance. | 1.0.0 | 2026-08-22 |
| [Workspace Pins (jcarcinogen)](https://github.com/jcarcinogen/OmaValet/tree/29572a8075a20a497b41333847de4c1a435f74c8) | Routes new windows to assigned numbered workspaces alongside your existing switcher. Includes window identification, undo, and optional login launch. | 0.6.1 | 2026-10-16 |
| [Tile Manager (jethrojones)](https://github.com/jethrojones/tile-manager/tree/8df280cadf164fad7f2c8715d981c966d0d31f32) | Names workspace slots and assigns apps using generated Hyprland rules. Middle-click a workspace to launch its assigned apps together. | 1.1.0 | 2026-09-01 |
| [Homing (reinierbutot)](https://github.com/reinierbutot/omarchy-homing/tree/78954adabb049a7ce28a8b8fa8af0c2066c92388) | Creates a persistent assignment from the focused window and moves it immediately. Supports custom workspace names and separate Chromium profiles. | 1.2.0 | 2026-08-27 |
| [Omarchy Workspace Manager (mangoleaf)](https://github.com/mangoleaf/omarchy-workspace-manager-plugin/tree/a6c4812cd460b7c3b14fe729c9c66834e48a278a) | Named workspaces, monitor assignments, hotkeys, and app rules in one editor. Reassigning an app can also move its already-open windows. | 1.10.2 | 2026-09-30 |

## Ideas worth integrating

1. **Bring app assignment back to the bar on Omarchy 4.5.** Joey’s searchable picker already solves app selection. A Plus picker could reuse the shell menu and offer two independent controls, *Pin launcher* and *Open new windows on workspace*, backed by the existing `configure` command. This would make the YouTube setup discoverable and avoid patching the packaged Apps menu. [Omarchy menu selector](https://github.com/omacom/omarchy/blob/v4.5.0/bin/omarchy-menu-select) · [Plus command contract](configuration.md#from-the-command-line)
2. **Let the user identify a running window when matching fails.** Workspace Pins and Tile Manager let users select an actual window. That would help when a desktop entry and its Hyprland class disagree. Show the detected class before saving, especially when multiple web apps share a browser class. [Workspace Pins](https://github.com/jcarcinogen/OmaValet) · [Plus matching overrides](configuration.md#pinned-entries)
