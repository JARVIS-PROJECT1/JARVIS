# JARVIS Desktop Companion (Windows 10/11)

1. Install Python 3.10+ on Windows.
2. Download this repository, or download desktop-companion/jarvis_desktop.py.
3. Run it with: python jarvis_desktop.py
4. Keep its window open. It displays a temporary six-digit pairing code.
5. On the deployed JARVIS website click PC LINK and enter that code.

Commands: open notepad, open calculator, open paint, open file explorer, open command prompt, open task manager, open chrome, open edge, volume up, volume down, mute.

Every action triggers a Windows confirmation dialog. The companion binds only to 127.0.0.1 and supports a fixed allowlist; it does not execute arbitrary shell commands or scripts. Closing its window disconnects it. It currently supports Windows 10/11 and requires the laptop to be on.