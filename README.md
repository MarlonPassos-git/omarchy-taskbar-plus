<p align="center">
  <img src="docs/omarchy-taskbar-plus.png" alt="Omarchy Taskbar Plus icon" width="144">
</p>

<h1 align="center">Omarchy Taskbar Plus</h1>

<p align="center">Pin apps and switch workspaces from the Omarchy bar.</p>

<p align="center">
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/0.4.3--beta.1-prerelease-blue" alt="0.4.3-beta.1"></a>
  <a href="https://github.com/MarlonPassos-git/omarchy-taskbar-plus/actions/workflows/ci.yml"><img src="https://github.com/MarlonPassos-git/omarchy-taskbar-plus/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="https://sonarcloud.io/summary/overall?id=MarlonPassos-git_omart-taskbar-plus&amp;branch=master"><img src="https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&amp;branch=master&amp;metric=security_rating" alt="SonarQube Cloud security rating"></a>
  <a href="https://sonarcloud.io/summary/overall?id=MarlonPassos-git_omart-taskbar-plus&amp;branch=master"><img src="https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&amp;branch=master&amp;metric=sqale_rating" alt="SonarQube Cloud maintainability rating"></a>
</p>

<p align="center">The first release is in development.</p>

<p align="center">
  <img src="docs/bar.png" alt="Omarchy Taskbar Plus showing an open app inside its workspace indicator">
</p>

## Features

- Keep favorite apps one click away and cycle through their open windows.
- Switch workspaces by clicking their indicators and see the open apps on each monitor.
- Route new windows for selected apps to named workspaces, including terminal and web apps.

## Requirements

- [Omarchy](https://github.com/omacom/omarchy/releases/tag/v4.6.0) >= 4.6.0

## Install

```bash
omarchy plugin add https://github.com/MarlonPassos-git/omarchy-taskbar-plus.git --enable --yes
omarchy bar move io.github.marlonpassos-git.omarchy-taskbar-plus --section left
```

If you installed an earlier beta, [migrate your existing widget settings](docs/configuration.md#migrate-from-an-earlier-beta).

## Usage

Click an app to launch or focus it. Click again to cycle through its windows,
or use middle or right click to open a new instance.

Pin an app by its desktop entry ID, without the `.desktop` suffix.

```bash
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus pin obsidian
```

See [Configuration](docs/configuration.md#from-the-command-line) for unpinning
and dedicated workspaces, [Development](docs/development.md) for contributing,
and the [taskbar comparison](docs/upstream-comparison.md) for other options.

## Remove

Back up the widget entry in `~/.config/omarchy/shell.json` first if you want to
keep its pins and workspace rules.

```bash
omarchy plugin remove io.github.marlonpassos-git.omarchy-taskbar-plus
```

## Changelog

See the [changelog](CHANGELOG.md) for the upcoming beta and its Taskbar history.

## License

Omarchy Taskbar Plus is an independent fork of [Joey Vigil's Taskbar](https://github.com/joeyvigil/omarchy-taskbar)
and is available under the [MIT license](LICENSE).
