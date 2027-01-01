"""Deck HP: tombol di HP menjadi shortcut keyboard di Windows."""
import ctypes, json, os, secrets, socket, sys, threading, time
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, unquote

DIR = os.path.dirname(os.path.abspath(__file__))
PORT = 8765
WIN = sys.platform == "win32"
LOCK = threading.Lock()
BAD = threading.Lock()
path = lambda n: os.path.join(DIR, n)

VK = {"ctrl":0x11,"shift":0x10,"alt":0x12,"win":0x5B,"space":0x20,"enter":0x0D,"tab":0x09,
      "esc":0x1B,"backspace":0x08,"delete":0x2E,"insert":0x2D,"home":0x24,"end":0x23,
      "pageup":0x21,"pagedown":0x22,"left":0x25,"up":0x26,"right":0x27,"down":0x28,
      "=":0xBB,"-":0xBD,",":0xBC,".":0xBE,"/":0xBF,";":0xBA,"'":0xDE,"[":0xDB,"]":0xDD,
      "\\":0xDC,"`":0xC0}
VK.update({c: ord(c.upper()) for c in "abcdefghijklmnopqrstuvwxyz0123456789"})
VK.update({f"f{i}": 0x6F + i for i in range(1, 25)})
EXTENDED = {0x5B,0x2E,0x2D,0x24,0x23,0x21,0x22,0x25,0x26,0x27,0x28}

class MOUSEINPUT(ctypes.Structure):
    _fields_ = [("dx",wintypes.LONG),("dy",wintypes.LONG),("mouseData",wintypes.DWORD),
                ("dwFlags",wintypes.DWORD),("time",wintypes.DWORD),("extra",ctypes.c_size_t)]
class KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk",wintypes.WORD),("wScan",wintypes.WORD),("dwFlags",wintypes.DWORD),
                ("time",wintypes.DWORD),("extra",ctypes.c_size_t)]
class UNION(ctypes.Union):
    _fields_ = [("mi",MOUSEINPUT),("ki",KEYBDINPUT)]
class INPUT(ctypes.Structure):
    _fields_ = [("type",wintypes.DWORD),("u",UNION)]

def event(vk, up):
    flags = (2 if up else 0) | (1 if vk in EXTENDED else 0)
    if not WIN:
        return
    scan = ctypes.windll.user32.MapVirtualKeyW(vk, 0)
    inp = INPUT(1, UNION(ki=KEYBDINPUT(vk, scan, flags, 0, 0)))
    ctypes.windll.user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))

def send(keys):
    """'ctrl+k right' = tekan Ctrl+K, lalu panah kanan."""
    combos = [[VK[k] for k in c.split("+")] for c in keys.lower().split()]
    with LOCK:
        for combo in combos:
            try:
                for vk in combo: event(vk, False)
                time.sleep(0.015)
            finally:
                for vk in reversed(combo): event(vk, True)
            time.sleep(0.04)

def active_process():
    if not WIN:
        return ""
    u, k = ctypes.windll.user32, ctypes.windll.kernel32
    u.GetForegroundWindow.restype = wintypes.HWND
    k.OpenProcess.restype = wintypes.HANDLE
    pid = wintypes.DWORD()
    u.GetWindowThreadProcessId(wintypes.HWND(u.GetForegroundWindow()), ctypes.byref(pid))
    h = k.OpenProcess(0x1000, False, pid.value)
    if not h:
        return ""
    buf, size = ctypes.create_unicode_buffer(520), wintypes.DWORD(520)
    ok = k.QueryFullProcessImageNameW(wintypes.HANDLE(h), 0, buf, ctypes.byref(size))
    k.CloseHandle(wintypes.HANDLE(h))
    return os.path.basename(buf.value).lower() if ok else ""

def token():
    code = ""
    if os.path.exists(path("token.txt")):
        with open(path("token.txt")) as f: code = f.read().strip()
    if not (len(code) == 6 and code.isdigit()):
        code = f"{secrets.randbelow(1000000):06d}"
        with open(path("token.txt"), "w") as f: f.write(code)
    return code
TOKEN = token()

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def reply(self, body, code=200, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        given = "".join(unquote(self.headers.get("X-Token", "")).split())
        ok = secrets.compare_digest(given.encode(), TOKEN.encode())
        if not ok:
            print(f"Ditolak: HP mengirim kode '{given[:20]}', yang benar {TOKEN}")
            with BAD: time.sleep(1)
        return ok

    def do_GET(self):
        p = urlparse(self.path).path
        if p == "/":
            with open(path("index.html"), "rb") as f: return self.reply(f.read(), kind="text/html")
        if not self.allowed(): return self.reply({"error":"kode salah"}, 403)
        if p == "/api/profiles":
            name = "profil-saya.json" if os.path.exists(path("profil-saya.json")) else "profiles.json"
            with open(path(name), "rb") as f: return self.reply(f.read())
        if p == "/api/presets":
            with open(path("presets.json"), "rb") as f: return self.reply(f.read())
        if p == "/api/active": return self.reply({"process": active_process()})
        self.reply({"error":"tidak ada"}, 404)

    def do_POST(self):
        if not self.allowed(): return self.reply({"error":"kode salah"}, 403)
        try:
            body = json.loads(self.rfile.read(min(int(self.headers["Content-Length"]), 200000)))
            if self.path == "/api/send":
                send(body["keys"])
            elif self.path == "/api/profiles":
                assert isinstance(body, list) and body and all("buttons" in p for p in body)
                with open(path("profil-saya.json"), "w", encoding="utf-8") as f:
                    json.dump(body, f, indent=1, ensure_ascii=False)
            else:
                return self.reply({"error":"tidak ada"}, 404)
            self.reply({"ok": True})
        except KeyError as e:
            self.reply({"error": f"tombol tidak dikenal: {e.args[0]}"}, 400)
        except Exception:
            self.reply({"error":"data tidak valid"}, 400)

def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1)); return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()

class Server(ThreadingHTTPServer):
    allow_reuse_address = not WIN  # di Windows, cegah dua program memakai port yang sama

if __name__ == "__main__":
    try:
        server = Server(("0.0.0.0", PORT), Handler)
    except OSError:
        sys.exit("\nDeck HP lain masih berjalan. Tutup semua jendela Deck HP (atau restart PC), lalu coba lagi.")
    print(f"\nIsi di aplikasi Deck HP:\n\n   Alamat PC : {lan_ip()}\n   Kode      : {TOKEN}\n")
    print("Biarkan jendela ini terbuka. Tutup untuk berhenti.")
    server.serve_forever()
