"""Workspace regression through a real Omarchy VM and its QMP keyboard."""

import argparse
import base64
import hashlib
import io
import json
import os
import re
import shlex
import shutil
import signal
import socket
import subprocess
import tarfile
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLUGIN_ID = json.loads((ROOT / "manifest.json").read_text())["id"]
PLUGIN_FILES = ("manifest.json", "BarWidget.qml", "AppModel.mjs", "NativeApps.qml",
                "HyprlandConnection.qml", "HyprlandSnapshot.mjs", "LICENSE")
MONITORS = ("DP-1", "HDMI-A-1")
WORKSPACE_STATE_FILE = '"${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/monitors/workspaces"'
SESSION = """set -euo pipefail
export OMARCHY_PATH=/usr/share/omarchy
export LANG=C.UTF-8 LC_ALL=C.UTF-8
export PATH=/usr/share/omarchy/bin:$PATH
export XDG_RUNTIME_DIR=/run/user/$(id -u)
export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
export HYPRLAND_INSTANCE_SIGNATURE=$(hyprctl -j instances | python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["instance"] )')
export WAYLAND_DISPLAY=$(systemctl --user show-environment | sed -n 's/^WAYLAND_DISPLAY=//p')
"""


def wait_for(description, predicate, timeout=30):
    deadline = time.monotonic() + timeout
    last_error = None
    while time.monotonic() < deadline:
        try:
            result = predicate()
            if result:
                return result
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, AssertionError) as error:
            last_error = error
        time.sleep(0.2)
    raise AssertionError(f"{description}: timed out after {timeout}s; last error: {last_error}")


def check(condition, message):
    if not condition:
        raise AssertionError(message)
    print(f"ok - {message}", flush=True)


def check_image_version(manifest):
    version = manifest.get("omarchy_version", "")
    match = re.match(r"^(\d+)\.(\d+)\.(\d+)(rc\d+)?(?=\.r|-|$)", version)
    if not match or (*map(int, match.group(1, 2, 3)), not match[4]) < (4, 6, 0, True):
        raise ValueError(f"Omarchy image version {version!r}; expected 4.6.0 or later")


def verify_image(directory):
    manifest = json.loads((directory / "image.json").read_text())
    check_image_version(manifest)
    expected = {"base.qcow2": manifest["vm"]["sha256"]}
    for line in (directory / "SHA256SUMS").read_text().splitlines():
        digest, name = line.split()
        if name in ("vmlinuz", "initrd", "cmdline", "vm-boot"):
            expected[name] = digest
    check(len(expected) == 5, "image and all four boot files have checksums")
    for name, digest in expected.items():
        with (directory / name).open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        check(actual == digest, f"verified {name}")
    return manifest


def download_image(directory, channel):
    directory.mkdir(parents=True, exist_ok=True)

    def download(url, name):
        if urllib.parse.urlparse(url).netloc != "nightly.omarchy.org" or not url.startswith("https://"):
            raise ValueError(f"image URL {url!r}: expected HTTPS on nightly.omarchy.org")
        target = directory / name
        if target.is_file():
            return
        partial = target.with_name(target.name + ".part")
        print(f"Downloading {name}…", flush=True)
        with urllib.request.urlopen(url, timeout=60) as response, partial.open("wb") as stream:
            while chunk := response.read(1024 * 1024):
                stream.write(chunk)
        partial.replace(target)

    manifest_path = directory / "image.json"
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text())
    else:
        with urllib.request.urlopen(f"https://nightly.omarchy.org/{channel}/latest.json", timeout=60) as response:
            manifest = json.load(response)
    if manifest["channel"] != channel:
        raise ValueError(f"Omarchy image channel {manifest['channel']!r} in {directory}; expected {channel!r}")
    check_image_version(manifest)
    if not manifest_path.is_file():
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    download(manifest["vm"]["url"], "base.qcow2")
    for name in ("vmlinuz", "initrd", "cmdline", "vm-boot", "SHA256SUMS"):
        download(manifest["vm"]["unpacked"] + name, name)


class VirtualMachine:
    def __init__(self, image, artifacts):
        self.image = image
        self.artifacts = artifacts
        self.state = None
        self.process = None
        self.preview_stream = None
        self.preview_viewer = None
        self.preview_log = None
        self.uuid = str(uuid.uuid4())
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            self.port = listener.getsockname()[1]

    def start(self):
        environment = dict(os.environ, SSH_PORT=str(self.port), VM_UUID=self.uuid,
                           VM_STATE_DIR=str(self.artifacts), SMP="2", MEM="4G")
        # The official launcher owns disk/NVRAM isolation and cleanup. This
        # runner only adds assertions and QMP input to its disposable guest.
        self.log = (self.artifacts / "vm-boot.log").open("w")
        self.process = subprocess.Popen(
            ["bash", str(self.image / "vm-boot"), str(self.image)],
            stdin=subprocess.DEVNULL, stdout=self.log, stderr=subprocess.STDOUT,
            env=environment,
        )
        self.state = wait_for("VM SSH key", self.find_state, 30)
        wait_for("guest SSH", lambda: self.run("printf ready", session=False), 120)
        machine_id = self.run("cat /etc/machine-id", session=False).strip()
        check(machine_id.lower() == self.uuid.replace("-", ""), "commands target this disposable VM")
        wait_for("Hyprland desktop", lambda: self.data("hyprctl -j monitors"), 120)
        wait_for("initial shell bar", lambda: self.data("omarchy-shell shell debugBarGeometry"), 90)
        check(True, "initial desktop and shell bar are ready")

    def find_state(self):
        if self.process.poll() is not None:
            raise AssertionError("official vm-boot exited; see vm-boot.log")
        return next((path for path in self.artifacts.glob("vm.*")
                     if (path / "id_ed25519").is_file()), None)

    def ssh_command(self):
        return ["ssh", "-i", str(self.state / "id_ed25519"), "-p", str(self.port),
                   "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
                   "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
                   "-o", "LogLevel=ERROR", "-o", "ConnectTimeout=2",
                   "omarchy@127.0.0.1", "bash -s"]

    def run(self, script, *, session=True, binary=False, timeout=20):
        prefix = SESSION if session else "set -euo pipefail\n"
        result = subprocess.run(self.ssh_command(), input=(prefix + script).encode(),
                                capture_output=True, timeout=timeout)
        if result.returncode:
            raise RuntimeError(f"Guest command failed: {script}\n{result.stderr.decode(errors='replace')}")
        return result.stdout if binary else result.stdout.decode()

    def data(self, command):
        return json.loads(self.run(command))

    def lua(self, code):
        result = self.run("hyprctl eval " + shlex.quote(code)).strip()
        if result != "ok":
            raise AssertionError(f"Hyprland rejected {code!r}: {result}")

    def focus_monitor(self, name):
        self.lua('hl.dispatch(hl.dsp.focus({monitor=' + json.dumps(name) + '}))')
        wait_for(f"focus on {name}", lambda: any(monitor["name"] == name and monitor["focused"]
                 for monitor in self.data("hyprctl -j monitors")))

    def start_preview(self):
        self.preview_log = (self.artifacts / "live-preview.log").open("wb")
        self.preview_stream = subprocess.Popen(
            self.ssh_command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=self.preview_log,
        )
        # grim captures the complete Wayland desktop, including both headless
        # outputs that QEMU's VNC framebuffer cannot show. JPEG frames travel
        # only from the guest to the player; the viewer sends no input back.
        script = SESSION + "while grim -t jpeg -q 65 -s 0.6 -; do sleep 0.5; done\n"
        self.preview_stream.stdin.write(script.encode())
        self.preview_stream.stdin.close()
        try:
            self.preview_viewer = subprocess.Popen(
                ["mpv", "--no-config", "--profile=low-latency", "--no-audio",
                 "--demuxer-lavf-format=mjpeg", "--demuxer-lavf-probe-info=no",
                 "--untimed", "--cache=no", "--force-window=immediate", "--keep-open=yes",
                 "--title=Taskbar E2E - ao vivo", "-"],
                stdin=self.preview_stream.stdout, stdout=self.preview_log, stderr=self.preview_log,
                start_new_session=True,
            )
        finally:
            self.preview_stream.stdout.close()
        print("Live preview opened: Taskbar E2E - ao vivo (both monitors, view only)", flush=True)

    def stop_preview(self):
        if self.preview_stream is not None:
            self.preview_stream.terminate()
            try:
                self.preview_stream.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.preview_stream.kill()
                self.preview_stream.wait()
        if self.preview_log is not None:
            self.preview_log.close()
        # mpv keeps the last frame after EOF so it can still be inspected.
        # Closing its window during the run does not stop the test.

    def key(self, *keys):
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(5)
            client.connect(str(self.state / "qmp.sock"))
            stream = client.makefile("rwb")
            json.loads(stream.readline())
            for name, args in [("qmp_capabilities", {}), ("send-key", {
                "keys": [{"type": "qcode", "data": key} for key in keys], "hold-time": 50,
            })]:
                stream.write((json.dumps({"execute": name, "arguments": args}) + "\n").encode())
                stream.flush()
                while True:
                    response = json.loads(stream.readline())
                    if "error" in response:
                        raise RuntimeError(f"QMP {name}: {response['error']}")
                    if "return" in response:
                        break

    def capture(self, name):
        for monitor in MONITORS:
            content = self.run(f"grim -o {monitor} -", binary=True)
            (self.artifacts / f"{name}-{monitor}.png").write_bytes(content)
        for name_suffix, command in {
            "monitors": "hyprctl -j monitors", "workspaces": "hyprctl -j workspaces",
            "clients": "hyprctl -j clients", "taskbar": f"omarchy-shell {PLUGIN_ID} state",
            "binds": "hyprctl -j binds", "devices": "hyprctl -j devices",
        }.items():
            (self.artifacts / f"{name}-{name_suffix}.json").write_text(self.run(command))

    def close(self):
        self.stop_preview()
        if self.process is not None:
            self.process.terminate()
            try:
                self.process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                # vm-boot's TERM trap normally stops QEMU and removes its overlay.
                # If it cannot complete, retain the state directory for diagnosis.
                self.process.kill()
                self.process.wait()
            self.log.close()


def install_fixture(vm, workspace_config):
    print("Preparing the plugin and two-monitor workspace fixture…", flush=True)
    # Stage the fixture while the shell is stopped: adding outputs and copying
    # plugin files during asynchronous startup otherwise races hot reload.
    vm.run('timeout 30 quickshell kill -p "$OMARCHY_PATH/shell" --any-display', timeout=35)
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as archive:
        for name in PLUGIN_FILES:
            archive.add(ROOT / name, arcname="plugin/" + name)
        archive.add(workspace_config, arcname="legacy_workspaces.lua")
    payload = base64.b64encode(buffer.getvalue()).decode()
    vm.run(f"""mkdir -p /tmp/taskbar-e2e
printf %s {shlex.quote(payload)} | base64 -d | tar -C /tmp/taskbar-e2e -xf -
mkdir -p "$HOME/.config/omarchy/plugins/{PLUGIN_ID}"
cp -a /tmp/taskbar-e2e/plugin/. "$HOME/.config/omarchy/plugins/{PLUGIN_ID}/"
hyprctl output create headless HDMI-A-1
hyprctl output create headless DP-1
""")
    vm.run('''cat >>"$HOME/.config/hypr/monitors.lua" <<'LUA'
hl.monitor({output="DP-1",mode="1280x720@60",position="0x0",scale=1})
hl.monitor({output="HDMI-A-1",mode="1280x720@60",position="1280x0",scale=1})
hl.monitor({output="Virtual-1",disabled=true})
LUA
hyprctl reload
''')
    check(not vm.run("hyprctl configerrors").strip(), "two-monitor fixture loads without errors")
    wait_for("exactly two test monitors", lambda: {monitor["name"] for monitor in
             vm.data("hyprctl -j monitors")} == set(MONITORS))
    vm.run(f"TASKBAR_PLUGIN_ID={shlex.quote(PLUGIN_ID)} python3 - <<'PY'\n" + """
import json
import os
from pathlib import Path
path = Path.home()/'.config/omarchy/shell.json'
config = json.loads(path.read_text())
config.setdefault('bar', {})['layout'] = {
    'left': [{'id': os.environ['TASKBAR_PLUGIN_ID'], 'apps': [],
              'workspaceActiveDot': False,
              'workspaceSlotsByMonitor': {'DP-1': [1,2,3,4,5], 'HDMI-A-1': [6,7,8,9,10]}}],
    'center': [], 'right': []}
path.write_text(json.dumps(config))
PY
""")
    # Persist the pre-fix global bindings. Installing them only with `eval`
    # lets a pending config reload replace them with per-monitor defaults.
    vm.run('''cat >"$HOME/.config/hypr/taskbar_e2e_baseline.lua" <<'LUA'
for number = 1, 10 do
  local owner = number <= 5 and "DP-1" or "HDMI-A-1"
  o.rebind("SUPER + code:" .. tostring(number + 9), "E2E baseline", o.workspaces.focus(number, owner))
end
LUA
printf '\\nrequire("hypr.taskbar_e2e_baseline")\\n' >>"$HOME/.config/hypr/hyprland.lua"
hyprctl reload
''')
    wait_for("baseline keyboard bindings", lambda: sum(binding.get("description") == "E2E baseline"
             for binding in vm.data("hyprctl -j binds")) == 10)
    print("Starting the shell with the staged plugin…", flush=True)
    vm.run("omarchy restart shell", timeout=90)
    wait_for("taskbar loaded on both monitors", lambda: len(views(vm)) == 2)


def views(vm):
    state = vm.data(f"omarchy-shell {PLUGIN_ID} state")
    return {view["screen"]: view for view in state["workspaceViews"] if view["screen"] in MONITORS}


def blocks(vm):
    rows = vm.run("cat " + WORKSPACE_STATE_FILE)
    assignments = [line.split("\t", 2) for line in rows.splitlines()]
    connectors = {connector: int(block) for block, connector, _ in assignments if connector}
    identities = {identity: int(block) for block, _, identity in assignments}
    for monitor in vm.data("hyprctl -j monitors"):
        name = monitor["name"]
        if name not in connectors:
            connectors[name] = identities[monitor["description"] or name]
    return connectors


def check_shortcuts(vm, owned_blocks, phase):
    for origin in MONITORS:
        print(f"Checking ten shortcuts from {origin}: {phase}", flush=True)
        for number in range(1, 11):
            vm.focus_monitor(origin)
            vm.key("meta_l", str(number % 10))
            owner = MONITORS[0 if number <= 5 else 1]
            expected = owned_blocks[owner] * 10 + number

            def reached():
                monitors = vm.data("hyprctl -j monitors")
                active = next(monitor for monitor in monitors if monitor["focused"])
                return active["name"] == owner and active["activeWorkspace"]["id"] == expected

            wait_for(f"{phase}: Super+{number % 10} from {origin} reaches {owner}/{expected}", reached, 15)

            def bar_reached():
                view = views(vm)[owner]
                return view["activeWorkspace"] == expected and any(
                    group["id"] == expected and group["label"] == str(number % 10)
                    and group["indicator"] == str(number % 10) for group in view["groups"])

            wait_for("bar reflects keyboard-selected workspace and label", bar_reached, 15)
    check(True, f"{phase}: all ten QMP shortcuts work from both monitors and update the bar")


def regression(vm):
    owned_blocks = blocks(vm)
    right_old = owned_blocks["HDMI-A-1"] * 10 + 1
    vm.lua('hl.dispatch(o.workspaces.focus(1, "HDMI-A-1"))')
    vm.run('setsid foot --app-id=taskbar-e2e-legacy sh -c "exec sleep infinity" >/tmp/taskbar-e2e/foot.log 2>&1 </dev/null &')
    window = wait_for("legacy window", lambda: next((client for client in vm.data("hyprctl -j clients")
                      if client["class"] == "taskbar-e2e-legacy"), None))
    address = window["address"]
    check(window["workspace"]["id"] == right_old, "fixture recreates a right-hand workspace labelled 1")
    wait_for("legacy workspace appears in the bar", lambda: any(group["id"] == right_old
             for group in views(vm)["HDMI-A-1"]["groups"]))
    check(any(group["label"] == "1" for group in views(vm)["DP-1"]["groups"]),
          "fixture reproduces duplicate label 1 across the two bars")
    # Recreate the old global bindings without normalization. QMP must prove
    # that the right-hand pill labelled 1 is unreachable through Super+1.
    vm.focus_monitor("HDMI-A-1")
    vm.key("meta_l", "1")
    wait_for("negative control: Super+1 leaves the right-hand workspace behind", lambda: any(
        monitor["name"] == "DP-1" and monitor["focused"]
        for monitor in vm.data("hyprctl -j monitors")), 15)
    check(True, "negative control reproduces the original keyboard/label mismatch")
    vm.capture("before-fix")

    vm.run('cp /tmp/taskbar-e2e/legacy_workspaces.lua "$HOME/.config/hypr/taskbar_e2e_legacy.lua"\n'
           'printf \'\\nrequire("hypr.taskbar_e2e_legacy")\\n\' >>"$HOME/.config/hypr/hyprland.lua"\n'
           'hyprctl reload')
    check(not vm.run("hyprctl configerrors").strip(), "workspace configuration loads without errors")
    first_right = owned_blocks["HDMI-A-1"] * 10 + 6

    def migrated():
        client = next(client for client in vm.data("hyprctl -j clients") if client["address"] == address)
        monitor = next(monitor for monitor in vm.data("hyprctl -j monitors") if monitor["id"] == client["monitor"])
        return client["workspace"]["id"] == first_right and monitor["name"] == "HDMI-A-1"

    wait_for("legacy window stays on the right and moves into reachable slot 6", migrated)
    wait_for("migrated window icon appears in right-hand workspace 6", lambda: any(
        group["id"] == first_right and any(value.removeprefix("0x") == address.removeprefix("0x")
                                           for value in group["addresses"])
        for group in views(vm)["HDMI-A-1"]["groups"]))
    expected_labels = {"DP-1": ["1", "2", "3", "4", "5"], "HDMI-A-1": ["6", "7", "8", "9", "0"]}
    wait_for("bars show the configured disjoint workspace ranges", lambda: all(
        [group["label"] for group in views(vm)[monitor]["groups"] if group["id"] > 0] == labels
        for monitor, labels in expected_labels.items()))
    check(True, "migration preserves the original window and removes duplicate workspace labels")
    vm.capture("after-fix")
    check_shortcuts(vm, owned_blocks, "after migration")
    vm.run("hyprctl reload\nomarchy restart shell", timeout=90)
    wait_for("bar after cold shell restart", lambda: len(views(vm)) == 2, 45)
    check(migrated(), "reload preserves the migrated window")
    check_shortcuts(vm, owned_blocks, "after Hyprland reload and shell restart")
    vm.capture("after-restart")


def runtime_workspace_regression(vm):
    owned_blocks = blocks(vm)
    for monitor, invalid_slot, valid_slots in (
        ("HDMI-A-1", 1, range(6, 11)), ("DP-1", 6, range(1, 6))
    ):
        invalid_id = owned_blocks[monitor] * 10 + invalid_slot
        app_id = "taskbar-e2e-runtime-" + monitor
        vm.focus_monitor(monitor)
        vm.run('setsid foot --app-id=' + shlex.quote(app_id)
               + ' sh -c "exec sleep infinity" >/tmp/taskbar-e2e/runtime-'
               + monitor + '.log 2>&1 </dev/null &')
        client = wait_for("runtime window on " + monitor, lambda: next(
            (client for client in vm.data("hyprctl -j clients") if client["class"] == app_id), None))
        address = client["address"]
        # Create an out-of-range workspace after normalization has finished,
        # as native navigation or an app can do during a normal session.
        selector = "address:" + address
        vm.lua('hl.dispatch(hl.dsp.window.move({workspace="' + str(invalid_id)
               + '", window="' + selector + '", follow=true})); '
               + 'assert(hl.get_window("' + selector + '").workspace.id == '
               + str(invalid_id) + ', "runtime fixture must reach the out-of-range workspace")')
        valid_ids = {owned_blocks[monitor] * 10 + slot for slot in valid_slots}

        def normalized():
            current = next((item for item in vm.data("hyprctl -j clients")
                            if item["address"] == address), None)
            if not current or current["workspace"]["id"] not in valid_ids:
                return False
            owner = next(item for item in vm.data("hyprctl -j monitors") if item["id"] == current["monitor"])
            mounted = views(vm)
            view = mounted[monitor]
            labels = [group["label"] for item in mounted.values()
                      for group in item["groups"] if group["id"] > 0]
            return (owner["name"] == monitor and view["activeWorkspace"] == current["workspace"]["id"]
                    and len(labels) == len(set(labels))
                    and all(group["id"] in valid_ids for group in view["groups"] if group["id"] > 0)
                    and any(address.removeprefix("0x") in group["addresses"] for group in view["groups"]))

        wait_for("late workspace is normalized without reload on " + monitor, normalized)
        check(True, "runtime workspace preserves its window and monitor within the configured range on " + monitor)
    vm.capture("runtime-workspaces")


def named_workspace_regression(vm):
    print("Checking named workspaces with missing connector mappings…", flush=True)
    owned_blocks = blocks(vm)
    names = {"DP-1": "PrettyZap", "HDMI-A-1": "Obsidian"}
    expected_ids = {
        monitor: [owned_blocks[monitor] * 10 + slot for slot in slots]
        for monitor, slots in {"DP-1": range(1, 6), "HDMI-A-1": range(6, 11)}.items()
    }
    original = vm.run("cat " + WORKSPACE_STATE_FILE)

    def write_state(content):
        vm.run("printf %s " + shlex.quote(content) + " >" + WORKSPACE_STATE_FILE)

    def named_views_ready():
        mounted = views(vm)
        if set(mounted) != set(MONITORS):
            return False
        for monitor, name in names.items():
            view = mounted[monitor]
            numeric = [group["id"] for group in view["groups"] if group["id"] > 0]
            named = next((group for group in view["groups"] if group["name"] == name), None)
            if numeric != expected_ids[monitor] or named is None:
                return False
            if view["activeWorkspace"] != named["id"] or not named["addresses"]:
                return False
        return True

    try:
        # Both widgets have already seen numeric workspaces. Losing the state
        # file must not make a named workspace switch either to block zero.
        write_state("")
        for monitor, name in names.items():
            vm.focus_monitor(monitor)
            vm.lua('hl.dispatch(hl.dsp.focus({workspace=' + json.dumps("name:" + name) + '}))')
            vm.run("setsid foot --app-id=" + shlex.quote("taskbar-e2e-named-" + monitor)
                   + ' sh -c "exec sleep infinity" >/tmp/taskbar-e2e/named-'
                   + monitor + '.log 2>&1 </dev/null &')
            wait_for(f"window in named workspace {name}", lambda: any(
                client["class"] == "taskbar-e2e-named-" + monitor and client["workspace"]["name"] == name
                for client in vm.data("hyprctl -j clients")))
        wait_for("named workspaces retain each monitor's numeric slots without a state file", named_views_ready)
        check(True, "entering named workspaces preserves numeric slots and app icons on both monitors")
        vm.capture("named-no-state")

        # Restart while both monitors show named workspaces: the widget must
        # resolve physical identities without a numeric workspace or cache.
        rows = []
        for line in original.splitlines():
            fields = line.split("\t")
            fields[1] = ""
            rows.append("\t".join(fields))
        write_state("\n".join(rows) + "\n")
        vm.run("omarchy restart shell", timeout=90)
        wait_for("named workspace cold start with identity-only monitor mappings", named_views_ready, 45)
        check(True, "cold restart resolves monitor identities and preserves named workspaces without duplicate numbers")
        vm.capture("named-after-restart")
    finally:
        write_state(original)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image-dir", type=Path, required=True,
                        help="verified Omarchy 4.6+ image directory; see docs/vm-poc.md")
    parser.add_argument("--download-image", action="store_true",
                        help="download an official Omarchy VM image into --image-dir before testing")
    parser.add_argument("--image-channel", choices=("stable", "edge"), default="stable",
                        help="official image channel used with --download-image (default: stable)")
    parser.add_argument("--watch", action="store_true",
                        help="open a view-only live preview of both guest monitors in mpv")
    parser.add_argument("--workspace-config", type=Path,
                        default=ROOT/"scripts/legacy-workspaces.lua",
                        help="workspace configuration to test (default: the current checkout)")
    parser.add_argument("--artifacts", type=Path,
                        default=Path.home()/".cache/omarchy-taskbar-vm/e2e-runs"/time.strftime("%Y%m%d-%H%M%S"))
    args = parser.parse_args()
    if args.watch and not shutil.which("mpv"):
        parser.error("--watch requires mpv on the host PATH")
    image = args.image_dir.expanduser().resolve()
    config = args.workspace_config.expanduser().resolve(strict=True)
    try:
        if args.download_image:
            download_image(image, args.image_channel)
        metadata = verify_image(image)
    except ValueError as error:
        parser.error(str(error))
    args.artifacts = args.artifacts.expanduser().resolve()
    args.artifacts.mkdir(parents=True, exist_ok=False)
    evidence = {"image": metadata, "workspaceConfig": str(config),
                "workspaceConfigSha256": hashlib.sha256(config.read_bytes()).hexdigest(),
                "pluginFiles": {name: hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
                                for name in PLUGIN_FILES}}
    vm = VirtualMachine(image, args.artifacts)
    def interrupt(signum, _frame):
        raise RuntimeError(f"test interrupted by signal {signum}")

    signal.signal(signal.SIGTERM, interrupt)
    try:
        vm.start()
        install_fixture(vm, config)
        if args.watch:
            vm.start_preview()
        regression(vm)
        # Keep occupied named workspaces alive while numeric workspaces are
        # created and normalized. Hyprland 0.57 gives the named ones no Lua ID.
        named_workspace_regression(vm)
        runtime_workspace_regression(vm)
        evidence["result"] = "passed"
    except (Exception, KeyboardInterrupt) as error:
        evidence.update(result="failed", error=str(error))
        try:
            vm.capture("failure")
        except Exception as diagnostic_error:
            evidence["diagnosticError"] = str(diagnostic_error)
        try:
            (args.artifacts / "user-journal.log").write_text(vm.run("journalctl --user -b --no-pager", session=False))
        except Exception as journal_error:
            evidence["journalError"] = str(journal_error)
        raise
    finally:
        (args.artifacts / "report.json").write_text(json.dumps(evidence, indent=2) + "\n")
        vm.close()
        print(f"Artifacts: {args.artifacts}", flush=True)


if __name__ == "__main__":
    main()
