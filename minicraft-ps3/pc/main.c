/*
 * MiniCraft Cross-Play — Native PC/Mac 3D Client (SDL2 + OpenGL + TCP :7777)
 * Plays live with PS3 Native Homebrew and GitHub Pages Web clients via server/index.js
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <errno.h>

#ifdef _WIN32
  #include <winsock2.h>
  #include <ws2tcpip.h>
  typedef SOCKET sock_t;
  #define SOCK_INVALID INVALID_SOCKET
  #define close_sock closesocket
#else
  #include <unistd.h>
  #include <fcntl.h>
  #include <sys/socket.h>
  #include <arpa/inet.h>
  #include <netinet/tcp.h>
  typedef int sock_t;
  #define SOCK_INVALID (-1)
  #define close_sock close
#endif

#include <SDL.h>
#ifdef __APPLE__
  #define GL_SILENCE_DEPRECATION
  #include <OpenGL/gl.h>
#else
  #include <GL/gl.h>
#endif

#include "../common/world_gen.h"
#include "../common/protocol.h"

#define PI_F 3.14159265358979f

static VoxelWorld g_world;
static RemotePlayer g_remotes[MC_MAX_PLAYERS];
static sock_t g_sock = SOCK_INVALID;
static char g_rxbuf[2048];
static int g_rxlen = 0;

/* Local player state */
static float g_px = 128.5f, g_py = 20.0f, g_pz = 128.5f;
static float g_vy = 0.0f;
static float g_yaw = 0.0f, g_pitch = 0.0f;
static int g_on_ground = 0;
static int g_fly = 0;
static uint8_t g_selected_block = BLOCK_PLANKS;

static const uint8_t HOTBAR_BLOCKS[9] = {
    BLOCK_GRASS, BLOCK_DIRT, BLOCK_STONE, BLOCK_WOOD,
    BLOCK_LEAVES, BLOCK_SAND, BLOCK_PLANKS, BLOCK_BRICK, BLOCK_GOLD
};

/* ---------- Networking (non-blocking TCP) ---------- */

static void net_send_line(const char *line) {
    if (g_sock == SOCK_INVALID) return;
    size_t len = strlen(line);
    send(g_sock, line, (int)len, 0);
}

static void net_connect(const char *ip, int port) {
#ifdef _WIN32
    WSADATA wsa;
    WSAStartup(MAKEWORD(2, 2), &wsa);
#endif
    g_sock = socket(AF_INET, SOCK_STREAM, 0);
    if (g_sock == SOCK_INVALID) return;

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    inet_pton(AF_INET, ip, &addr.sin_addr);

    if (connect(g_sock, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        printf("[PC] Offline mode (could not connect to %s:%d)\n", ip, port);
        close_sock(g_sock);
        g_sock = SOCK_INVALID;
        return;
    }

    int flag = 1;
    setsockopt(g_sock, IPPROTO_TCP, TCP_NODELAY, (const char *)&flag, sizeof(flag));
#ifdef _WIN32
    u_long nb = 1;
    ioctlsocket(g_sock, FIONBIO, &nb);
#else
    int flags = fcntl(g_sock, F_GETFL, 0);
    fcntl(g_sock, F_SETFL, flags | O_NONBLOCK);
#endif

    printf("[PC] Connected to cross-play server %s:%d\n", ip, port);
    net_send_line("JOIN PC DesktopPlayer\n");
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
            printf("[PC] Assigned player ID #%d\n", id);
        }
    } else if (strncmp(line, "PLAYER ", 7) == 0) {
        int id = 0;
        char plat[8] = "PC";
        float x = 0, y = 0, z = 0, yaw = 0, pitch = 0;
        if (sscanf(line + 7, "%d %7s %f %f %f %f %f", &id, plat, &x, &y, &z, &yaw, &pitch) == 7) {
            RemotePlayer *rp = find_or_alloc_remote(id);
            if (rp) {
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
    }
}

static void net_poll(void) {
    if (g_sock == SOCK_INVALID) return;
    char tmp[512];
    int n = (int)recv(g_sock, tmp, sizeof(tmp) - 1, 0);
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
        printf("[PC] Disconnected from server\n");
        close_sock(g_sock);
        g_sock = SOCK_INVALID;
    }
}

/* ---------- Voxel Raycast ---------- */

static int raycast_block(int *hx, int *hy, int *hz, int *px, int *py, int *pz) {
    float dx = sinf(g_yaw) * cosf(g_pitch);
    float dy = sinf(g_pitch);
    float dz = -cosf(g_yaw) * cosf(g_pitch);

    float ex = g_px, ey = g_py + 1.6f, ez = g_pz;
    int lx = (int)floorf(ex), ly = (int)floorf(ey), lz = (int)floorf(ez);

    for (float t = 0.05f; t < 6.0f; t += 0.05f) {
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

/* ---------- OpenGL Rendering ---------- */

static void set_perspective(float fov_deg, float aspect, float near_z, float far_z) {
    float f = 1.0f / tanf(fov_deg * 0.5f * PI_F / 180.0f);
    float m[16] = {
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far_z + near_z) / (near_z - far_z), -1.0f,
        0, 0, (2.0f * far_z * near_z) / (near_z - far_z), 0
    };
    glLoadMatrixf(m);
}

static void draw_box(float x0, float y0, float z0, float x1, float y1, float z1, float r, float g, float b) {
    glColor3f(r, g, b);
    /* Top */
    glVertex3f(x0, y1, z0); glVertex3f(x1, y1, z0); glVertex3f(x1, y1, z1); glVertex3f(x0, y1, z1);
    /* Bottom */
    glColor3f(r * 0.6f, g * 0.6f, b * 0.6f);
    glVertex3f(x0, y0, z1); glVertex3f(x1, y0, z1); glVertex3f(x1, y0, z0); glVertex3f(x0, y0, z0);
    /* +Z */
    glColor3f(r * 0.85f, g * 0.85f, b * 0.85f);
    glVertex3f(x0, y0, z1); glVertex3f(x1, y0, z1); glVertex3f(x1, y1, z1); glVertex3f(x0, y1, z1);
    /* -Z */
    glVertex3f(x1, y0, z0); glVertex3f(x0, y0, z0); glVertex3f(x0, y1, z0); glVertex3f(x1, y1, z0);
    /* +X */
    glColor3f(r * 0.72f, g * 0.72f, b * 0.72f);
    glVertex3f(x1, y0, z1); glVertex3f(x1, y0, z0); glVertex3f(x1, y1, z0); glVertex3f(x1, y1, z1);
    /* -X */
    glVertex3f(x0, y0, z0); glVertex3f(x0, y0, z1); glVertex3f(x0, y1, z1); glVertex3f(x0, y1, z0);
}

static void render_world(void) {
    int rdist = 48;
    int minX = (int)g_px - rdist; if (minX < 0) minX = 0;
    int maxX = (int)g_px + rdist; if (maxX >= WORLD_SIZE_X) maxX = WORLD_SIZE_X - 1;
    int minZ = (int)g_pz - rdist; if (minZ < 0) minZ = 0;
    int maxZ = (int)g_pz + rdist; if (maxZ >= WORLD_SIZE_Z) maxZ = WORLD_SIZE_Z - 1;

    glBegin(GL_QUADS);
    for (int y = 0; y < WORLD_SIZE_Y; y++) {
        for (int z = minZ; z <= maxZ; z++) {
            for (int x = minX; x <= maxX; x++) {
                uint8_t id = world_get(&g_world, x, y, z);
                if (id == BLOCK_AIR) continue;
                float r, g, b;
                float fx = (float)x, fy = (float)y, fz = (float)z;
                float topY = (id == BLOCK_WATER) ? fy + 0.88f : fy + 1.0f;

                /* +Y */
                if (!world_is_solid(world_get(&g_world, x, y + 1, z)) && world_get(&g_world, x, y + 1, z) != id) {
                    block_color_rgb(id, 0, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx, topY, fz); glVertex3f(fx + 1, topY, fz);
                    glVertex3f(fx + 1, topY, fz + 1); glVertex3f(fx, topY, fz + 1);
                }
                /* -Y */
                if (id != BLOCK_WATER && !world_is_solid(world_get(&g_world, x, y - 1, z))) {
                    block_color_rgb(id, 1, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx, fy, fz + 1); glVertex3f(fx + 1, fy, fz + 1);
                    glVertex3f(fx + 1, fy, fz); glVertex3f(fx, fy, fz);
                }
                /* +Z */
                if (!world_is_solid(world_get(&g_world, x, y, z + 1)) && world_get(&g_world, x, y, z + 1) != id) {
                    block_color_rgb(id, 2, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx, fy, fz + 1); glVertex3f(fx + 1, fy, fz + 1);
                    glVertex3f(fx + 1, topY, fz + 1); glVertex3f(fx, topY, fz + 1);
                }
                /* -Z */
                if (!world_is_solid(world_get(&g_world, x, y, z - 1)) && world_get(&g_world, x, y, z - 1) != id) {
                    block_color_rgb(id, 3, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx + 1, fy, fz); glVertex3f(fx, fy, fz);
                    glVertex3f(fx, topY, fz); glVertex3f(fx + 1, topY, fz);
                }
                /* +X */
                if (!world_is_solid(world_get(&g_world, x + 1, y, z)) && world_get(&g_world, x + 1, y, z) != id) {
                    block_color_rgb(id, 4, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx + 1, fy, fz + 1); glVertex3f(fx + 1, fy, fz);
                    glVertex3f(fx + 1, topY, fz); glVertex3f(fx + 1, topY, fz + 1);
                }
                /* -X */
                if (!world_is_solid(world_get(&g_world, x - 1, y, z)) && world_get(&g_world, x - 1, y, z) != id) {
                    block_color_rgb(id, 5, &r, &g, &b);
                    glColor3f(r, g, b);
                    glVertex3f(fx, fy, fz); glVertex3f(fx, fy, fz + 1);
                    glVertex3f(fx, topY, fz + 1); glVertex3f(fx, topY, fz);
                }
            }
        }
    }

    /* Remote players (PS3 = PlayStation Blue, WEB = Orange, PC = Green) */
    for (int i = 0; i < MC_MAX_PLAYERS; i++) {
        if (!g_remotes[i].active) continue;
        float x = g_remotes[i].x, y = g_remotes[i].y, z = g_remotes[i].z;
        float sr = 0.2f, sg = 0.8f, sb = 0.35f;
        if (strcmp(g_remotes[i].platform, "PS3") == 0) { sr = 0.15f; sg = 0.45f; sb = 0.98f; }
        else if (strcmp(g_remotes[i].platform, "WEB") == 0) { sr = 0.96f; sg = 0.55f; sb = 0.15f; }
        /* Legs */
        draw_box(x - 0.22f, y, z - 0.18f, x + 0.22f, y + 0.7f, z + 0.18f, 0.2f, 0.25f, 0.45f);
        /* Torso */
        draw_box(x - 0.26f, y + 0.7f, z - 0.2f, x + 0.26f, y + 1.35f, z + 0.2f, sr, sg, sb);
        /* Head */
        draw_box(x - 0.22f, y + 1.35f, z - 0.22f, x + 0.22f, y + 1.8f, z + 0.22f, 0.98f, 0.82f, 0.66f);
    }
    glEnd();
}

static void render_crosshair(int w, int h) {
    glMatrixMode(GL_PROJECTION);
    glPushMatrix();
    glLoadIdentity();
    glOrtho(0, w, h, 0, -1, 1);
    glMatrixMode(GL_MODELVIEW);
    glPushMatrix();
    glLoadIdentity();
    glDisable(GL_DEPTH_TEST);

    glColor3f(1.0f, 1.0f, 1.0f);
    glBegin(GL_LINES);
    glVertex2i(w / 2 - 8, h / 2); glVertex2i(w / 2 + 8, h / 2);
    glVertex2i(w / 2, h / 2 - 8); glVertex2i(w / 2, h / 2 + 8);
    glEnd();

    glEnable(GL_DEPTH_TEST);
    glPopMatrix();
    glMatrixMode(GL_PROJECTION);
    glPopMatrix();
    glMatrixMode(GL_MODELVIEW);
}

int main(int argc, char **argv) {
    const char *server_ip = (argc >= 2) ? argv[1] : "127.0.0.1";
    int server_port = (argc >= 3) ? atoi(argv[2]) : MC_DEFAULT_TCP_PORT;

    world_generate(&g_world);
    g_py = (float)world_find_spawn_y(&g_world, (int)g_px, (int)g_pz);
    net_connect(server_ip, server_port);

    if (SDL_Init(SDL_INIT_VIDEO) != 0) {
        fprintf(stderr, "SDL_Init failed: %s\n", SDL_GetError());
        return 1;
    }

    int win_w = 1024, win_h = 640;
    SDL_Window *win = SDL_CreateWindow(
        "MiniCraft Cross-Play (PC <-> PS3 <-> Web)",
        SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
        win_w, win_h, SDL_WINDOW_OPENGL | SDL_WINDOW_RESIZABLE
    );
    SDL_GLContext ctx = SDL_GL_CreateContext(win);
    SDL_GL_SetSwapInterval(1);
    SDL_SetRelativeMouseMode(SDL_TRUE);

    glEnable(GL_DEPTH_TEST);

    int running = 1;
    Uint32 last_ticks = SDL_GetTicks();
    float net_timer = 0.0f;

    while (running) {
        Uint32 now = SDL_GetTicks();
        float dt = (float)(now - last_ticks) / 1000.0f;
        if (dt > 0.05f) dt = 0.05f;
        last_ticks = now;

        SDL_Event e;
        while (SDL_PollEvent(&e)) {
            if (e.type == SDL_QUIT) running = 0;
            else if (e.type == SDL_WINDOWEVENT && e.window.event == SDL_WINDOWEVENT_SIZE_CHANGED) {
                win_w = e.window.data1;
                win_h = e.window.data2;
                glViewport(0, 0, win_w, win_h);
            } else if (e.type == SDL_KEYDOWN) {
                if (e.key.keysym.sym == SDLK_ESCAPE) SDL_SetRelativeMouseMode(SDL_FALSE);
                else if (e.key.keysym.sym == SDLK_f) { g_fly = !g_fly; g_vy = 0; }
                else if (e.key.keysym.sym >= SDLK_1 && e.key.keysym.sym <= SDLK_9) {
                    g_selected_block = HOTBAR_BLOCKS[e.key.keysym.sym - SDLK_1];
                }
            } else if (e.type == SDL_MOUSEMOTION && SDL_GetRelativeMouseMode()) {
                g_yaw += (float)e.motion.xrel * 0.003f;
                g_pitch -= (float)e.motion.yrel * 0.003f;
                if (g_pitch > 1.48f) g_pitch = 1.48f;
                if (g_pitch < -1.48f) g_pitch = -1.48f;
            } else if (e.type == SDL_MOUSEBUTTONDOWN) {
                if (!SDL_GetRelativeMouseMode()) {
                    SDL_SetRelativeMouseMode(SDL_TRUE);
                } else {
                    int hx, hy, hz, px, py, pz;
                    if (raycast_block(&hx, &hy, &hz, &px, &py, &pz)) {
                        if (e.button.button == SDL_BUTTON_LEFT) {
                            if (world_get(&g_world, hx, hy, hz) != BLOCK_BEDROCK) {
                                world_set(&g_world, hx, hy, hz, BLOCK_AIR);
                                char msg[64];
                                snprintf(msg, sizeof(msg), "BLOCK %d %d %d 0\n", hx, hy, hz);
                                net_send_line(msg);
                            }
                        } else if (e.button.button == SDL_BUTTON_RIGHT) {
                            world_set(&g_world, px, py, pz, g_selected_block);
                            char msg[64];
                            snprintf(msg, sizeof(msg), "BLOCK %d %d %d %d\n", px, py, pz, (int)g_selected_block);
                            net_send_line(msg);
                        }
                    }
                }
            }
        }

        const Uint8 *keys = SDL_GetKeyboardState(NULL);
        float fwd = (keys[SDL_SCANCODE_W] ? 1.0f : 0.0f) - (keys[SDL_SCANCODE_S] ? 1.0f : 0.0f);
        float str = (keys[SDL_SCANCODE_D] ? 1.0f : 0.0f) - (keys[SDL_SCANCODE_A] ? 1.0f : 0.0f);
        float speed = g_fly ? 10.0f : 5.2f;

        float nx = g_px + (sinf(g_yaw) * fwd + cosf(g_yaw) * str) * speed * dt;
        float nz = g_pz + (-cosf(g_yaw) * fwd + sinf(g_yaw) * str) * speed * dt;

        if (!world_is_solid(world_get(&g_world, (int)floorf(nx), (int)floorf(g_py + 0.1f), (int)floorf(g_pz))) &&
            !world_is_solid(world_get(&g_world, (int)floorf(nx), (int)floorf(g_py + 1.5f), (int)floorf(g_pz)))) {
            g_px = nx;
        }
        if (!world_is_solid(world_get(&g_world, (int)floorf(g_px), (int)floorf(g_py + 0.1f), (int)floorf(nz))) &&
            !world_is_solid(world_get(&g_world, (int)floorf(g_px), (int)floorf(g_py + 1.5f), (int)floorf(nz)))) {
            g_pz = nz;
        }

        if (g_fly) {
            float up = (keys[SDL_SCANCODE_SPACE] ? 1.0f : 0.0f) - (keys[SDL_SCANCODE_LSHIFT] ? 1.0f : 0.0f);
            g_py += up * 7.0f * dt;
        } else {
            if (g_on_ground && keys[SDL_SCANCODE_SPACE]) {
                g_vy = 8.2f;
                g_on_ground = 0;
            }
            g_vy -= 24.0f * dt;
            float ny = g_py + g_vy * dt;
            if (g_vy < 0 && world_is_solid(world_get(&g_world, (int)floorf(g_px), (int)floorf(ny), (int)floorf(g_pz)))) {
                g_py = floorf(ny) + 1.0f;
                g_vy = 0;
                g_on_ground = 1;
            } else {
                g_py = ny;
                g_on_ground = 0;
            }
        }

        net_poll();
        net_timer += dt;
        if (net_timer >= 0.05f) {
            net_timer = 0.0f;
            char msg[128];
            snprintf(msg, sizeof(msg), "MOVE %.2f %.2f %.2f %.3f %.3f\n", g_px, g_py, g_pz, g_yaw, g_pitch);
            net_send_line(msg);
        }

        glClearColor(0.53f, 0.81f, 0.92f, 1.0f);
        glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

        glMatrixMode(GL_PROJECTION);
        set_perspective(70.0f, (float)win_w / (float)(win_h > 0 ? win_h : 1), 0.1f, 160.0f);

        glMatrixMode(GL_MODELVIEW);
        glLoadIdentity();
        glRotatef(-g_pitch * 180.0f / PI_F, 1.0f, 0.0f, 0.0f);
        glRotatef(g_yaw * 180.0f / PI_F, 0.0f, 1.0f, 0.0f);
        glTranslatef(-g_px, -(g_py + 1.6f), -g_pz);

        render_world();
        render_crosshair(win_w, win_h);
        SDL_GL_SwapWindow(win);
    }

    if (g_sock != SOCK_INVALID) close_sock(g_sock);
    SDL_GL_DeleteContext(ctx);
    SDL_DestroyWindow(win);
    SDL_Quit();
    return 0;
}
