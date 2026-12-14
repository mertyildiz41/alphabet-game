#ifndef MINICRAFT_PROTOCOL_H
#define MINICRAFT_PROTOCOL_H

#include <stdint.h>

/*
 * Cross-play LAN protocol shared by:
 *   - PS3 Native Client  (TCP :7777 via PSL1GHT net)
 *   - PC Native Client   (TCP :7777 via BSD/Winsock sockets)
 *   - Node.js Bridge     (TCP :7777 <-> WebSocket :8080 for GitHub Pages Web)
 *
 * Newline-delimited ASCII messages avoid all big-endian (Cell PPU) vs
 * little-endian (x86/ARM) struct-packing bugs:
 *
 *   Client -> Server:
 *     JOIN <platform> <name>\n             (platform: PS3 | PC | WEB)
 *     MOVE <x> <y> <z> <yaw> <pitch> [walk swing held flags]\n
 *     BLOCK <x> <y> <z> <blockId>\n
 *     CHAT <message>\n
 *
 *   Server -> Client:
 *     WELCOME <id> <spawnX> <spawnY> <spawnZ>\n
 *     PLAYER <id> <platform> <x> <y> <z> <yaw> <pitch> <walk> <swing> <held> <flags>\n
 *     LEAVE <id>\n
 *     BLOCK <x> <y> <z> <blockId>\n
 *     CHAT <platform> <name> <message>\n
 */

#define MC_DEFAULT_TCP_PORT 7777
#define MC_DEFAULT_WS_PORT  8080
#define MC_MAX_PLAYERS      16
#define MC_MAX_LINE         256

#define MC_ANIM_MOVING   1
#define MC_ANIM_AIRBORNE 2
#define MC_ANIM_FLYING   4

typedef struct {
    int active;
    int id;
    char platform[8];
    float x, y, z;
    float yaw, pitch;
    float walk_phase;
    float swing;
    int held_item;
    int flags;
} RemotePlayer;

#endif /* MINICRAFT_PROTOCOL_H */
