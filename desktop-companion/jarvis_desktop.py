"""Permission-based JARVIS companion for Windows 10/11."""
import json, os, secrets, subprocess, threading, tkinter as tk, shutil
from tkinter import messagebox
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
import webbrowser
HOST, PORT = "127.0.0.1", 8765
PAIR_CODE = f"{secrets.randbelow(1_000_000):06d}"
SESSION_TOKEN = None
PAIR_ATTEMPTS = 0
ROOT = None

def launch_chrome():
    roots = [os.environ.get("PROGRAMFILES", r"C:\Program Files"),
             os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"),
             os.environ.get("LOCALAPPDATA", "")]
    for root in roots:
        path = os.path.join(root, "Google", "Chrome", "Application", "chrome.exe")
        if os.path.isfile(path):
            subprocess.Popen([path], shell=False); return
    raise RuntimeError("Chrome was not found in standard install locations.")

def perform(action, args):
    if action == "launch_app":
        name = str(args.get("name", "")).strip().lower()
        commands = {
            "notepad": ["notepad.exe"], "calculator": ["calc.exe"],
            "paint": ["mspaint.exe"], "explorer": ["explorer.exe"],
            "command prompt": ["cmd.exe"], "task manager": ["taskmgr.exe"],
            "snipping tool": ["snippingtool.exe"], "powershell": ["powershell.exe"],
            "word": ["WINWORD.EXE"], "excel": ["EXCEL.EXE"],
            "powerpoint": ["POWERPNT.EXE"], "outlook": ["OUTLOOK.EXE"],
            "vscode": ["Code.exe"], "visual studio code": ["Code.exe"],
            "notepad++": ["notepad++.exe"], "vlc": ["vlc.exe"],
            "spotify": ["Spotify.exe"],
            "zoom": ["Zoom.exe"], "obs": ["obs64.exe"],
            "roblox": ["RobloxPlayerBeta.exe"]
        }
        protocols = {
            "edge": "microsoft-edge:", "whatsapp": "whatsapp:",
            "teams": "msteams:", "microsoft teams": "msteams:",
            "settings": "ms-settings:", "windows settings": "ms-settings:",
            "camera": "microsoft.windows.camera:", "photos": "ms-photos:",
            "spotify": "spotify:", "discord": "discord:"
        }
        if name == "chrome":
            launch_chrome()
        elif name in protocols:
            os.startfile(protocols[name])
        elif name in commands:
            executable = commands[name][0]
            found = shutil.which(executable)
            if found:
                subprocess.Popen([found], shell=False)
            else:
                try: os.startfile(executable)
                except OSError: raise RuntimeError(name.title() + " was not found. Make sure it is installed.")
        else:
            raise ValueError("That app is not in JARVIS's approved app list.")
        return f"Launching {name}."
    if action == "open_url":
        url = str(args.get("url", "")).strip()
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc or len(url) > 2000:
            raise ValueError("Only valid http/https website addresses are allowed.")
        webbrowser.open(url, new=2)
        return "Opening the website in your default browser."
    if action in ("volume_up", "volume_down", "volume_mute"):
        import ctypes
        key = {"volume_up": 0xAF, "volume_down": 0xAE, "volume_mute": 0xAD}[action]
        ctypes.windll.user32.keybd_event(key, 0, 0, 0)
        ctypes.windll.user32.keybd_event(key, 0, 2, 0)
        return {"volume_up":"Volume increased.","volume_down":"Volume decreased.","volume_mute":"Mute toggled."}[action]
    raise ValueError("Unsupported desktop action.")

def approve(action, args):
    event, answer = threading.Event(), {"ok": False}
    descriptions = {
        "launch_app": "Launch " + str(args.get("name", "an application")),
        "open_url": "Open " + str(args.get("url", "a website")),
        "volume_up": "Increase system volume",
        "volume_down": "Decrease system volume",
        "volume_mute": "Toggle system mute"
    }
    def ask():
        answer["ok"] = messagebox.askyesno("JARVIS permission request",
            "Allow JARVIS to:\n\n" + descriptions.get(action, "Perform this action") +
            "\n\nApprove this action?", parent=ROOT)
        event.set()
    ROOT.after(0, ask)
    if not event.wait(60): raise TimeoutError("Permission request expired.")
    if not answer["ok"]: raise PermissionError("Action cancelled. Permission was not granted.")
    return perform(action, args)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_): pass
    def send_headers(self, status=200):
        origin = self.headers.get("Origin", "")
        self.send_response(status)
        if origin.startswith("https://") or origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
    def reply(self, status, data):
        self.send_headers(status); self.wfile.write(json.dumps(data).encode())
    def do_OPTIONS(self): self.send_headers(204)
    def do_GET(self):
        if self.path != "/health": return self.reply(404, {"error":"Not found"})
        self.reply(200, {"status":"online","paired":bool(SESSION_TOKEN)})
    def do_POST(self):
        global SESSION_TOKEN, PAIR_CODE, PAIR_ATTEMPTS
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return self.reply(403, {"error":"Loopback requests only."})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > 8192: return self.reply(400, {"error":"Invalid request size."})
            body = json.loads(self.rfile.read(size).decode())
        except Exception: return self.reply(400, {"error":"Invalid JSON request."})
        if self.path == "/pair":
            if not PAIR_CODE or PAIR_ATTEMPTS >= 5:
                return self.reply(403, {"error":"Pairing is locked. Restart the desktop companion to generate a new code."})
            if not secrets.compare_digest(str(body.get("code","")), PAIR_CODE):
                PAIR_ATTEMPTS += 1
                if PAIR_ATTEMPTS >= 5: PAIR_CODE = None
                return self.reply(403, {"error":"Pairing code did not match. Attempts remaining: " + str(max(0, 5-PAIR_ATTEMPTS))})
            SESSION_TOKEN = secrets.token_urlsafe(32)
            PAIR_CODE = None
            return self.reply(200, {"token":SESSION_TOKEN,"message":"Paired."})
        if self.path == "/execute":
            auth = self.headers.get("Authorization", "")
            if not SESSION_TOKEN or not secrets.compare_digest(auth, "Bearer " + SESSION_TOKEN):
                return self.reply(401, {"error":"Pair JARVIS with the desktop companion first."})
            action = str(body.get("action",""))
            args = body.get("args") if isinstance(body.get("args"),dict) else {}
            try: return self.reply(200, {"ok":True,"message":approve(action,args)})
            except PermissionError as e: return self.reply(403, {"error":str(e)})
            except Exception as e: return self.reply(400, {"error":str(e)})
        self.reply(404, {"error":"Not found"})

def main():
    global ROOT
    if os.name != "nt": raise SystemExit("Windows 10/11 is required.")
    ROOT = tk.Tk(); ROOT.title("JARVIS Desktop Companion")
    ROOT.geometry("430x270"); ROOT.resizable(False,False); ROOT.configure(bg="#071525")
    tk.Label(ROOT,text="JARVIS DESKTOP LINK",font=("Segoe UI",17,"bold"),fg="#8df5ff",bg="#071525").pack(pady=(22,8))
    tk.Label(ROOT,text="Enter this one-time code in JARVIS:",font=("Segoe UI",10),fg="#d9efff",bg="#071525").pack()
    tk.Label(ROOT,text=PAIR_CODE,font=("Consolas",30,"bold"),fg="white",bg="#102e4b",padx=20,pady=8).pack(pady=12)
    tk.Label(ROOT,text=f"Local service: http://{HOST}:{PORT}\nEvery action requires your approval.\nClose this window to disconnect.",font=("Segoe UI",9),fg="#9bb7ca",bg="#071525",justify="center").pack()
    httpd = ThreadingHTTPServer((HOST,PORT),Handler)
    threading.Thread(target=httpd.serve_forever,daemon=True).start()
    def stop():
        ROOT.destroy(); threading.Thread(target=httpd.shutdown,daemon=True).start()
    ROOT.protocol("WM_DELETE_WINDOW",stop); ROOT.mainloop()

if __name__ == "__main__": main()
