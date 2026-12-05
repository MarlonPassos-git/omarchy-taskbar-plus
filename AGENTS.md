# Omarchy Taskbar Plus

## Versions and changelog

- Use **Omarchy Taskbar Plus** in user-facing text. The installed plugin ID is
  `io.github.marlonpassos-git.omarchy-taskbar-plus`.
- Omarchy Taskbar Plus is in beta. `manifest.json` defines the development version. Keep the
  README badge and the changelog's Unreleased version in sync with it.
- Record user-facing changes under Unreleased in `CHANGELOG.md`. Verify older
  changes against Git and existing project records. Keep prior Taskbar history
  distinct from Omarchy Taskbar Plus releases.
- Move entries into a dated release section and add tag links when publishing
  an actual release. Create releases and tags only when requested.

## SonarQube Cloud

- For SonarQube requests, use organization `marlonpassos` and project
  `MarlonPassos-git_omart-taskbar-plus`. Use `master` for the published baseline
  unless the user names another branch.
- The project MCP uses OAuth (`codex mcp login sonarqube`) for read-only
  measures, findings, and Quality Gate status. Without a Sonar session, use the
  public `https://sonarcloud.io/api/measures/component`,
  `https://sonarcloud.io/api/issues/search`, and
  `https://sonarcloud.io/api/qualitygates/project_status` endpoints.
- Report the analyzed branch and distinguish missing metrics or an uncomputed
  Quality Gate from a passing result.
