-- Keep the old global keyboard numbers while retaining Omarchy's
-- physical-monitor workspace ownership. Keep pre-update workspaces inside
-- the five slots reachable by each monitor's global shortcuts.
local M = {}
o.legacy_workspaces = M

local function target(number)
  local name = number <= 5 and "DP-1" or "HDMI-A-1"
  return hl.get_monitor(name)
end

local ranges = {
  { name = "DP-1", first = 1, last = 5 },
  { name = "HDMI-A-1", first = 6, last = 10 },
}

-- Runs after Omarchy reconciles monitor blocks. Renumber the workspace itself
-- so its windows, layout and monitor stay together; never overwrite a used ID.
function M.normalize()
  for _, range in ipairs(ranges) do
    local monitor = hl.get_monitor(range.name)
    if monitor then
      local first = o.workspaces.workspace_id(monitor, range.first)
      local last = o.workspaces.workspace_id(monitor, range.last)
      for _, workspace in ipairs(hl.get_workspaces()) do
        -- Hyprland 0.57 exposes an ID only for numbered workspaces.
        local workspace_id = workspace.id
        if workspace_id and workspace_id > 0 and not workspace.special
          and workspace.monitor and workspace.monitor.name == range.name
          and (workspace_id < first or workspace_id > last) then
          for id = first, last do
            if not hl.get_workspace(id) then
              hl.dispatch(hl.dsp.workspace.change_id({ workspace = tostring(workspace_id), id = id }))
              break
            end
          end
        end
      end
    end
  end
end

-- Defaults prevent a fresh login from creating a right-hand workspace "1".
for _, range in ipairs(ranges) do
  local monitor = hl.get_monitor(range.name)
  if monitor then
    for number = range.first, range.last do
      hl.workspace_rule({
        workspace = tostring(o.workspaces.workspace_id(monitor, number)),
        monitor = range.name,
        default = number == range.first,
      })
    end
  end
end

local normalization_pending = false
local function normalize_later()
  if normalization_pending then return end
  normalization_pending = true
  hl.timer(function()
    normalization_pending = false
    M.normalize()
  end, { type = "oneshot", timeout = 1 })
end

hl.on("hyprland.start", normalize_later)
hl.on("config.reloaded", normalize_later)
hl.on("monitor.added", normalize_later)
hl.on("monitor.removed", normalize_later)
-- Native navigation and applications can create another numeric workspace
-- long after startup. Defer until the compositor finishes the operation and
-- coalesce its events, including those emitted by our own renumbering.
hl.on("workspace.created", normalize_later)
hl.on("workspace.active", normalize_later)
hl.on("workspace.move_to_monitor", normalize_later)
hl.on("window.move_to_workspace", normalize_later)

function M.focus(number)
  return function()
    local monitor = target(number)
    if not monitor then return end
    hl.dispatch(o.workspaces.focus(number, monitor.name))
  end
end

function M.move(number, follow)
  return function()
    local window = hl.get_active_window()
    local monitor = target(number)
    if not window or not monitor then return end
    local from = hl.get_active_monitor()
    local previous = from and from.active_workspace
    local previous_selector = previous and (previous.id and tostring(previous.id)
      or "name:" .. previous.addressable_name)
    -- Focus first so Omarchy creates/reclaims the destination on its owner.
    hl.dispatch(o.workspaces.focus(number, monitor.name))
    local id = o.workspaces.workspace_id(monitor, number)
    hl.dispatch(hl.dsp.window.move({workspace = tostring(id), window = "address:" .. window.address, follow = follow ~= false}))
    if follow == false then
      if from then
        hl.dispatch(hl.dsp.focus({monitor = from.name}))
        if previous_selector then
          hl.dispatch(hl.dsp.focus({workspace = previous_selector}))
        end
      end
    else
      hl.dispatch(hl.dsp.focus({window = "address:" .. window.address}))
    end
  end
end

for number = 1, 10 do
  local key = "code:" .. tostring(number + 9)
  o.rebind("SUPER + " .. key, "Legacy workspace " .. number, M.focus(number))
  o.rebind("SUPER + SHIFT + " .. key, "Move window to legacy workspace " .. number, M.move(number))
  o.rebind("SUPER + SHIFT + ALT + " .. key, "Move silently to legacy workspace " .. number, M.move(number, false))
end

return M
