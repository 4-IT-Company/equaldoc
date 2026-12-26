"""Drive NVDA over a web page with real keystrokes and record what it says.

Windows only, needs NVDA and Chrome installed, standard library only.
It takes over the keyboard: leave the computer alone while it runs.

    python drive.py <scenario> <url-or-file>     (scenarios: read, math, keys)

NVDA runs with its own throwaway settings and Chrome with a throwaway profile.
"""

import ast
import ctypes
import ctypes.wintypes as wt
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

NVDA = r"C:\Program Files\NVDA\nvda_noUIAccess.exe"  # plain nvda.exe needs elevation
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
WORK = Path(tempfile.gettempdir()) / "equaldoc-nvda"
LOG = WORK / "nvda.log"

user32 = ctypes.windll.user32

VK = {
    "ctrl": 0x11, "shift": 0x10, "alt": 0x12, "insert": 0x2D, "enter": 0x0D,
    "esc": 0x1B, "tab": 0x09, "space": 0x20, "home": 0x24, "end": 0x23,
    "noop": 0xE8, "left": 0x25, "up": 0x26, "right": 0x27, "down": 0x28,
}
EXTENDED = {"insert", "home", "end", "left", "up", "right", "down"}


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk", wt.WORD), ("wScan", wt.WORD), ("dwFlags", wt.DWORD),
                ("time", wt.DWORD), ("dwExtraInfo", ctypes.c_size_t)]


class _U(ctypes.Union):
    _fields_ = [("ki", KEYBDINPUT), ("pad", ctypes.c_byte * 32)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wt.DWORD), ("u", _U)]


def _event(name, up):
    vk = VK.get(name) or ord(name.upper())
    flags = (1 if name in EXTENDED else 0) | (2 if up else 0)
    item = INPUT(1, _U(ki=KEYBDINPUT(vk, user32.MapVirtualKeyW(vk, 0), flags, 0, 0)))
    user32.SendInput(1, ctypes.byref(item), ctypes.sizeof(item))


def window_title(handle):
    buffer = ctypes.create_unicode_buffer(512)
    user32.GetWindowTextW(handle, buffer, 512)
    return buffer.value


def window_pid(handle):
    pid = wt.DWORD()
    user32.GetWindowThreadProcessId(handle, ctypes.byref(pid))
    return pid.value


class Session:
    def __init__(self, url, synth="oneCore"):
        WORK.mkdir(exist_ok=True)
        config = WORK / "config"
        profile = WORK / "chrome"
        for folder in (config, profile):
            shutil.rmtree(folder, ignore_errors=True)
            folder.mkdir()
        LOG.unlink(missing_ok=True)
        (config / "nvda.ini").write_text(
            "schemaVersion = 2\n"
            "[general]\n\tshowWelcomeDialogAtStartup = False\n\tplayStartAndExitSounds = False\n"
            f"[speech]\n\tsynth = {synth}\n"
            "[update]\n\tautoCheck = False\n\tstartupNotification = False\n\taskedAllowUsageStats = True\n",
            encoding="utf-8")
        subprocess.Popen([NVDA, "-c", str(config), "-f", str(LOG), "-l", "12",
                          "-m", "--disable-addons"])
        self._wait_log("NVDA initialized", 40)
        self.chrome = subprocess.Popen([
            CHROME, f"--user-data-dir={profile}", "--no-first-run",
            "--no-default-browser-check", "--force-renderer-accessibility",
            "--disable-features=Translate", "--lang=en-US",
            "--window-size=1440,900", "--new-window", url])
        self.offset = 0
        self.window = self._focus_chrome()
        time.sleep(6)
        self.heard()

    def _wait_log(self, needle, seconds):
        for _ in range(seconds * 2):
            if LOG.exists() and needle in LOG.read_text("utf-8", "replace"):
                return
            time.sleep(0.5)
        raise RuntimeError(f"NVDA did not report '{needle}'")

    def _focus_chrome(self):
        for _ in range(40):
            found = []

            @ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
            def visit(handle, _):
                if user32.IsWindowVisible(handle) and window_pid(handle) == self.chrome.pid \
                        and window_title(handle):
                    found.append(handle)
                return True

            user32.EnumWindows(visit, 0)
            if found:
                _event("noop", False)  # unassigned key, lifts the foreground lock
                _event("noop", True)
                user32.SetForegroundWindow(found[0])
                time.sleep(1)
                if window_pid(user32.GetForegroundWindow()) == self.chrome.pid:
                    return found[0]
            time.sleep(0.5)
        raise RuntimeError("Could not bring the test browser to the front")

    def heard(self):
        """Return the utterances logged since the last call."""
        text = LOG.read_text("utf-8", "replace")
        new, self.offset = text[self.offset:], len(text)
        spoken = []
        for match in re.finditer(r"^Speaking (\[.*\])\s*$", new, re.M):
            parts = re.findall(r"""'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)\"""",
                               re.sub(r"\w+Command\s*\([^()]*(?:\([^()]*\))?[^()]*\)", "", match.group(1)))
            words = [ast.literal_eval(f"'{a}'") if a else b for a, b in parts]
            line = " ".join(w for w in words if w.strip()).strip()
            if line:
                spoken.append(line)
        return spoken

    def press(self, keys, wait=0.9):
        """Press a chord such as 'ctrl+home' and return what NVDA said."""
        if window_pid(user32.GetForegroundWindow()) != self.chrome.pid:
            raise RuntimeError("Test browser lost focus; stopping so no keys go elsewhere")
        names = keys.split("+")
        for name in names:
            _event(name, False)
        time.sleep(0.05)
        for name in reversed(names):
            _event(name, True)
        time.sleep(wait)
        return self.heard()

    def close(self):
        subprocess.run([NVDA, "-q"], check=False)
        subprocess.run(["taskkill", "/PID", str(self.chrome.pid), "/T", "/F"],
                       capture_output=True, check=False)


def show(label, spoken):
    print(f"[{label}] " + (" | ".join(spoken) if spoken else "(silent)"), flush=True)


def read(session, limit=220):
    """Arrow down through the page, as a first-time reader would."""
    show("ctrl+home", session.press("ctrl+home", 1.5))
    silent = repeats = 0
    last = None
    for _ in range(limit):
        spoken = session.press("down", 0.55)
        show("down", spoken)
        repeats = repeats + 1 if spoken == last else 0
        last = spoken
        if repeats >= 3:
            break
        silent = 0 if spoken else silent + 1
        if silent >= 4 or spoken == ["blank"]:
            break


def math(session, limit=220):
    """Arrow down to each equation, step inside it, and record the parts."""
    session.press("ctrl+home", 1.5)
    silent = found = 0
    for _ in range(limit):
        spoken = session.press("down", 0.55)
        silent = 0 if spoken else silent + 1
        if silent >= 4 or found >= 3:
            break
        if not any(s.startswith("figure ") and "caption" not in s for s in spoken):
            continue
        show("line", spoken)
        entered = session.press("insert+alt+m", 1.5)
        show("insert+alt+m", entered)
        if not entered or "Not math" in entered:
            continue
        found += 1
        for key in ("down", "right", "right", "down", "right", "down", "right", "up", "right", "up", "right"):
            show(key, session.press(key, 1.0))
        show("esc", session.press("esc", 1.0))


def find(session, key, pattern, limit=40):
    """Press a quick-navigation key until NVDA says something matching pattern."""
    for _ in range(limit):
        spoken = session.press(key, 0.8)
        show(key, spoken)
        if any(re.search(pattern, s, re.I) for s in spoken):
            return True
    return False


def student(session):
    """Log in as the demo student and read the lesson that has no equations."""
    if not find(session, "b", r"student"):
        return
    show("enter", session.press("enter", 8))
    show("esc", session.press("esc", 2))  # first-visit guidebook dialog
    if not find(session, "k", r"SC1001|Smart Cit"):
        return
    show("enter", session.press("enter", 6))
    if not find(session, "k", r"Technology That Helps|^.*\bread\b"):
        return
    show("enter", session.press("enter", 6))
    read(session)


def review(session):
    """Log in as the demo teaching assistant and read the review screen. Changes nothing."""
    if not find(session, "b", r"teaching assistant"):
        return
    show("enter", session.press("enter", 8))
    show("esc", session.press("esc", 2))  # first-visit guidebook dialog
    if not find(session, "k", r"Calculus II"):
        return
    show("enter", session.press("enter", 6))
    if not find(session, "k", r"RSA"):
        return
    show("enter", session.press("enter", 6))
    read(session, 90)


def keys(session, sequence):
    for chord in sequence:
        show(chord, session.press(chord, 1.2))


if __name__ == "__main__":
    scenario, target = sys.argv[1], sys.argv[2]
    if os.path.exists(target):
        target = Path(target).resolve().as_uri()
    sys.stdout.reconfigure(encoding="utf-8")
    session = Session(target)
    try:
        if scenario == "keys":
            keys(session, sys.argv[3:])
        else:
            {"read": read, "math": math, "student": student, "review": review}[scenario](session)
    finally:
        session.close()
