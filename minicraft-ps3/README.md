# MiniCraft Cross-Play (PS3 Native ↔ PC Native ↔ GitHub Pages Web)

Play MiniCraft 3D together over your home Wi-Fi/LAN between a **PlayStation 3 (Homebrew)** and a **Computer** (native SDL2/OpenGL or GitHub Pages browser).

## Architecture

```
minicraft-ps3/
├── common/           # Shared deterministic C99 voxel world & ASCII TCP protocol
│   ├── world_gen.h/.c
│   └── protocol.h
├── server/           # Zero-dependency Node.js bridge server (TCP :7777 ↔ WS :8080)
│   ├── index.js
│   └── package.json
├── pc/               # Native Computer 3D client (C + SDL2 + OpenGL)
│   ├── main.c
│   └── Makefile
├── ps3/              # Native PS3 Homebrew 3D client (C + PSL1GHT + Tiny3D + DualShock 3)
│   ├── source/main.c
│   ├── Makefile
│   ├── server.cfg    # Set your computer's LAN IP here (e.g. 192.168.1.42 7777)
│   └── build-ps3.sh  # 1-command Docker build for .self and .pkg
└── web/              # GitHub Pages-ready WebGL client (connects to ws://<LAN-IP>:8080)
    └── index.html
```

- **PS3 players** appear in **PlayStation Blue**
- **PC Native players** appear in **Green**
- **Web Browser players** appear in **Orange**

---

## Step 1 — Start the Cross-Play Server on Your Computer

No `npm install` needed (pure Node.js):

```bash
cd minicraft-ps3/server
node index.js
```

It prints your computer's LAN IP automatically:
```
  PS3 / PC Native (TCP):  192.168.1.42:7777
  GitHub Web Client (WS): ws://192.168.1.42:8080
  Local Web Preview:      http://localhost:8080
```

---

## Step 2 — Play on Computer (Choose Either Option)

### Option A: Native PC/Mac Client (SDL2 + OpenGL)
```bash
cd minicraft-ps3/pc
make
./minicraft_pc 127.0.0.1 7777
```
*(Or pass your host computer's LAN IP from another PC.)*

### Option B: GitHub Pages / Browser Client
1. Open `minicraft-ps3/web/index.html` on GitHub Pages (or `http://localhost:8080`).
2. Enter `ws://localhost:8080` (or `ws://<LAN-IP>:8080`) in the top bar and click **Connect**.

**Computer Controls:** `WASD` Move · `Mouse` Look · `Space` Jump · `Left Click` Break · `Right Click` Place · `1–9` Block · `F` Fly · `Esc` Release Mouse

---

## Step 3 — Build & Play on PlayStation 3 (HEN / CFW Homebrew)

1. Put your computer's LAN IP into `ps3/server.cfg`:
   ```
   192.168.1.42 7777
   ```
2. Build `minicraft_ps3.self` and `minicraft_ps3.pkg`:
   - **With Docker (no local SDK needed):**
     ```bash
     cd minicraft-ps3/ps3
     chmod +x build-ps3.sh
     ./build-ps3.sh
     ```
   - **Or with local PSL1GHT installed:**
     ```bash
     cd minicraft-ps3/ps3
     make pkg
     ```
3. Copy `ps3/minicraft_ps3.pkg` (and optionally `server.cfg` to the root of a FAT32 USB drive so you can change the IP anytime without rebuilding) to your PS3 and install via **Package Manager**.
4. Make sure your PS3 and Computer are on the **same Wi-Fi / LAN** and launch **MiniCraft Cross-Play**!

**DualShock 3 Controls:**
- **Left Stick:** Move
- **Right Stick:** Look
- **L1 / R1:** Break / Place block
- **L2 / R2:** Switch block type
- **Cross (X):** Jump (or Fly Up)
- **Circle (O):** Fly Down
- **Triangle (△):** Toggle Fly mode
- **Start:** Reload `server.cfg` & Reconnect
