#!/usr/bin/env python3
"""Mac preview of the actual offline APK. Only controls the AVD started here."""

import argparse
import fcntl
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from contextlib import suppress
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AVDS = ROOT / ".tools" / "demo-avd"
SDK = Path(os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
           or Path.home() / "Library/Android/sdk")
PACKAGE = "cn.home.toylab.debug"
IMAGE = "system-images;android-36;google_apis;arm64-v8a"


def apk_file():
    version = json.loads((ROOT / "package.json").read_text())["version"]
    package = ROOT / "release" / f"玩具实验室-{version}-离线版-arm64-debug.apk"
    if not package.is_file():
        package = ROOT / "src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk"
    if not package.is_file():
        raise RuntimeError(f"未找到 {version} 离线调试包，请解压完整交付包或运行 npm run apk。")
    return package


def run(*args, timeout=12, **options):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE,
                          timeout=timeout, **options).stdout.strip()


def available(port):
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def choose_port(phone):
    devices = run("adb", "devices").split()
    # Keep the phone and tablet in separate ranges when both are opened at once.
    for port in range(5584 if phone else 5582, 5553, -4):
        if f"emulator-{port}" not in devices and available(port) and available(port + 1):
            return port
    raise RuntimeError("找不到可用的模拟器端口。")


def stop(child):
    if child.poll() is None:
        child.terminate()
        try:
            child.wait(timeout=15)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()


def preview(phone, name, log):
    apk = apk_file()
    title = "手机竖屏" if phone else "平板横屏"
    if not shutil.which("scrcpy"):
        raise RuntimeError("请先安装 scrcpy（brew install scrcpy）。")
    if not (SDK / "emulator/emulator").is_file() or not (SDK / "platform-tools/adb").is_file():
        raise RuntimeError("请设置 ANDROID_HOME 并安装 Android Emulator 和 Platform Tools。")
    if not (AVDS / f"{name}.ini").exists():
        print("首次创建本地预览设备…", flush=True)
        if not os.environ.get("JAVA_HOME"):
            os.environ["JAVA_HOME"] = run("/usr/libexec/java_home", "-v", "17")
        run(SDK / "cmdline-tools/latest/bin/avdmanager", "create", "avd", "-n", name,
            "-k", IMAGE, "-d", "pixel_7" if phone else "pixel_tablet", input="no\n", timeout=90)

    port = choose_port(phone)
    serial = f"emulator-{port}"

    def adb(*args, **options):
        return run("adb", "-s", serial, *args, **options)

    def shell(*args):
        return adb("shell", *args)

    def ours():
        if emulator.poll() is not None:
            return False
        path = adb("emu", "avd", "path", stderr=log).splitlines()
        return path[:1] == [str(AVDS / f"{name}.avd")]

    print(f"正在启动{title}，请稍候。关闭预览窗口即可退出。", flush=True)
    emulator = subprocess.Popen(
        [SDK / "emulator/emulator", "-avd", name, "-port", str(port), "-no-window",
         "-gpu", "host", "-memory", "4096", "-no-boot-anim", "-no-snapshot", "-no-audio", "-no-metrics",
         "-camera-front", "none", "-camera-back", "none"],
        stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
    )
    try:
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            if emulator.poll() is not None:
                raise RuntimeError(f"模拟器未启动，请查看 {log.name}")
            with suppress(subprocess.SubprocessError):
                if adb("shell", "getprop", "sys.boot_completed", stderr=log) == "1" and ours():
                    break
            time.sleep(1)
        else:
            raise RuntimeError(f"模拟器启动超时，请查看 {log.name}")

        shell("settings", "put", "secure", "immersive_mode_confirmations", "confirmed")
        shell("settings", "put", "system", "screen_off_timeout", "3600000")
        shell("cmd", "connectivity", "airplane-mode", "enable")
        shell("svc", "wifi", "disable")
        shell("svc", "data", "disable")
        shell("input", "keyevent", "224")
        shell("wm", "dismiss-keyguard")
        shell("wm", "user-rotation", "lock", "0")
        current = None
        with suppress(subprocess.CalledProcessError):
            installed = shell("pm", "path", PACKAGE).removeprefix("package:")
            if installed.startswith("/data/app/") and installed.endswith("/base.apk"):
                current = shell("sha256sum", installed).partition(" ")[0]
        if current != hashlib.sha256(apk.read_bytes()).hexdigest():
            adb("install", "-r", apk, timeout=90)
        result = shell("am", "start", "-S", "-W", "--ez", "cn.home.toylab.MAC_TRACKPAD", "true",
                       "-n", PACKAGE + "/cn.home.toylab.MainActivity")
        if "Status: ok" not in result:
            raise RuntimeError(result)
        print("双指上下滑动浏览图鉴，按住拖动模拟手指，点按选择作品。", flush=True)
        mirror = subprocess.Popen(
            ["scrcpy", "-s", serial, "--window-title", "玩具实验室 · " + title,
             "--no-clipboard-autosync", "--no-audio", "--mouse=sdk", "--no-mouse-hover",
             "--max-fps=60", "--video-bit-rate=12M", "--max-size=1440" if phone else "--max-size=1600",
             "--window-height=780" if phone else "--window-width=1120"],
            stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
            env={**os.environ, "SDL_MAC_SCROLL_MOMENTUM": "1"},
        )
        try:
            if mirror.wait():
                raise RuntimeError(f"预览窗口意外退出，请查看 {log.name}")
        finally:
            stop(mirror)
    finally:
        try:
            if ours():
                adb("emu", "kill")
                emulator.wait(timeout=22)
        except (OSError, subprocess.SubprocessError):
            pass
        finally:
            stop(emulator)


def interrupted(*_):
    raise KeyboardInterrupt


def main():
    parser = argparse.ArgumentParser(description="玩具实验室 Mac 触控板预览")
    parser.add_argument("mode", choices=["phone", "tablet"])
    phone = parser.parse_args().mode == "phone"
    name = "ToyLab_Phone" if phone else "ToyLab_Pad"
    AVDS.mkdir(parents=True, exist_ok=True)
    os.environ.update(ANDROID_HOME=str(SDK), ANDROID_AVD_HOME=str(AVDS),
                      PATH=f"{SDK}/platform-tools:/opt/homebrew/bin:/usr/local/bin:{os.environ['PATH']}")
    signal.signal(signal.SIGHUP, interrupted)
    signal.signal(signal.SIGTERM, interrupted)
    with (AVDS / f"{name}.log").open("a") as log:
        try:
            fcntl.flock(log, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("这个预览窗口已在运行。") from None
        log.truncate(0)
        preview(phone, name, log)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit(f"预览失败，{error}")
