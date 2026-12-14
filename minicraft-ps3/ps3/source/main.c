/*
 * MiniCraft Cross-Play — PlayStation 3 Native Homebrew Client
 * PSL1GHT + Tiny3D + RSX Pixel-Art Atlas & Bitmap Font + 3D Hammer + Inventory + Chat
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <unistd.h>
#include <ctype.h>

#include <net/socket.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <net/net.h>
#include <io/pad.h>
#include <sysmodule/sysmodule.h>
#include <sysutil/sysutil.h>
#include <tiny3d.h>
#include <matrix.h>

#include "../../common/world_gen.h"
#include "../../common/protocol.h"

#define PI_F 3.14159265358979f
#define RENDER_DIST 84
#define MAX_WORLD_QUADS 14000
#define ATLAS_W 256
#define ATLAS_H 256
#define TILE_SZ 16
#define ATLAS_COLS (ATLAS_W / TILE_SZ)
#define ATLAS_ROWS (ATLAS_H / TILE_SZ)

#define ITEM_PICKAXE 255
#define MAX_STACK   99
#define CHAT_MAX    6
#define CHAT_LEN    96

#define PLAYER_HW     0.28f
#define PLAYER_HEIGHT 1.75f

enum {
    UI_NONE = 0,
    UI_INVENTORY = 1,
    UI_CHAT = 2
};

typedef struct {
    char text[CHAT_LEN];
    u32 color;
} ChatEntry;

static VoxelWorld g_world;
static RemotePlayer g_remotes[MC_MAX_PLAYERS];
static float g_remote_walk[MC_MAX_PLAYERS];
static int g_sock = -1;
static int g_join_sent = 0;
static char g_rxbuf[2048];
static int g_rxlen = 0;

static char g_server_ip[64] = "127.0.0.1";
static int g_server_port = MC_DEFAULT_TCP_PORT;

/* RSX procedural texture atlas (256x256: blocks + hammer + white + 5x7 font) */
static u32 *g_atlas_mem = NULL;
static u32 g_atlas_offset = 0;

/* Player state */
static float g_px = 128.5f, g_py = 20.0f, g_pz = 128.5f;
static float g_vy = 0.0f;
static float g_yaw = 0.4f, g_pitch = -0.18f;
static int g_on_ground = 0;
static int g_fly = 0;
static int g_third_person = 0;
static int g_running = 1;
static float g_walk_bob = 0.0f;
static float g_swing_timer = 0.0f;
static int g_is_moving = 0;

/* Inventory & Hotbar (Slot 0 = Hammer, Slots 1..8 = Blocks) */
static int g_hotbar_idx = 0; /* Start holding Hammer */
static uint8_t g_hotbar_items[9] = {
    ITEM_PICKAXE,
    BLOCK_GRASS, BLOCK_DIRT, BLOCK_STONE, BLOCK_WOOD,
    BLOCK_SAND, BLOCK_PLANKS, BLOCK_BRICK, BLOCK_GOLD
};
static int g_inv_counts[12];
static const uint8_t PLACEABLE_BLOCKS[9] = {
    BLOCK_GRASS, BLOCK_DIRT, BLOCK_STONE, BLOCK_WOOD,
    BLOCK_LEAVES, BLOCK_SAND, BLOCK_PLANKS, BLOCK_BRICK, BLOCK_GOLD
};

/* UI mode, toast, inventory cursor, chat state */
static int g_ui_mode = UI_NONE;
static int g_inv_cursor = 0; /* 0..8 = blocks, 9..11 = craft recipes */
static char g_toast[64] = "";
static float g_toast_timer = 0.0f;

static ChatEntry g_chat_log[CHAT_MAX];
static int g_chat_count = 0;
static char g_chat_draft[64] = "";
static int g_chat_len = 0;
static int g_kb_row = 0; /* 0 = quick chat (6 items), 1..4 = keyboard rows */
static int g_kb_col = 0;

static const char *QUICK_CHATS[6] = {
    "HI!", "FOLLOW ME", "LOOK HERE", "NICE BUILD", "NEED BLOCKS", "GG!"
};
static const char *KB_ROWS[4] = {
    "1234567890",
    "QWERTYUIOP",
    "ASDFGHJKL!",
    "ZXCVBNM.? "
};

/* ---------- Utilities ---------- */

static const char *item_name(uint8_t id) {
    switch (id) {
        case ITEM_PICKAXE:  return "PICKAXE";
        case BLOCK_GRASS:  return "GRASS";
        case BLOCK_DIRT:   return "DIRT";
        case BLOCK_STONE:  return "STONE";
        case BLOCK_WOOD:   return "WOOD";
        case BLOCK_LEAVES: return "LEAVES";
        case BLOCK_SAND:   return "SAND";
        case BLOCK_WATER:  return "WATER";
        case BLOCK_PLANKS: return "PLANKS";
        case BLOCK_BRICK:  return "BRICK";
        case BLOCK_GOLD:   return "GOLD";
        default:           return "BLOCK";
    }
}

static void show_toast(const char *msg) {
    strncpy(g_toast, msg, sizeof(g_toast) - 1);
    g_toast[sizeof(g_toast) - 1] = '\0';
    g_toast_timer = 2.2f;
}

static u32 rgba_u32(float r, float g, float b, float a) {
    u32 R = (u32)(r * 255.0f) & 0xff;
    u32 G = (u32)(g * 255.0f) & 0xff;
    u32 B = (u32)(b * 255.0f) & 0xff;
    u32 A = (u32)(a * 255.0f) & 0xff;
    return (R << 24) | (G << 16) | (B << 8) | A;
}

static u32 argb_u32(int r, int g, int b, int a) {
    if (r < 0) r = 0;
    if (r > 255) r = 255;
    if (g < 0) g = 0;
    if (g > 255) g = 255;
    if (b < 0) b = 0;
    if (b > 255) b = 255;
    return ((u32)(a & 0xff) << 24) | ((u32)r << 16) | ((u32)g << 8) | (u32)b;
}

static int px_noise(int x, int y, int seed) {
    uint32_t h = ((uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)seed * 1442695041u);
    h = (h ^ (h >> 13)) * 1274126177u;
    h ^= (h >> 16);
    return (int)(h & 0xff) - 128;
}

/* ---------- Compact 5x7 Uppercase Bitmap Font (ASCII 32..95) ---------- */

static const uint8_t FONT5X7[64][5] = {
    {0x00,0x00,0x00,0x00,0x00}, /* ' ' 32 */
    {0x00,0x00,0x5F,0x00,0x00}, /* '!' 33 */
    {0x00,0x07,0x00,0x07,0x00}, /* '"' 34 */
    {0x14,0x7F,0x14,0x7F,0x14}, /* '#' 35 */
    {0x24,0x2A,0x7F,0x2A,0x12}, /* '$' 36 */
    {0x23,0x13,0x08,0x64,0x62}, /* '%' 37 */
    {0x36,0x49,0x55,0x22,0x50}, /* '&' 38 */
    {0x00,0x05,0x03,0x00,0x00}, /* ''' 39 */
    {0x00,0x1C,0x22,0x41,0x00}, /* '(' 40 */
    {0x00,0x41,0x22,0x1C,0x00}, /* ')' 41 */
    {0x14,0x08,0x3E,0x08,0x14}, /* '*' 42 */
    {0x08,0x08,0x3E,0x08,0x08}, /* '+' 43 */
    {0x00,0x50,0x30,0x00,0x00}, /* ',' 44 */
    {0x08,0x08,0x08,0x08,0x08}, /* '-' 45 */
    {0x00,0x60,0x60,0x00,0x00}, /* '.' 46 */
    {0x20,0x10,0x08,0x04,0x02}, /* '/' 47 */
    {0x3E,0x51,0x49,0x45,0x3E}, /* '0' 48 */
    {0x00,0x42,0x7F,0x40,0x00}, /* '1' 49 */
    {0x42,0x61,0x51,0x49,0x46}, /* '2' 50 */
    {0x21,0x41,0x45,0x4B,0x31}, /* '3' 51 */
    {0x18,0x14,0x12,0x7F,0x10}, /* '4' 52 */
    {0x27,0x45,0x45,0x45,0x39}, /* '5' 53 */
    {0x3C,0x4A,0x49,0x49,0x30}, /* '6' 54 */
    {0x01,0x71,0x09,0x05,0x03}, /* '7' 55 */
    {0x36,0x49,0x49,0x49,0x36}, /* '8' 56 */
    {0x06,0x49,0x49,0x29,0x1E}, /* '9' 57 */
    {0x00,0x36,0x36,0x00,0x00}, /* ':' 58 */
    {0x00,0x56,0x36,0x00,0x00}, /* ';' 59 */
    {0x08,0x14,0x22,0x41,0x00}, /* '<' 60 */
    {0x14,0x14,0x14,0x14,0x14}, /* '=' 61 */
    {0x00,0x41,0x22,0x14,0x08}, /* '>' 62 */
    {0x02,0x01,0x51,0x09,0x06}, /* '?' 63 */
    {0x32,0x49,0x79,0x41,0x3E}, /* '@' 64 */
    {0x7E,0x11,0x11,0x11,0x7E}, /* 'A' 65 */
    {0x7F,0x49,0x49,0x49,0x36}, /* 'B' 66 */
    {0x3E,0x41,0x41,0x41,0x22}, /* 'C' 67 */
    {0x7F,0x41,0x41,0x22,0x1C}, /* 'D' 68 */
    {0x7F,0x49,0x49,0x49,0x41}, /* 'E' 69 */
    {0x7F,0x09,0x09,0x09,0x01}, /* 'F' 70 */
    {0x3E,0x41,0x49,0x49,0x7A}, /* 'G' 71 */
    {0x7F,0x08,0x08,0x08,0x7F}, /* 'H' 72 */
    {0x00,0x41,0x7F,0x41,0x00}, /* 'I' 73 */
    {0x20,0x40,0x41,0x3F,0x01}, /* 'J' 74 */
    {0x7F,0x08,0x14,0x22,0x41}, /* 'K' 75 */
    {0x7F,0x40,0x40,0x40,0x40}, /* 'L' 76 */
    {0x7F,0x02,0x0C,0x02,0x7F}, /* 'M' 77 */
    {0x7F,0x04,0x08,0x10,0x7F}, /* 'N' 78 */
    {0x3E,0x41,0x41,0x41,0x3E}, /* 'O' 79 */
    {0x7F,0x09,0x09,0x09,0x06}, /* 'P' 80 */
    {0x3E,0x41,0x51,0x21,0x5E}, /* 'Q' 81 */
    {0x7F,0x09,0x19,0x29,0x46}, /* 'R' 82 */
    {0x46,0x49,0x49,0x49,0x31}, /* 'S' 83 */
    {0x01,0x01,0x7F,0x01,0x01}, /* 'T' 84 */
    {0x3F,0x40,0x40,0x40,0x3F}, /* 'U' 85 */
    {0x1F,0x20,0x40,0x20,0x1F}, /* 'V' 86 */
    {0x3F,0x40,0x38,0x40,0x3F}, /* 'W' 87 */
    {0x63,0x14,0x08,0x14,0x63}, /* 'X' 88 */
    {0x07,0x08,0x70,0x08,0x07}, /* 'Y' 89 */
    {0x61,0x51,0x49,0x45,0x43}, /* 'Z' 90 */
    {0x00,0x7F,0x41,0x41,0x00}, /* '[' 91 */
    {0x02,0x04,0x08,0x10,0x20}, /* '\' 92 */
    {0x00,0x41,0x41,0x7F,0x00}, /* ']' 93 */
    {0x04,0x02,0x01,0x02,0x04}, /* '^' 94 */
    {0x40,0x40,0x40,0x40,0x40}, /* '_' 95 */
};

/* ---------- Procedural 16x16 Pixel-Art Atlas (256x256) in RSX VRAM ---------- */

enum {
    TILE_GRASS_TOP = 0,
    TILE_GRASS_SIDE = 1,
    TILE_DIRT = 2,
    TILE_STONE = 3,
    TILE_WOOD_SIDE = 4,
    TILE_WOOD_TOP = 5,
    TILE_LEAVES = 6,
    TILE_SAND = 7,
    TILE_WATER = 8,
    TILE_PLANKS = 9,
    TILE_BRICK = 10,
    TILE_GOLD = 11,
    TILE_BEDROCK = 12,
    TILE_PICKAXE = 13,
    TILE_WHITE = 15,
    TILE_FONT_BASE = 64 /* 64..127 = ASCII 32..95 */
};

static void put_tile_px(int tile, int x, int y, u32 argb) {
    if (x < 0 || x >= TILE_SZ || y < 0 || y >= TILE_SZ) return;
    int tx = (tile % ATLAS_COLS) * TILE_SZ + x;
    int ty = (tile / ATLAS_COLS) * TILE_SZ + y;
    g_atlas_mem[ty * ATLAS_W + tx] = argb;
}

static void fill_noisy_tile(int tile, int br, int bg, int bb, int var, int seed) {
    for (int y = 0; y < TILE_SZ; y++) {
        for (int x = 0; x < TILE_SZ; x++) {
            int n = (px_noise(x, y, seed) * var) / 128;
            put_tile_px(tile, x, y, argb_u32(br + n, bg + n, bb + n, 255));
        }
    }
}

static void build_texture_atlas(void) {
    g_atlas_mem = (u32 *)tiny3d_AllocTexture(ATLAS_W * ATLAS_H * 4);
    if (!g_atlas_mem) return;
    memset(g_atlas_mem, 0, ATLAS_W * ATLAS_H * 4);

    /* 0: Grass top */
    fill_noisy_tile(TILE_GRASS_TOP, 88, 178, 70, 24, 1);

    /* 1: Grass side */
    fill_noisy_tile(TILE_GRASS_SIDE, 134, 89, 54, 18, 2);
    for (int x = 0; x < TILE_SZ; x++) {
        int depth = 3 + ((px_noise(x, 0, 3) + 128) % 3);
        for (int y = 0; y < depth; y++) {
            int n = (px_noise(x, y, 4) * 24) / 128;
            put_tile_px(TILE_GRASS_SIDE, x, y, argb_u32(88 + n, 178 + n, 70 + n, 255));
        }
    }

    /* 2: Dirt */
    fill_noisy_tile(TILE_DIRT, 134, 89, 54, 20, 5);

    /* 3: Stone */
    fill_noisy_tile(TILE_STONE, 134, 136, 138, 20, 6);
    for (int x = 2; x < 7; x++) put_tile_px(TILE_STONE, x, 5, argb_u32(100, 100, 102, 255));
    for (int x = 9; x < 14; x++) put_tile_px(TILE_STONE, x, 11, argb_u32(100, 100, 102, 255));

    /* 4: Wood bark side */
    for (int x = 0; x < TILE_SZ; x++) {
        int stripe = (x % 3 == 0) ? -18 : (x % 3 == 1 ? 8 : 0);
        for (int y = 0; y < TILE_SZ; y++) {
            int n = (px_noise(x, y, 7) * 14) / 128 + stripe;
            put_tile_px(TILE_WOOD_SIDE, x, y, argb_u32(112 + n, 78 + n, 44 + n, 255));
        }
    }

    /* 5: Wood rings top */
    fill_noisy_tile(TILE_WOOD_TOP, 194, 156, 102, 12, 8);
    for (int i = 0; i < TILE_SZ; i++) {
        u32 bark = argb_u32(100, 70, 38, 255);
        put_tile_px(TILE_WOOD_TOP, i, 0, bark); put_tile_px(TILE_WOOD_TOP, i, 15, bark);
        put_tile_px(TILE_WOOD_TOP, 0, i, bark); put_tile_px(TILE_WOOD_TOP, 15, i, bark);
    }

    /* 6: Leaves */
    fill_noisy_tile(TILE_LEAVES, 46, 142, 52, 32, 9);

    /* 7: Sand */
    fill_noisy_tile(TILE_SAND, 232, 214, 154, 16, 10);

    /* 8: Water */
    fill_noisy_tile(TILE_WATER, 42, 132, 232, 14, 11);
    for (int x = 2; x < 8; x++) put_tile_px(TILE_WATER, x, 4, argb_u32(130, 200, 255, 255));
    for (int x = 8; x < 14; x++) put_tile_px(TILE_WATER, x, 11, argb_u32(130, 200, 255, 255));

    /* 9: Planks */
    fill_noisy_tile(TILE_PLANKS, 199, 156, 99, 14, 12);
    for (int y = 0; y < TILE_SZ; y += 4) {
        for (int x = 0; x < TILE_SZ; x++) put_tile_px(TILE_PLANKS, x, y, argb_u32(135, 100, 58, 255));
    }

    /* 10: Brick */
    fill_noisy_tile(TILE_BRICK, 168, 72, 56, 16, 13);
    for (int row = 0; row < 4; row++) {
        int y = row * 4;
        for (int x = 0; x < TILE_SZ; x++) put_tile_px(TILE_BRICK, x, y, argb_u32(204, 198, 188, 255));
        int off = (row % 2) * 4;
        for (int x = off; x < TILE_SZ; x += 8) {
            for (int dy = 0; dy < 4; dy++) put_tile_px(TILE_BRICK, x, y + dy, argb_u32(204, 198, 188, 255));
        }
    }

    /* 11: Gold */
    fill_noisy_tile(TILE_GOLD, 250, 214, 52, 22, 14);
    for (int i = 0; i < TILE_SZ; i++) {
        u32 edge = argb_u32(215, 165, 25, 255);
        put_tile_px(TILE_GOLD, i, 0, edge); put_tile_px(TILE_GOLD, i, 15, edge);
        put_tile_px(TILE_GOLD, 0, i, edge); put_tile_px(TILE_GOLD, 15, i, edge);
    }

    /* 12: Bedrock */
    fill_noisy_tile(TILE_BEDROCK, 56, 56, 60, 34, 15);

    /* 13: Pickaxe icon on dark slate slot background */
    fill_noisy_tile(TILE_PICKAXE, 36, 44, 58, 6, 16);
    for (int i = 2; i <= 11; i++) {
        /* Diagonal wooden stick handle */
        put_tile_px(TILE_PICKAXE, i, 15 - i, argb_u32(160, 105, 52, 255));
        put_tile_px(TILE_PICKAXE, i + 1, 15 - i, argb_u32(120, 75, 34, 255));
    }
    /* Curved diamond-cyan pickaxe crescent head */
    {
        u32 hi = argb_u32(95, 232, 250, 255);
        u32 mid = argb_u32(55, 180, 210, 255);
        for (int x = 5; x <= 11; x++) put_tile_px(TILE_PICKAXE, x, 2, hi);
        for (int x = 4; x <= 12; x++) put_tile_px(TILE_PICKAXE, x, 3, mid);
        put_tile_px(TILE_PICKAXE, 3, 4, mid); put_tile_px(TILE_PICKAXE, 4, 4, hi);
        put_tile_px(TILE_PICKAXE, 11, 4, hi); put_tile_px(TILE_PICKAXE, 12, 4, mid);
        for (int y = 4; y <= 10; y++) put_tile_px(TILE_PICKAXE, 13, y, hi);
        for (int y = 5; y <= 11; y++) put_tile_px(TILE_PICKAXE, 12, y, mid);
    }

    /* 15: Pure solid white tile for colored quads */
    for (int y = 0; y < TILE_SZ; y++) {
        for (int x = 0; x < TILE_SZ; x++) {
            put_tile_px(TILE_WHITE, x, y, 0xFFFFFFFF);
        }
    }

    /* 64..127: 5x7 pixel font glyphs (2x scaled, crisp white + transparent background) */
    for (int ch = 0; ch < 64; ch++) {
        int tile = TILE_FONT_BASE + ch;
        for (int col = 0; col < 5; col++) {
            uint8_t bits = FONT5X7[ch][col];
            for (int row = 0; row < 7; row++) {
                if (bits & (1 << row)) {
                    int px = 3 + col * 2;
                    int py = 1 + row * 2;
                    put_tile_px(tile, px, py, 0xFFFFFFFF);
                    put_tile_px(tile, px + 1, py, 0xFFFFFFFF);
                    put_tile_px(tile, px, py + 1, 0xFFFFFFFF);
                    put_tile_px(tile, px + 1, py + 1, 0xFFFFFFFF);
                }
            }
        }
    }

    g_atlas_offset = tiny3d_TextureOffset(g_atlas_mem);
}

static int tile_for_block_face(uint8_t id, int face) {
    switch (id) {
        case ITEM_PICKAXE:   return TILE_PICKAXE;
        case BLOCK_GRASS:   return (face == 0) ? TILE_GRASS_TOP : (face == 1 ? TILE_DIRT : TILE_GRASS_SIDE);
        case BLOCK_DIRT:    return TILE_DIRT;
        case BLOCK_STONE:   return TILE_STONE;
        case BLOCK_WOOD:    return (face <= 1) ? TILE_WOOD_TOP : TILE_WOOD_SIDE;
        case BLOCK_LEAVES:  return TILE_LEAVES;
        case BLOCK_SAND:    return TILE_SAND;
        case BLOCK_WATER:   return TILE_WATER;
        case BLOCK_PLANKS:  return TILE_PLANKS;
        case BLOCK_BRICK:   return TILE_BRICK;
        case BLOCK_GOLD:    return TILE_GOLD;
        case BLOCK_BEDROCK: return TILE_BEDROCK;
        default:            return TILE_STONE;
    }
}

/* ---------- Chat Ring Buffer ---------- */

static void push_chat_local(const char *platform, const char *name, const char *msg) {
    if (g_chat_count >= CHAT_MAX) {
        for (int i = 0; i < CHAT_MAX - 1; i++) g_chat_log[i] = g_chat_log[i + 1];
        g_chat_count = CHAT_MAX - 1;
    }
    ChatEntry *e = &g_chat_log[g_chat_count++];
    snprintf(e->text, sizeof(e->text), "[%s] %s: %s", platform, name, msg);
    if (strcmp(platform, "PS3") == 0) e->color = 0x55AAFFFF;
    else if (strcmp(platform, "WEB") == 0) e->color = 0xFFAA44FF;
    else if (strcmp(platform, "PC") == 0) e->color = 0x55EE77FF;
    else e->color = 0xFFEE66FF;
}

static void sysutil_cb(uint64_t status, uint64_t param, void *userdata) {
    (void)param;
    (void)userdata;
    if (status == SYSUTIL_EXIT_GAME) g_running = 0;
}

static void load_server_config(void) {
    const char *paths[] = {
        "/dev_usb000/server.cfg",
        "/dev_hdd0/game/MNCR00001/USRDIR/server.cfg",
        "server.cfg"
    };
    for (int i = 0; i < 3; i++) {
        FILE *f = fopen(paths[i], "r");
        if (f) {
            char ip[64];
            int port = MC_DEFAULT_TCP_PORT;
            int n = fscanf(f, "%63s %d", ip, &port);
            if (n >= 1) {
                strncpy(g_server_ip, ip, sizeof(g_server_ip) - 1);
                if (n == 2 && port > 0) g_server_port = port;
            }
            fclose(f);
            return;
        }
    }
}

/* ---------- PS3 Non-blocking TCP Cross-Play ---------- */

static int net_send_line(const char *line) {
    if (g_sock < 0) return -1;
    return send(g_sock, line, strlen(line), 0);
}

static void net_connect(void) {
    if (g_sock >= 0) {
        close(g_sock);
        g_sock = -1;
    }
    g_join_sent = 0;

    g_sock = socket(AF_INET, SOCK_STREAM, 0);
    if (g_sock < 0) return;

    int nb = 1;
    setsockopt(g_sock, SOL_SOCKET, SO_NBIO, &nb, sizeof(nb));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)g_server_port);
    inet_aton(g_server_ip, &addr.sin_addr);

    connect(g_sock, (struct sockaddr *)&addr, sizeof(addr));
}

static RemotePlayer *find_or_alloc_remote(int id) {
    RemotePlayer *free_slot = NULL;
    for (int i = 0; i < MC_MAX_PLAYERS; i++) {
        if (g_remotes[i].active && g_remotes[i].id == id) return &g_remotes[i];
        if (!g_remotes[i].active && !free_slot) free_slot = &g_remotes[i];
    }
    if (free_slot) {
        memset(free_slot, 0, sizeof(*free_slot));
        free_slot->active = 1;
        free_slot->id = id;
    }
    return free_slot;
}

static void net_handle_line(const char *line) {
    if (strncmp(line, "WELCOME ", 8) == 0) {
        int id = 0;
        float sx = 32.5f, sy = 20.0f, sz = 32.5f;
        if (sscanf(line + 8, "%d %f %f %f", &id, &sx, &sy, &sz) == 4) {
            g_px = sx;
            g_pz = sz;
            g_py = (float)world_find_spawn_y(&g_world, (int)sx, (int)sz);
        }
    } else if (strncmp(line, "PLAYER ", 7) == 0) {
        int id = 0, held = ITEM_PICKAXE, flags = 0;
        char plat[8] = "PC";
        float x = 0, y = 0, z = 0, yaw = 0, pitch = 0, walk = 0, swing = 0;
        int n = sscanf(line + 7, "%d %7s %f %f %f %f %f %f %f %d %d",
                       &id, plat, &x, &y, &z, &yaw, &pitch, &walk, &swing, &held, &flags);
        if (n >= 7) {
            RemotePlayer *rp = find_or_alloc_remote(id);
            if (rp) {
                int idx = (int)(rp - g_remotes);
                float dx = x - rp->x, dz = z - rp->z;
                if (n >= 8) {
                    rp->walk_phase = walk;
                    g_remote_walk[idx] = walk;
                } else if (dx * dx + dz * dz > 0.0004f) {
                    g_remote_walk[idx] += 0.45f;
                    rp->walk_phase = g_remote_walk[idx];
                }
                rp->swing = (n >= 9) ? swing : 0.0f;
                rp->held_item = (n >= 10) ? held : ITEM_PICKAXE;
                rp->flags = (n >= 11) ? flags : ((dx * dx + dz * dz > 0.0004f) ? MC_ANIM_MOVING : 0);
                strncpy(rp->platform, plat, sizeof(rp->platform) - 1);
                rp->x = x; rp->y = y; rp->z = z;
                rp->yaw = yaw; rp->pitch = pitch;
            }
        }
    } else if (strncmp(line, "LEAVE ", 6) == 0) {
        int id = atoi(line + 6);
        for (int i = 0; i < MC_MAX_PLAYERS; i++) {
            if (g_remotes[i].active && g_remotes[i].id == id) g_remotes[i].active = 0;
        }
    } else if (strncmp(line, "BLOCK ", 6) == 0) {
        int bx = 0, by = 0, bz = 0, bid = 0;
        if (sscanf(line + 6, "%d %d %d %d", &bx, &by, &bz, &bid) == 4) {
            world_set(&g_world, bx, by, bz, (uint8_t)bid);
        }
    } else if (strncmp(line, "CHAT ", 5) == 0) {
        char plat[12] = "SYS", name[24] = "Server";
        const char *p = line + 5;
        int off = 0;
        if (sscanf(p, "%11s %23s %n", plat, name, &off) >= 2 && off > 0) {
            push_chat_local(plat, name, p + off);
        }
    }
}

static void net_poll(void) {
    if (g_sock < 0) return;
    char tmp[512];
    int n = recv(g_sock, tmp, sizeof(tmp) - 1, 0);
    if (n > 0) {
        if (g_rxlen + n >= (int)sizeof(g_rxbuf) - 1) g_rxlen = 0;
        memcpy(g_rxbuf + g_rxlen, tmp, (size_t)n);
        g_rxlen += n;
        g_rxbuf[g_rxlen] = '\0';

        char *start = g_rxbuf;
        char *nl;
        while ((nl = strchr(start, '\n')) != NULL) {
            *nl = '\0';
            net_handle_line(start);
            start = nl + 1;
        }
        int rem = (int)strlen(start);
        memmove(g_rxbuf, start, (size_t)rem + 1);
        g_rxlen = rem;
    } else if (n == 0) {
        close(g_sock);
        g_sock = -1;
        g_join_sent = 0;
    }
}

static void send_chat_message(const char *msg) {
    if (!msg || !msg[0]) return;
    char buf[128];
    snprintf(buf, sizeof(buf), "CHAT %.72s\n", msg);
    if (g_join_sent) {
        net_send_line(buf);
    } else {
        push_chat_local("PS3", "PlayStation3", msg);
    }
}

/* ---------- Player AABB Collision & Voxel Raycast ---------- */

static int player_collides(float px, float py, float pz) {
    int minX = (int)floorf(px - PLAYER_HW);
    int maxX = (int)floorf(px + PLAYER_HW);
    int minY = (int)floorf(py);
    int maxY = (int)floorf(py + PLAYER_HEIGHT - 0.001f);
    int minZ = (int)floorf(pz - PLAYER_HW);
    int maxZ = (int)floorf(pz + PLAYER_HW);

    for (int y = minY; y <= maxY; y++) {
        for (int z = minZ; z <= maxZ; z++) {
            for (int x = minX; x <= maxX; x++) {
                if (world_is_solid(world_get(&g_world, x, y, z))) return 1;
            }
        }
    }
    return 0;
}

static int block_overlaps_player(int bx, int by, int bz) {
    return (bx + 1.0f > g_px - PLAYER_HW && bx < g_px + PLAYER_HW &&
            by + 1.0f > g_py && by < g_py + PLAYER_HEIGHT &&
            bz + 1.0f > g_pz - PLAYER_HW && bz < g_pz + PLAYER_HW);
}

static int raycast_block(int *hx, int *hy, int *hz, int *px, int *py, int *pz) {
    float dx = sinf(g_yaw) * cosf(g_pitch);
    float dy = sinf(g_pitch);
    float dz = -cosf(g_yaw) * cosf(g_pitch);

    float ex = g_px, ey = g_py + 1.6f, ez = g_pz;
    int lx = (int)floorf(ex), ly = (int)floorf(ey), lz = (int)floorf(ez);

    for (float t = 0.06f; t < 6.0f; t += 0.06f) {
        int bx = (int)floorf(ex + dx * t);
        int by = (int)floorf(ey + dy * t);
        int bz = (int)floorf(ez + dz * t);
        if (bx == lx && by == ly && bz == lz) continue;
        if (world_is_solid(world_get(&g_world, bx, by, bz))) {
            *hx = bx; *hy = by; *hz = bz;
            *px = lx; *py = ly; *pz = lz;
            return 1;
        }
        lx = bx; ly = by; lz = bz;
    }
    return 0;
}

/* ---------- Explicit Row-Vector Camera Matrix for Tiny3D ---------- */

static MATRIX build_camera_view(float ex, float ey, float ez, float yaw, float pitch) {
    float cy = cosf(yaw), sy = sinf(yaw);
    float cp = cosf(pitch), sp = sinf(pitch);

    float fx = sy * cp,  fy = sp,   fz = -cy * cp;
    float rx = cy,       ry = 0.0f, rz = sy;
    float ux = -sy * sp, uy = cp,   uz = cy * sp;

    MATRIX m;
    m.data[0][0] = rx; m.data[0][1] = ux; m.data[0][2] = fx; m.data[0][3] = 0.0f;
    m.data[1][0] = ry; m.data[1][1] = uy; m.data[1][2] = fy; m.data[1][3] = 0.0f;
    m.data[2][0] = rz; m.data[2][1] = uz; m.data[2][2] = fz; m.data[2][3] = 0.0f;
    m.data[3][0] = -(ex * rx + ey * ry + ez * rz);
    m.data[3][1] = -(ex * ux + ey * uy + ez * uz);
    m.data[3][2] = -(ex * fx + ey * fy + ez * fz);
    m.data[3][3] = 1.0f;
    return m;
}

/* ---------- Atlas UV & Batched Quad Helpers ---------- */

static void tile_uv(int tile, float *u0, float *v0, float *u1, float *v1) {
    int col = tile % ATLAS_COLS;
    int row = tile / ATLAS_COLS;
    float pad = 0.001f;
    *u0 = (float)col / (float)ATLAS_COLS + pad;
    *u1 = (float)(col + 1) / (float)ATLAS_COLS - pad;
    *v0 = (float)row / (float)ATLAS_ROWS + pad;
    *v1 = (float)(row + 1) / (float)ATLAS_ROWS - pad;
}

static int g_quad_count = 0;
static int g_total_quads = 0;

static void emit_tex_quad(
    float x0, float y0, float z0,
    float x1, float y1, float z1,
    float x2, float y2, float z2,
    float x3, float y3, float z3,
    int tile, float shade
) {
    if (g_total_quads >= MAX_WORLD_QUADS) return;
    if (g_quad_count >= 480) {
        tiny3d_End();
        tiny3d_SetPolygon(TINY3D_QUADS);
        g_quad_count = 0;
    }
    float u0, v0, u1, v1;
    tile_uv(tile, &u0, &v0, &u1, &v1);
    u32 c = rgba_u32(shade, shade, shade, 1.0f);

    tiny3d_VertexPos(x0, y0, z0); tiny3d_VertexColor(c); tiny3d_VertexTexture(u0, v1);
    tiny3d_VertexPos(x1, y1, z1); tiny3d_VertexColor(c); tiny3d_VertexTexture(u1, v1);
    tiny3d_VertexPos(x2, y2, z2); tiny3d_VertexColor(c); tiny3d_VertexTexture(u1, v0);
    tiny3d_VertexPos(x3, y3, z3); tiny3d_VertexColor(c); tiny3d_VertexTexture(u0, v0);
    g_quad_count++;
    g_total_quads++;
}

static void emit_solid_quad_white(
    float x0, float y0, float z0,
    float x1, float y1, float z1,
    float x2, float y2, float z2,
    float x3, float y3, float z3,
    u32 col
) {
    float u0, v0, u1, v1;
    tile_uv(TILE_WHITE, &u0, &v0, &u1, &v1);
    tiny3d_VertexPos(x0, y0, z0); tiny3d_VertexColor(col); tiny3d_VertexTexture(u0, v0);
    tiny3d_VertexPos(x1, y1, z1); tiny3d_VertexColor(col); tiny3d_VertexTexture(u1, v0);
    tiny3d_VertexPos(x2, y2, z2); tiny3d_VertexColor(col); tiny3d_VertexTexture(u1, v1);
    tiny3d_VertexPos(x3, y3, z3); tiny3d_VertexColor(col); tiny3d_VertexTexture(u0, v1);
}

static void draw_solid_box(float x0, float y0, float z0, float x1, float y1, float z1, float r, float g, float b) {
    u32 c_top = rgba_u32(r, g, b, 1.0f);
    u32 c_bot = rgba_u32(r * 0.6f, g * 0.6f, b * 0.6f, 1.0f);
    u32 c_s1  = rgba_u32(r * 0.85f, g * 0.85f, b * 0.85f, 1.0f);
    u32 c_s2  = rgba_u32(r * 0.72f, g * 0.72f, b * 0.72f, 1.0f);

    emit_solid_quad_white(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, c_top);
    emit_solid_quad_white(x0, y0, z1, x1, y0, z1, x1, y0, z0, x0, y0, z0, c_bot);
    emit_solid_quad_white(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, c_s1);
    emit_solid_quad_white(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, c_s1);
    emit_solid_quad_white(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, c_s2);
    emit_solid_quad_white(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, c_s2);
}

static void draw_char_box_rot(
    float cx, float cy, float cz, float cosY, float sinY,
    float pivY, float swingX,
    float x0, float y0, float z0, float x1, float y1, float z1,
    float r, float g, float b
) {
    float cX = cosf(swingX), sX = sinf(swingX);
    float xs[2] = { x0, x1 }, ys[2] = { y0, y1 }, zs[2] = { z0, z1 };
    float vx[8], vy[8], vz[8];
    for (int i = 0; i < 8; i++) {
        float lx = xs[i & 1];
        float ly = ys[(i >> 1) & 1] - pivY;
        float lz = zs[(i >> 2) & 1];
        float ry = pivY + ly * cX - lz * sX;
        float rz = ly * sX + lz * cX;
        vx[i] = cx + lx * cosY - rz * sinY;
        vy[i] = cy + ry;
        vz[i] = cz + lx * sinY + rz * cosY;
    }
    /* Vertices: 0:(0,0,0) 1:(1,0,0) 2:(0,1,0) 3:(1,1,0) 4:(0,0,1) 5:(1,0,1) 6:(0,1,1) 7:(1,1,1) */
    u32 c_top = rgba_u32(r, g, b, 1.0f);
    u32 c_bot = rgba_u32(r * 0.58f, g * 0.58f, b * 0.58f, 1.0f);
    u32 c_fb  = rgba_u32(r * 0.88f, g * 0.88f, b * 0.88f, 1.0f);
    u32 c_lr  = rgba_u32(r * 0.72f, g * 0.72f, b * 0.72f, 1.0f);

    emit_solid_quad_white(vx[2], vy[2], vz[2], vx[3], vy[3], vz[3], vx[7], vy[7], vz[7], vx[6], vy[6], vz[6], c_top);
    emit_solid_quad_white(vx[4], vy[4], vz[4], vx[5], vy[5], vz[5], vx[1], vy[1], vz[1], vx[0], vy[0], vz[0], c_bot);
    emit_solid_quad_white(vx[4], vy[4], vz[4], vx[5], vy[5], vz[5], vx[7], vy[7], vz[7], vx[6], vy[6], vz[6], c_fb);
    emit_solid_quad_white(vx[1], vy[1], vz[1], vx[0], vy[0], vz[0], vx[2], vy[2], vz[2], vx[3], vy[3], vz[3], c_fb);
    emit_solid_quad_white(vx[5], vy[5], vz[5], vx[1], vy[1], vz[1], vx[3], vy[3], vz[3], vx[7], vy[7], vz[7], c_lr);
    emit_solid_quad_white(vx[0], vy[0], vz[0], vx[4], vy[4], vz[4], vx[6], vy[6], vz[6], vx[2], vy[2], vz[2], c_lr);
}

static void draw_character_ps3(
    float px, float py, float pz, float yaw, float pitch,
    float walk_phase, float swing_amt, int held_item, int flags,
    float sr, float sg, float sb
) {
    float cosY = cosf(yaw), sinY = sinf(yaw);
    int moving = (flags & MC_ANIM_MOVING) != 0;
    int airborne = (flags & (MC_ANIM_AIRBORNE | MC_ANIM_FLYING)) != 0;
    float legSw = airborne ? 0.35f : (moving ? sinf(walk_phase) * 0.58f : 0.0f);
    float leftArmSw = airborne ? -0.45f : -legSw * 0.9f;
    float rightArmSw = (airborne ? -0.35f : legSw * 0.9f) + swing_amt * 1.15f;
    float headP = pitch;
    if (headP > 0.75f) headP = 0.75f;
    if (headP < -0.75f) headP = -0.75f;

    /* Left & Right Legs (trousers + dark boots) */
    draw_char_box_rot(px, py, pz, cosY, sinY, 0.72f,  legSw, -0.21f, 0.14f, -0.11f, -0.01f, 0.72f, 0.11f, 0.18f, 0.24f, 0.42f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 0.72f,  legSw, -0.21f, 0.00f, -0.12f, -0.01f, 0.14f, 0.11f, 0.20f, 0.15f, 0.13f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 0.72f, -legSw,  0.01f, 0.14f, -0.11f,  0.21f, 0.72f, 0.11f, 0.18f, 0.24f, 0.42f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 0.72f, -legSw,  0.01f, 0.00f, -0.12f,  0.21f, 0.14f, 0.11f, 0.20f, 0.15f, 0.13f);

    /* Torso (platform jacket + belt + gold buckle) */
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.0f, 0.0f, -0.22f, 0.80f, -0.12f, 0.22f, 1.38f, 0.12f, sr, sg, sb);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.0f, 0.0f, -0.23f, 0.72f, -0.13f, 0.23f, 0.80f, 0.13f, 0.18f, 0.14f, 0.12f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.0f, 0.0f, -0.06f, 0.72f, -0.14f, 0.06f, 0.80f, -0.12f, 0.96f, 0.78f, 0.24f);

    /* Left & Right Arms (jacket upper sleeve + skin forearm/hand) */
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, leftArmSw,  -0.39f, 1.06f, -0.09f, -0.23f, 1.36f, 0.09f, sr, sg, sb);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, leftArmSw,  -0.39f, 0.76f, -0.09f, -0.23f, 1.06f, 0.09f, 0.95f, 0.78f, 0.62f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, rightArmSw,  0.23f, 1.06f, -0.09f,  0.39f, 1.36f, 0.09f, sr, sg, sb);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, rightArmSw,  0.23f, 0.76f, -0.09f,  0.39f, 1.06f, 0.09f, 0.95f, 0.78f, 0.62f);

    /* Held item in right hand: Pickaxe or Block cube */
    if (held_item == ITEM_PICKAXE || held_item <= 0) {
        draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, rightArmSw,  0.29f, 0.74f, -0.38f, 0.33f, 0.78f, -0.05f, 0.56f, 0.36f, 0.16f);
        draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, rightArmSw,  0.28f, 0.66f, -0.42f, 0.34f, 0.88f, -0.35f, 0.32f, 0.85f, 0.95f);
    } else {
        float br, bg, bb;
        block_color_rgb((uint8_t)held_item, 0, &br, &bg, &bb);
        draw_char_box_rot(px, py, pz, cosY, sinY, 1.34f, rightArmSw,  0.22f, 0.68f, -0.26f, 0.40f, 0.86f, -0.08f, br, bg, bb);
    }

    /* Head + 3D Hair Cap + Eyes & Mouth */
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.21f, 1.38f, -0.21f, 0.21f, 1.80f, 0.21f, 0.95f, 0.78f, 0.62f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.23f, 1.72f, -0.23f, 0.23f, 1.84f, 0.23f, 0.22f, 0.15f, 0.11f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.23f, 1.48f,  0.16f, 0.23f, 1.74f, 0.23f, 0.22f, 0.15f, 0.11f);
    /* Eyes (white sclera + dark pupils on -Z front face) */
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.14f, 1.56f, -0.22f, -0.04f, 1.62f, -0.20f, 0.98f, 0.98f, 0.98f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP,  0.04f, 1.56f, -0.22f,  0.14f, 1.62f, -0.20f, 0.98f, 0.98f, 0.98f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.10f, 1.56f, -0.225f, -0.05f, 1.61f, -0.21f, 0.12f, 0.25f, 0.55f);
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP,  0.05f, 1.56f, -0.225f,  0.10f, 1.61f, -0.21f, 0.12f, 0.25f, 0.55f);
    /* Mouth */
    draw_char_box_rot(px, py, pz, cosY, sinY, 1.38f, headP, -0.07f, 1.45f, -0.22f,  0.07f, 1.48f, -0.20f, 0.58f, 0.30f, 0.24f);
}

static void draw_wire_cube(int bx, int by, int bz) {
    float x0 = (float)bx - 0.01f, x1 = (float)bx + 1.01f;
    float y0 = (float)by - 0.01f, y1 = (float)by + 1.01f;
    float z0 = (float)bz - 0.01f, z1 = (float)bz + 1.01f;
    u32 c = 0x111111FF;

    tiny3d_SetPolygon(TINY3D_LINES);
    tiny3d_VertexPos(x0, y0, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y0, z0); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y0, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y0, z1); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y0, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y0, z1); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x0, y0, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y0, z0); tiny3d_VertexColor(c);

    tiny3d_VertexPos(x0, y1, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y1, z0); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y1, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y1, z1); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y1, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y1, z1); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x0, y1, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y1, z0); tiny3d_VertexColor(c);

    tiny3d_VertexPos(x0, y0, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y1, z0); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y0, z0); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y1, z0); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x1, y0, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x1, y1, z1); tiny3d_VertexColor(c);
    tiny3d_VertexPos(x0, y0, z1); tiny3d_VertexColor(c); tiny3d_VertexPos(x0, y1, z1); tiny3d_VertexColor(c);
    tiny3d_End();
}

/* ---------- 2D Textured HUD & Bitmap Text ---------- */

static void draw_2d_rect(float x, float y, float w, float h, u32 rgba) {
    float u0, v0, u1, v1;
    tile_uv(TILE_WHITE, &u0, &v0, &u1, &v1);
    tiny3d_VertexPos(x,     y,     0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u0, v0);
    tiny3d_VertexPos(x + w, y,     0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u1, v0);
    tiny3d_VertexPos(x + w, y + h, 0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u1, v1);
    tiny3d_VertexPos(x,     y + h, 0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u0, v1);
}

static void draw_2d_tile(float x, float y, float w, float h, int tile, u32 rgba) {
    float u0, v0, u1, v1;
    tile_uv(tile, &u0, &v0, &u1, &v1);
    tiny3d_VertexPos(x,     y,     0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u0, v0);
    tiny3d_VertexPos(x + w, y,     0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u1, v0);
    tiny3d_VertexPos(x + w, y + h, 0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u1, v1);
    tiny3d_VertexPos(x,     y + h, 0.0f); tiny3d_VertexColor(rgba); tiny3d_VertexTexture(u0, v1);
}

static void draw_text_2d(float x, float y, float size, u32 rgba, const char *str) {
    float cx = x;
    float adv = size * 0.72f;
    for (int i = 0; str[i] != '\0'; i++) {
        int ch = toupper((unsigned char)str[i]);
        if (ch < 32 || ch > 95) ch = 32;
        if (ch != 32) {
            int tile = TILE_FONT_BASE + (ch - 32);
            /* Subtle drop shadow + crisp foreground glyph */
            draw_2d_tile(cx + 1.0f, y + 1.0f, size, size, tile, 0x000000CC);
            draw_2d_tile(cx, y, size, size, tile, rgba);
        }
        cx += adv;
    }
}

/* ---------- First-Person 3D Hammer / Held Item ---------- */

static void render_first_person_hand(MATRIX *proj) {
    /* Clear Z-buffer so the held hammer never clips into blocks */
    tiny3d_Clear(0, TINY3D_CLEAR_ZBUFFER);
    tiny3d_Project3D();
    tiny3d_SetProjectionMatrix(proj);

    float bobY = sinf(g_walk_bob * 8.0f) * 0.018f;
    float bobX = cosf(g_walk_bob * 4.0f) * 0.015f;
    float swing = 0.0f;
    if (g_swing_timer > 0.0f) {
        float t = g_swing_timer / 0.22f; /* 1 -> 0 */
        swing = sinf((1.0f - t) * PI_F);
    }

    /* Camera-space hand placement (+X right, -Y down, +Z forward) */
    MATRIX handMat = MatrixIdentity();
    handMat = MatrixMultiply(MatrixRotationY(0.45f), handMat);
    handMat = MatrixMultiply(MatrixRotationZ(-0.18f - swing * 0.55f), handMat);
    handMat = MatrixMultiply(MatrixRotationX(-0.22f + swing * 0.85f), handMat);
    handMat = MatrixMultiply(handMat, MatrixTranslation(0.42f + bobX - swing * 0.14f,
                                                        -0.34f + bobY - swing * 0.08f,
                                                        0.82f - swing * 0.12f));
    tiny3d_SetMatrixModelView(&handMat);

    tiny3d_SetPolygon(TINY3D_QUADS);
    /* Forearm + Fist */
    draw_solid_box(-0.07f, -0.34f, -0.06f, 0.07f, 0.02f, 0.08f, 0.96f, 0.80f, 0.64f);

    uint8_t held = g_hotbar_items[g_hotbar_idx];
    if (held == ITEM_PICKAXE) {
        /* Wooden pickaxe handle + top peg */
        draw_solid_box(-0.022f, 0.0f, -0.022f, 0.022f, 0.46f, 0.022f, 0.56f, 0.36f, 0.16f);
        draw_solid_box(-0.018f, 0.46f, -0.018f, 0.018f, 0.50f, 0.018f, 0.46f, 0.28f, 0.12f);
        /* Dark binding collar */
        draw_solid_box(-0.045f, 0.39f, -0.036f, 0.045f, 0.46f, 0.036f, 0.35f, 0.40f, 0.46f);
        /* Curved voxel pickaxe head (arched diamond-cyan steel) */
        draw_solid_box(-0.10f, 0.40f, -0.026f,  0.10f, 0.45f, 0.026f, 0.32f, 0.85f, 0.95f);
        draw_solid_box(-0.18f, 0.36f, -0.024f, -0.09f, 0.42f, 0.024f, 0.32f, 0.85f, 0.95f);
        draw_solid_box( 0.09f, 0.36f, -0.024f,  0.18f, 0.42f, 0.024f, 0.32f, 0.85f, 0.95f);
        draw_solid_box(-0.24f, 0.30f, -0.022f, -0.16f, 0.37f, 0.022f, 0.42f, 0.90f, 0.98f);
        draw_solid_box( 0.16f, 0.30f, -0.022f,  0.24f, 0.37f, 0.022f, 0.42f, 0.90f, 0.98f);
        draw_solid_box(-0.27f, 0.25f, -0.018f, -0.22f, 0.31f, 0.018f, 0.58f, 0.95f, 1.00f);
        draw_solid_box( 0.22f, 0.25f, -0.018f,  0.27f, 0.31f, 0.018f, 0.58f, 0.95f, 1.00f);
    } else if (g_inv_counts[held] > 0) {
        /* Mini held block cube */
        float r, g, b;
        block_color_rgb(held, 0, &r, &g, &b);
        draw_solid_box(-0.11f, 0.02f, -0.11f, 0.11f, 0.24f, 0.11f, r, g, b);
    }
    tiny3d_End();
}

/* ---------- Main 3D + 2D HUD Render ---------- */

static void render_scene(void) {
    tiny3d_Clear(0xFF87CEEB, TINY3D_CLEAR_ALL);
    tiny3d_Project3D();

    MATRIX proj = MatrixProjPerspective(60.0f, 1.0f, 0.00125f, 300.0f);
    tiny3d_SetProjectionMatrix(&proj);

    float camX = g_px, camY = g_py + 1.6f, camZ = g_pz;
    if (g_third_person) {
        float fx = sinf(g_yaw) * cosf(g_pitch);
        float fy = sinf(g_pitch);
        float fz = -cosf(g_yaw) * cosf(g_pitch);
        camX = g_px - fx * 3.2f;
        camY = g_py + 1.85f - fy * 3.2f;
        camZ = g_pz - fz * 3.2f;
    }
    MATRIX view = build_camera_view(camX, camY, camZ, g_yaw, g_pitch);
    tiny3d_SetMatrixModelView(&view);

    if (g_atlas_mem) {
        tiny3d_SetTexture(0, g_atlas_offset, ATLAS_W, ATLAS_H, ATLAS_W * 4,
                          TINY3D_TEX_FORMAT_A8R8G8B8, TEXTURE_NEAREST);
    }

    float fwdX = sinf(g_yaw);
    float fwdZ = -cosf(g_yaw);
    float rightX = cosf(g_yaw);
    float rightZ = sinf(g_yaw);
    float maxDist2 = (float)(RENDER_DIST * RENDER_DIST);
    float steepPitch = fabsf(g_pitch) > 0.55f ? 1.0f : 0.0f;
    int pcx = (int)floorf(g_px);
    int pcz = (int)floorf(g_pz);

    g_quad_count = 0;
    g_total_quads = 0;
    tiny3d_SetPolygon(TINY3D_QUADS);
    for (int r = 0; r <= RENDER_DIST && g_total_quads < MAX_WORLD_QUADS; r++) {
        int zStart = pcz - r, zEnd = pcz + r;
        int xStart = pcx - r, xEnd = pcx + r;
        for (int z = zStart; z <= zEnd && g_total_quads < MAX_WORLD_QUADS; z++) {
            if (z < 0 || z >= WORLD_SIZE_Z) continue;
            float dz = ((float)z + 0.5f) - g_pz;
            int isBorderZ = (z == zStart || z == zEnd);
            int xStep = isBorderZ ? 1 : (r > 0 ? 2 * r : 1);
            for (int x = xStart; x <= xEnd && g_total_quads < MAX_WORLD_QUADS; x += xStep) {
                if (x < 0 || x >= WORLD_SIZE_X) continue;
                float dx = ((float)x + 0.5f) - g_px;
                float dist2 = dx * dx + dz * dz;
                if (dist2 > maxDist2) continue;

                /* Never cull blocks within 4.5 blocks of the player (fixes looking straight down!) */
                if (dist2 > 20.0f) {
                    float fwdDot = dx * fwdX + dz * fwdZ;
                    if (fwdDot < (steepPitch ? -4.0f : -1.0f)) continue;
                    float sideDot = fabsf(dx * rightX + dz * rightZ);
                    float cone = steepPitch ? 1.8f : (r > 42 ? 1.05f : 1.22f);
                    if (sideDot > fwdDot * cone + 3.5f) continue;
                }

                int yStart = (r > 44) ? (WORLD_SEA_LEVEL - 1) : 0;
                for (int y = yStart; y < WORLD_SIZE_Y; y++) {
                    uint8_t id = world_get(&g_world, x, y, z);
                    if (id == BLOCK_AIR) continue;
                    float fx = (float)x, fy = (float)y, fz = (float)z;
                    float topY = (id == BLOCK_WATER) ? fy + 0.88f : fy + 1.0f;

                    /* Per-face back-face culling doubles visible distance within Tiny3D's 4MB buffer */
                    if (camY >= fy && !world_is_solid(world_get(&g_world, x, y + 1, z)) && world_get(&g_world, x, y + 1, z) != id) {
                        emit_tex_quad(fx, topY, fz, fx + 1, topY, fz, fx + 1, topY, fz + 1, fx, topY, fz + 1,
                                      tile_for_block_face(id, 0), 1.0f);
                    }
                    if (camY < fy && id != BLOCK_WATER && y > 0 && !world_is_solid(world_get(&g_world, x, y - 1, z))) {
                        emit_tex_quad(fx, fy, fz + 1, fx + 1, fy, fz + 1, fx + 1, fy, fz, fx, fy, fz,
                                      tile_for_block_face(id, 1), 0.55f);
                    }
                    if (camZ >= fz + 1.0f && !world_is_solid(world_get(&g_world, x, y, z + 1)) && world_get(&g_world, x, y, z + 1) != id) {
                        emit_tex_quad(fx, fy, fz + 1, fx + 1, fy, fz + 1, fx + 1, topY, fz + 1, fx, topY, fz + 1,
                                      tile_for_block_face(id, 2), 0.85f);
                    }
                    if (camZ <= fz && !world_is_solid(world_get(&g_world, x, y, z - 1)) && world_get(&g_world, x, y, z - 1) != id) {
                        emit_tex_quad(fx + 1, fy, fz, fx, fy, fz, fx, topY, fz, fx + 1, topY, fz,
                                      tile_for_block_face(id, 3), 0.85f);
                    }
                    if (camX >= fx + 1.0f && !world_is_solid(world_get(&g_world, x + 1, y, z)) && world_get(&g_world, x + 1, y, z) != id) {
                        emit_tex_quad(fx + 1, fy, fz + 1, fx + 1, fy, fz, fx + 1, topY, fz, fx + 1, topY, fz + 1,
                                      tile_for_block_face(id, 4), 0.72f);
                    }
                    if (camX <= fx && !world_is_solid(world_get(&g_world, x - 1, y, z)) && world_get(&g_world, x - 1, y, z) != id) {
                        emit_tex_quad(fx, fy, fz, fx, fy, fz + 1, fx, topY, fz + 1, fx, topY, fz,
                                      tile_for_block_face(id, 5), 0.72f);
                    }
                }
            }
        }
    }
    tiny3d_End();

    /* Articulated Remote Players + Local 3rd-Person Player */
    int has_chars = g_third_person;
    for (int i = 0; i < MC_MAX_PLAYERS; i++) {
        if (g_remotes[i].active) { has_chars = 1; break; }
    }
    if (has_chars) {
        tiny3d_SetPolygon(TINY3D_QUADS);
        if (g_third_person) {
            float lsw = g_swing_timer > 0.0f ? sinf((1.0f - g_swing_timer / 0.22f) * PI_F) : 0.0f;
            int lflags = (g_is_moving ? MC_ANIM_MOVING : 0) | (!g_on_ground ? MC_ANIM_AIRBORNE : 0) | (g_fly ? MC_ANIM_FLYING : 0);
            draw_character_ps3(g_px, g_py, g_pz, g_yaw, g_pitch, g_walk_bob * 9.0f, lsw,
                               g_hotbar_items[g_hotbar_idx], lflags, 0.14f, 0.42f, 0.96f);
        }
        for (int i = 0; i < MC_MAX_PLAYERS; i++) {
            if (!g_remotes[i].active) continue;
            float sr = 0.18f, sg = 0.72f, sb = 0.34f;
            if (strcmp(g_remotes[i].platform, "WEB") == 0) { sr = 0.95f; sg = 0.50f; sb = 0.14f; }
            else if (strcmp(g_remotes[i].platform, "PS3") == 0) { sr = 0.14f; sg = 0.42f; sb = 0.96f; }
            draw_character_ps3(g_remotes[i].x, g_remotes[i].y, g_remotes[i].z,
                               g_remotes[i].yaw, g_remotes[i].pitch,
                               g_remotes[i].walk_phase, g_remotes[i].swing,
                               g_remotes[i].held_item, g_remotes[i].flags,
                               sr, sg, sb);
        }
        tiny3d_End();
    }

    /* Target block wireframe outline */
    int hx, hy, hz, px, py, pz;
    if (g_ui_mode == UI_NONE && raycast_block(&hx, &hy, &hz, &px, &py, &pz)) {
        draw_wire_cube(hx, hy, hz);
    }

    /* First-person 3D Pickaxe / Held Item (hidden in 3rd-person) */
    if (!g_third_person) {
        render_first_person_hand(&proj);
    }

    /* ---------- 2D HUD (Virtual 848x512) ---------- */
    tiny3d_Project2D();
    tiny3d_SetMatrixModelView(NULL);
    tiny3d_BlendFunc(1, TINY3D_BLEND_FUNC_SRC_RGB_SRC_ALPHA,
                     TINY3D_BLEND_FUNC_DST_RGB_ONE_MINUS_SRC_ALPHA,
                     TINY3D_BLEND_RGB_FUNC_ADD);
    if (g_atlas_mem) {
        tiny3d_SetTexture(0, g_atlas_offset, ATLAS_W, ATLAS_H, ATLAS_W * 4,
                          TINY3D_TEX_FORMAT_A8R8G8B8, TEXTURE_NEAREST);
    }

    tiny3d_SetPolygon(TINY3D_QUADS);

    /* Crosshair */
    if (g_ui_mode == UI_NONE) {
        draw_2d_rect(417, 254, 14, 4, 0x000000AA);
        draw_2d_rect(422, 249, 4, 14, 0x000000AA);
        draw_2d_rect(418, 255, 12, 2, 0xFFFFFFFF);
        draw_2d_rect(423, 250, 2, 12, 0xFFFFFFFF);
    }

    /* Top-left status bar */
    draw_2d_rect(14, 12, 172, 22, 0x101622BB);
    draw_2d_rect(20, 17, 12, 12, g_join_sent ? 0x22DD55FF : 0xEE4433FF);
    draw_text_2d(36, 16, 12, 0xFFFFFFFF, g_join_sent ? "ONLINE" : "OFFLINE");
    if (g_fly) {
        draw_text_2d(120, 16, 12, 0x55CCFFFF, "FLY");
    }

    /* Top-right compact controls legend */
    draw_2d_rect(438, 12, 396, 22, 0x101622AA);
    draw_text_2d(444, 17, 10, 0xDDDDDDFF, "L1:MINE R1:PLACE SQ:INV SEL:CHAT TRI:FLY");

    /* Live Chat Feed (top-left below status) */
    if (g_chat_count > 0) {
        float chatH = g_chat_count * 15.0f + 8.0f;
        draw_2d_rect(14, 40, 380, chatH, 0x0E131CAA);
        for (int i = 0; i < g_chat_count; i++) {
            draw_text_2d(20, 44 + i * 15.0f, 11, g_chat_log[i].color, g_chat_log[i].text);
        }
    }

    /* Toast feedback */
    if (g_toast_timer > 0.0f && g_toast[0]) {
        draw_2d_rect(234, 406, 380, 22, 0x101622DD);
        draw_text_2d(246, 411, 11, 0xFFEE66FF, g_toast);
    }

    /* Selected item label above hotbar */
    {
        uint8_t sel = g_hotbar_items[g_hotbar_idx];
        char lbl[32];
        if (sel == ITEM_PICKAXE) snprintf(lbl, sizeof(lbl), "PICKAXE (MINE TOOL)");
        else snprintf(lbl, sizeof(lbl), "%s X%d", item_name(sel), g_inv_counts[sel]);
        draw_text_2d(350, 436, 12, 0xFFFFFFFF, lbl);
    }

    /* Bottom 9-slot Hotbar */
    float barW = 9 * 42 + 8;
    float barX = (848.0f - barW) * 0.5f;
    float barY = 454.0f;
    draw_2d_rect(barX, barY, barW, 46, 0x10141CDD);

    for (int i = 0; i < 9; i++) {
        float sx = barX + 4 + i * 42;
        float sy = barY + 5;
        if (i == g_hotbar_idx) {
            draw_2d_rect(sx - 2, sy - 2, 38, 38, 0xFFFFFFFF);
        } else {
            draw_2d_rect(sx - 1, sy - 1, 36, 36, 0x333B48CC);
        }
        uint8_t item = g_hotbar_items[i];
        int tile = tile_for_block_face(item, 0);
        draw_2d_tile(sx + 1, sy + 1, 32, 32, tile, 0xFFFFFFFF);

        if (item != ITEM_PICKAXE) {
            char num[8];
            snprintf(num, sizeof(num), "%d", g_inv_counts[item]);
            u32 col = (g_inv_counts[item] > 0) ? 0xFFFFFFFF : 0xFF6666FF;
            draw_text_2d(sx + 4, sy + 20, 10, col, num);
        }
    }

    /* ---------- Inventory & Crafting Overlay (Square button) ---------- */
    if (g_ui_mode == UI_INVENTORY) {
        draw_2d_rect(140, 74, 568, 344, 0x101622EE);
        draw_2d_rect(140, 74, 568, 26, 0x1E2A3EFF);
        draw_text_2d(154, 81, 13, 0x88CCFFFF, "INVENTORY & CRAFTING   (X:EQUIP/CRAFT  SQ:CLOSE)");

        /* 9 Block slots in 3x3 grid */
        for (int i = 0; i < 9; i++) {
            int col = i % 3;
            int row = i / 3;
            float bx = 160 + col * 178;
            float by = 114 + row * 56;
            u32 bg = (g_inv_cursor == i) ? 0x2E6299FF : 0x1C2432EE;
            draw_2d_rect(bx, by, 166, 46, bg);
            uint8_t bid = PLACEABLE_BLOCKS[i];
            draw_2d_tile(bx + 6, by + 7, 32, 32, tile_for_block_face(bid, 0), 0xFFFFFFFF);
            char rowtxt[32];
            snprintf(rowtxt, sizeof(rowtxt), "%s", item_name(bid));
            draw_text_2d(bx + 44, by + 10, 11, 0xFFFFFFFF, rowtxt);
            snprintf(rowtxt, sizeof(rowtxt), "QTY: %d", g_inv_counts[bid]);
            draw_text_2d(bx + 44, by + 26, 10, 0xAADDFFFF, rowtxt);
        }

        /* 3 Crafting recipes below */
        draw_text_2d(160, 290, 12, 0xFFEE88FF, "CRAFTING:");
        const char *recipes[3] = {
            "1 WOOD -> 4 PLANKS",
            "2 DIRT + 2 SAND -> 4 BRICK",
            "4 STONE -> 1 GOLD"
        };
        for (int r = 0; r < 3; r++) {
            float ry = 310 + r * 32;
            u32 bg = (g_inv_cursor == 9 + r) ? 0x2D7D46FF : 0x1C2432EE;
            draw_2d_rect(160, ry, 520, 26, bg);
            draw_text_2d(172, ry + 7, 11, 0xFFFFFFFF, recipes[r]);
        }
    }

    /* ---------- Multiplayer Chat Composer Overlay (Select button) ---------- */
    if (g_ui_mode == UI_CHAT) {
        draw_2d_rect(110, 130, 628, 286, 0x101622EE);
        draw_2d_rect(110, 130, 628, 24, 0x1E2A3EFF);
        draw_text_2d(122, 136, 12, 0x88CCFFFF, "CHAT (X:TYPE  SQ:DEL  R1:SPACE  START:SEND  O:CLOSE)");

        /* Draft input box */
        draw_2d_rect(124, 162, 600, 26, 0x080C14FF);
        char prompt[80];
        snprintf(prompt, sizeof(prompt), "> %s_", g_chat_draft);
        draw_text_2d(132, 169, 12, 0xFFFF88FF, prompt);

        /* Row 0: 6 Quick-Chat buttons */
        for (int i = 0; i < 6; i++) {
            float qx = 124 + i * 100;
            u32 bg = (g_kb_row == 0 && g_kb_col == i) ? 0x2D7D46FF : 0x222C3EFF;
            draw_2d_rect(qx, 196, 94, 28, bg);
            draw_text_2d(qx + 4, 205, 9, 0xFFFFFFFF, QUICK_CHATS[i]);
        }

        /* Rows 1..4: Virtual Keyboard */
        for (int r = 0; r < 4; r++) {
            const char *rowStr = KB_ROWS[r];
            for (int c = 0; c < 10; c++) {
                float kx = 124 + c * 60;
                float ky = 234 + r * 42;
                u32 bg = (g_kb_row == r + 1 && g_kb_col == c) ? 0x2E6299FF : 0x1D2534FF;
                draw_2d_rect(kx, ky, 54, 34, bg);
                char keyLbl[6];
                if (rowStr[c] == ' ') snprintf(keyLbl, sizeof(keyLbl), "SPC");
                else { keyLbl[0] = rowStr[c]; keyLbl[1] = '\0'; }
                draw_text_2d(kx + (rowStr[c] == ' ' ? 10 : 20), ky + 10, 13, 0xFFFFFFFF, keyLbl);
            }
        }
    }

    tiny3d_End();
    tiny3d_BlendFunc(0, 0, 0, 0);
    tiny3d_Flip();
}

int main(void) {
    sysModuleLoad(SYSMODULE_NET);
    netInitialize();
    ioPadInit(7);
    sysUtilRegisterCallback(SYSUTIL_EVENT_SLOT0, sysutil_cb, NULL);

    tiny3d_Init(4 * 1024 * 1024);
    tiny3d_UserViewport(0, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f, 1.0f);
    build_texture_atlas();

    /* Starter survival inventory */
    memset(g_inv_counts, 0, sizeof(g_inv_counts));
    g_inv_counts[BLOCK_GRASS]  = 16;
    g_inv_counts[BLOCK_DIRT]   = 16;
    g_inv_counts[BLOCK_STONE]  = 16;
    g_inv_counts[BLOCK_WOOD]   = 12;
    g_inv_counts[BLOCK_LEAVES] = 12;
    g_inv_counts[BLOCK_SAND]   = 12;
    g_inv_counts[BLOCK_PLANKS] = 24;
    g_inv_counts[BLOCK_BRICK]  = 12;
    g_inv_counts[BLOCK_GOLD]   = 8;

    world_generate(&g_world);
    g_py = (float)world_find_spawn_y(&g_world, (int)g_px, (int)g_pz);
    load_server_config();
    net_connect();

    padInfo padinfo;
    padData paddata;
    int prev_l1 = 0, prev_r1 = 0, prev_l2 = 0, prev_r2 = 0;
    int prev_tri = 0, prev_sq = 0, prev_cross = 0, prev_circle = 0;
    int prev_start = 0, prev_sel = 0, prev_r3 = 0;
    int prev_up = 0, prev_down = 0, prev_left = 0, prev_right = 0;
    int frame = 0;
    const float dt = 1.0f / 60.0f;

    while (g_running) {
        sysUtilCheckCallback();
        ioPadGetInfo(&padinfo);

        if (g_swing_timer > 0.0f) {
            g_swing_timer -= dt;
            if (g_swing_timer < 0.0f) g_swing_timer = 0.0f;
        }
        if (g_toast_timer > 0.0f) {
            g_toast_timer -= dt;
            if (g_toast_timer < 0.0f) g_toast_timer = 0.0f;
        }

        if (padinfo.status[0]) {
            ioPadGetData(0, &paddata);

            int p_up     = paddata.BTN_UP && !prev_up;
            int p_down   = paddata.BTN_DOWN && !prev_down;
            int p_left   = paddata.BTN_LEFT && !prev_left;
            int p_right  = paddata.BTN_RIGHT && !prev_right;
            int p_cross  = paddata.BTN_CROSS && !prev_cross;
            int p_circle = paddata.BTN_CIRCLE && !prev_circle;
            int p_sq     = paddata.BTN_SQUARE && !prev_sq;
            int p_tri    = paddata.BTN_TRIANGLE && !prev_tri;
            int p_l1     = paddata.BTN_L1 && !prev_l1;
            int p_r1     = paddata.BTN_R1 && !prev_r1;
            int p_l2     = paddata.BTN_L2 && !prev_l2;
            int p_r2     = paddata.BTN_R2 && !prev_r2;
            int p_start  = paddata.BTN_START && !prev_start;
            int p_sel    = paddata.BTN_SELECT && !prev_sel;
            int p_r3     = paddata.BTN_R3 && !prev_r3;

            if (g_ui_mode == UI_INVENTORY) {
                if (p_sq || p_circle) {
                    g_ui_mode = UI_NONE;
                } else {
                    if (p_right) {
                        if (g_inv_cursor < 9) g_inv_cursor = (g_inv_cursor % 3 == 2) ? g_inv_cursor - 2 : g_inv_cursor + 1;
                    }
                    if (p_left) {
                        if (g_inv_cursor < 9) g_inv_cursor = (g_inv_cursor % 3 == 0) ? g_inv_cursor + 2 : g_inv_cursor - 1;
                    }
                    if (p_down) {
                        if (g_inv_cursor < 6) g_inv_cursor += 3;
                        else if (g_inv_cursor < 9) g_inv_cursor = 9;
                        else if (g_inv_cursor < 11) g_inv_cursor++;
                    }
                    if (p_up) {
                        if (g_inv_cursor > 9) g_inv_cursor--;
                        else if (g_inv_cursor == 9) g_inv_cursor = 6;
                        else if (g_inv_cursor >= 3) g_inv_cursor -= 3;
                    }
                    if (p_cross) {
                        if (g_inv_cursor < 9) {
                            int targetSlot = (g_hotbar_idx == 0) ? 1 : g_hotbar_idx;
                            g_hotbar_items[targetSlot] = PLACEABLE_BLOCKS[g_inv_cursor];
                            g_hotbar_idx = targetSlot;
                            show_toast("EQUIPPED TO HOTBAR!");
                            g_ui_mode = UI_NONE;
                        } else if (g_inv_cursor == 9) {
                            if (g_inv_counts[BLOCK_WOOD] >= 1) {
                                g_inv_counts[BLOCK_WOOD] -= 1;
                                g_inv_counts[BLOCK_PLANKS] += 4;
                                if (g_inv_counts[BLOCK_PLANKS] > MAX_STACK) g_inv_counts[BLOCK_PLANKS] = MAX_STACK;
                                show_toast("CRAFTED 4 PLANKS!");
                            } else show_toast("NEED 1 WOOD!");
                        } else if (g_inv_cursor == 10) {
                            if (g_inv_counts[BLOCK_DIRT] >= 2 && g_inv_counts[BLOCK_SAND] >= 2) {
                                g_inv_counts[BLOCK_DIRT] -= 2;
                                g_inv_counts[BLOCK_SAND] -= 2;
                                g_inv_counts[BLOCK_BRICK] += 4;
                                if (g_inv_counts[BLOCK_BRICK] > MAX_STACK) g_inv_counts[BLOCK_BRICK] = MAX_STACK;
                                show_toast("CRAFTED 4 BRICK!");
                            } else show_toast("NEED 2 DIRT + 2 SAND!");
                        } else if (g_inv_cursor == 11) {
                            if (g_inv_counts[BLOCK_STONE] >= 4) {
                                g_inv_counts[BLOCK_STONE] -= 4;
                                g_inv_counts[BLOCK_GOLD] += 1;
                                if (g_inv_counts[BLOCK_GOLD] > MAX_STACK) g_inv_counts[BLOCK_GOLD] = MAX_STACK;
                                show_toast("CRAFTED 1 GOLD!");
                            } else show_toast("NEED 4 STONE!");
                        }
                    }
                }
            } else if (g_ui_mode == UI_CHAT) {
                if (p_circle || p_sel) {
                    g_ui_mode = UI_NONE;
                } else {
                    if (p_up) {
                        g_kb_row = (g_kb_row + 4) % 5;
                        if (g_kb_row == 0 && g_kb_col > 5) g_kb_col = 5;
                    }
                    if (p_down) {
                        g_kb_row = (g_kb_row + 1) % 5;
                        if (g_kb_row == 0 && g_kb_col > 5) g_kb_col = 5;
                    }
                    int cols = (g_kb_row == 0) ? 6 : 10;
                    if (p_left) g_kb_col = (g_kb_col + cols - 1) % cols;
                    if (p_right) g_kb_col = (g_kb_col + 1) % cols;

                    if (p_sq && g_chat_len > 0) {
                        g_chat_draft[--g_chat_len] = '\0';
                    }
                    if (p_r1 && g_chat_len < (int)sizeof(g_chat_draft) - 2) {
                        g_chat_draft[g_chat_len++] = ' ';
                        g_chat_draft[g_chat_len] = '\0';
                    }
                    if (p_cross) {
                        if (g_kb_row == 0) {
                            send_chat_message(QUICK_CHATS[g_kb_col]);
                            g_ui_mode = UI_NONE;
                        } else if (g_chat_len < (int)sizeof(g_chat_draft) - 2) {
                            g_chat_draft[g_chat_len++] = KB_ROWS[g_kb_row - 1][g_kb_col];
                            g_chat_draft[g_chat_len] = '\0';
                        }
                    }
                    if (p_start) {
                        if (g_chat_len > 0) {
                            send_chat_message(g_chat_draft);
                            g_chat_draft[0] = '\0';
                            g_chat_len = 0;
                        }
                        g_ui_mode = UI_NONE;
                    }
                }
            } else {
                /* Gameplay Controls */
                if (p_sq) { g_ui_mode = UI_INVENTORY; }
                else if (p_sel) { g_ui_mode = UI_CHAT; }
                else {
                    float lx = ((float)paddata.ANA_L_H - 128.0f) / 128.0f;
                    float ly = ((float)paddata.ANA_L_V - 128.0f) / 128.0f;
                    float rx = ((float)paddata.ANA_R_H - 128.0f) / 128.0f;
                    float ry = ((float)paddata.ANA_R_V - 128.0f) / 128.0f;
                    if (fabsf(lx) < 0.16f) lx = 0.0f;
                    if (fabsf(ly) < 0.16f) ly = 0.0f;
                    if (fabsf(rx) < 0.16f) rx = 0.0f;
                    if (fabsf(ry) < 0.16f) ry = 0.0f;

                    if (paddata.BTN_UP) ly = -1.0f;
                    if (paddata.BTN_DOWN) ly = 1.0f;
                    if (paddata.BTN_LEFT) lx = -1.0f;
                    if (paddata.BTN_RIGHT) lx = 1.0f;

                    g_yaw += rx * 2.4f * dt;
                    g_pitch -= ry * 2.0f * dt;
                    if (g_pitch > 1.45f) g_pitch = 1.45f;
                    if (g_pitch < -1.45f) g_pitch = -1.45f;

                    float fwd = -ly;
                    float str = lx;
                    float speed = g_fly ? 9.5f : 5.0f;
                    float nx = g_px + (sinf(g_yaw) * fwd + cosf(g_yaw) * str) * speed * dt;
                    float nz = g_pz + (-cosf(g_yaw) * fwd + sinf(g_yaw) * str) * speed * dt;
                    if (nx < 1.0f) nx = 1.0f;
                    if (nx > (float)WORLD_SIZE_X - 1.0f) nx = (float)WORLD_SIZE_X - 1.0f;
                    if (nz < 1.0f) nz = 1.0f;
                    if (nz > (float)WORLD_SIZE_Z - 1.0f) nz = (float)WORLD_SIZE_Z - 1.0f;

                    if (!player_collides(nx, g_py, g_pz)) g_px = nx;
                    if (!player_collides(g_px, g_py, nz)) g_pz = nz;

                    g_is_moving = (fabsf(fwd) > 0.1f || fabsf(str) > 0.1f);
                    if (g_is_moving && g_on_ground && !g_fly) {
                        g_walk_bob += dt;
                    }

                    if (p_tri) {
                        g_fly = !g_fly;
                        g_vy = 0;
                        show_toast(g_fly ? "FLY MODE ON" : "WALK MODE");
                    }
                    if (p_r3) {
                        g_third_person = !g_third_person;
                        show_toast(g_third_person ? "THIRD-PERSON VIEW" : "FIRST-PERSON VIEW");
                    }
                    if (p_start) {
                        load_server_config();
                        net_connect();
                        show_toast("RECONNECTING...");
                    }
                    if (p_l2) g_hotbar_idx = (g_hotbar_idx + 8) % 9;
                    if (p_r2) g_hotbar_idx = (g_hotbar_idx + 1) % 9;

                    /* L1 = Mine block (requires Hammer in Slot 1!) */
                    if (p_l1) {
                        g_swing_timer = 0.22f;
                        if (g_hotbar_items[g_hotbar_idx] != ITEM_PICKAXE) {
                            show_toast("EQUIP PICKAXE (SLOT 1) TO MINE!");
                        } else {
                            int hx, hy, hz, px, py, pz;
                            if (raycast_block(&hx, &hy, &hz, &px, &py, &pz)) {
                                uint8_t mined = world_get(&g_world, hx, hy, hz);
                                if (mined != BLOCK_BEDROCK && mined != BLOCK_AIR) {
                                    world_set(&g_world, hx, hy, hz, BLOCK_AIR);
                                    if (mined < 12 && g_inv_counts[mined] < MAX_STACK) {
                                        g_inv_counts[mined]++;
                                    }
                                    char msg[64];
                                    snprintf(msg, sizeof(msg), "BLOCK %d %d %d 0\n", hx, hy, hz);
                                    net_send_line(msg);
                                }
                            }
                        }
                    }

                    /* R1 = Place selected block from inventory */
                    if (p_r1) {
                        uint8_t blk = g_hotbar_items[g_hotbar_idx];
                        if (blk == ITEM_PICKAXE) {
                            show_toast("SWITCH TO A BLOCK (L2/R2) TO PLACE!");
                        } else if (g_inv_counts[blk] <= 0) {
                            show_toast("OUT OF BLOCKS! MINE OR CRAFT MORE!");
                        } else {
                            int hx, hy, hz, px, py, pz;
                            if (raycast_block(&hx, &hy, &hz, &px, &py, &pz) &&
                                !block_overlaps_player(px, py, pz)) {
                                world_set(&g_world, px, py, pz, blk);
                                g_inv_counts[blk]--;
                                g_swing_timer = 0.18f;
                                char msg[64];
                                snprintf(msg, sizeof(msg), "BLOCK %d %d %d %d\n", px, py, pz, (int)blk);
                                net_send_line(msg);
                            }
                        }
                    }

                    if (g_fly) {
                        if (paddata.BTN_CROSS) g_py += 6.5f * dt;
                        if (paddata.BTN_CIRCLE) g_py -= 6.5f * dt;
                    } else {
                        if (g_on_ground && paddata.BTN_CROSS) {
                            g_vy = 8.2f;
                            g_on_ground = 0;
                        }
                        g_vy -= 24.0f * dt;
                        float ny = g_py + g_vy * dt;
                        if (player_collides(g_px, ny, g_pz)) {
                            if (g_vy < 0.0f) {
                                g_py = floorf(ny) + 1.0f;
                                g_on_ground = 1;
                            }
                            g_vy = 0.0f;
                        } else {
                            g_py = ny;
                            g_on_ground = 0;
                        }
                    }
                }
            }

            prev_l1 = paddata.BTN_L1;
            prev_r1 = paddata.BTN_R1;
            prev_l2 = paddata.BTN_L2;
            prev_r2 = paddata.BTN_R2;
            prev_tri = paddata.BTN_TRIANGLE;
            prev_sq = paddata.BTN_SQUARE;
            prev_cross = paddata.BTN_CROSS;
            prev_circle = paddata.BTN_CIRCLE;
            prev_start = paddata.BTN_START;
            prev_sel = paddata.BTN_SELECT;
            prev_r3 = paddata.BTN_R3;
            prev_up = paddata.BTN_UP;
            prev_down = paddata.BTN_DOWN;
            prev_left = paddata.BTN_LEFT;
            prev_right = paddata.BTN_RIGHT;
        }

        net_poll();
        if (g_sock >= 0 && !g_join_sent) {
            if (net_send_line("JOIN PS3 PlayStation3\n") > 0) {
                g_join_sent = 1;
            }
        }
        if ((frame++ % 3) == 0 && g_join_sent) {
            float sw = g_swing_timer > 0.0f ? sinf((1.0f - g_swing_timer / 0.22f) * PI_F) : 0.0f;
            int aflags = (g_is_moving ? MC_ANIM_MOVING : 0) | (!g_on_ground ? MC_ANIM_AIRBORNE : 0) | (g_fly ? MC_ANIM_FLYING : 0);
            char msg[160];
            snprintf(msg, sizeof(msg), "MOVE %.2f %.2f %.2f %.3f %.3f %.2f %.2f %d %d\n",
                     g_px, g_py, g_pz, g_yaw, g_pitch, g_walk_bob * 9.0f, sw,
                     (int)g_hotbar_items[g_hotbar_idx], aflags);
            net_send_line(msg);
        }

        render_scene();
    }

    if (g_sock >= 0) close(g_sock);
    ioPadEnd();
    netDeinitialize();
    return 0;
}
