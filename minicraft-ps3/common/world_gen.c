#include "world_gen.h"
#include <math.h>
#include <string.h>

static uint32_t hash2i(int x, int z) {
    uint32_t h = ((uint32_t)x * 374761393u + (uint32_t)z * 668265263u) ^ 0x5bf03635u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
}

static float hash2f(int x, int z) {
    return (float)(hash2i(x, z) & 0x00ffffffu) / (float)0x01000000u;
}

static float smoothstep(float t) {
    return t * t * (3.0f - 2.0f * t);
}

static float value_noise2d(float x, float z) {
    int ix = (int)floorf(x);
    int iz = (int)floorf(z);
    float fx = smoothstep(x - (float)ix);
    float fz = smoothstep(z - (float)iz);

    float a = hash2f(ix, iz);
    float b = hash2f(ix + 1, iz);
    float c = hash2f(ix, iz + 1);
    float d = hash2f(ix + 1, iz + 1);

    float ab = a + (b - a) * fx;
    float cd = c + (d - c) * fx;
    return ab + (cd - ab) * fz;
}

static float fbm2d(int x, int z) {
    float n1 = value_noise2d((float)x * 0.05f, (float)z * 0.05f) * 0.65f;
    float n2 = value_noise2d((float)x * 0.12f, (float)z * 0.12f) * 0.35f;
    return n1 + n2;
}

static inline int block_idx(int x, int y, int z) {
    return x + z * WORLD_SIZE_X + y * WORLD_SIZE_X * WORLD_SIZE_Z;
}

uint8_t world_get(const VoxelWorld *w, int x, int y, int z) {
    if (x < 0 || x >= WORLD_SIZE_X || y < 0 || y >= WORLD_SIZE_Y || z < 0 || z >= WORLD_SIZE_Z) {
        return BLOCK_AIR;
    }
    return w->blocks[block_idx(x, y, z)];
}

void world_set(VoxelWorld *w, int x, int y, int z, uint8_t id) {
    if (x < 0 || x >= WORLD_SIZE_X || y < 0 || y >= WORLD_SIZE_Y || z < 0 || z >= WORLD_SIZE_Z) {
        return;
    }
    w->blocks[block_idx(x, y, z)] = id;
}

int world_is_solid(uint8_t id) {
    return id != BLOCK_AIR && id != BLOCK_WATER;
}

int world_find_spawn_y(const VoxelWorld *w, int x, int z) {
    for (int y = WORLD_SIZE_Y - 1; y >= 0; y--) {
        if (world_is_solid(world_get(w, x, y, z))) {
            return y + 1;
        }
    }
    return WORLD_SEA_LEVEL + 2;
}

static void place_tree(VoxelWorld *w, int tx, int gy, int tz, int height) {
    for (int i = 1; i <= height; i++) {
        world_set(w, tx, gy + i, tz, BLOCK_WOOD);
    }
    int top = gy + height;
    for (int dy = -1; dy <= 2; dy++) {
        int rad = (dy == 2) ? 1 : 2;
        for (int dx = -rad; dx <= rad; dx++) {
            for (int dz = -rad; dz <= rad; dz++) {
                if (dx == 0 && dz == 0 && dy < 1) continue;
                if ((dx == rad || dx == -rad) && (dz == rad || dz == -rad) && dy >= 1) continue;
                if (world_get(w, tx + dx, top + dy, tz + dz) == BLOCK_AIR) {
                    world_set(w, tx + dx, top + dy, tz + dz, BLOCK_LEAVES);
                }
            }
        }
    }
}

void world_generate(VoxelWorld *w) {
    memset(w->blocks, BLOCK_AIR, sizeof(w->blocks));

    for (int x = 0; x < WORLD_SIZE_X; x++) {
        for (int z = 0; z < WORLD_SIZE_Z; z++) {
            float n = fbm2d(x, z);
            int h = 8 + (int)(n * 12.0f); /* range ~8..20 */
            if (h > WORLD_SIZE_Y - 8) h = WORLD_SIZE_Y - 8;

            for (int y = 0; y < WORLD_SIZE_Y; y++) {
                if (y == 0) {
                    world_set(w, x, y, z, BLOCK_BEDROCK);
                } else if (y > h) {
                    world_set(w, x, y, z, (y <= WORLD_SEA_LEVEL) ? BLOCK_WATER : BLOCK_AIR);
                } else if (y == h) {
                    if (h <= WORLD_SEA_LEVEL + 1) {
                        world_set(w, x, y, z, BLOCK_SAND);
                    } else if (h >= 18) {
                        world_set(w, x, y, z, BLOCK_STONE);
                    } else {
                        world_set(w, x, y, z, BLOCK_GRASS);
                    }
                } else if (y >= h - 2) {
                    world_set(w, x, y, z, (h <= WORLD_SEA_LEVEL + 1) ? BLOCK_SAND : BLOCK_DIRT);
                } else {
                    world_set(w, x, y, z, BLOCK_STONE);
                }
            }
        }
    }

    /* Deterministic trees */
    for (int x = 4; x < WORLD_SIZE_X - 4; x += 5) {
        for (int z = 4; z < WORLD_SIZE_Z - 4; z += 5) {
            float r = hash2f(x * 3, z * 7);
            if (r > 0.72f) {
                int gy = world_find_spawn_y(w, x, z) - 1;
                if (gy > WORLD_SEA_LEVEL + 1 && gy < WORLD_SIZE_Y - 8 && world_get(w, x, gy, z) == BLOCK_GRASS) {
                    int th = 3 + (int)(hash2f(x + 17, z + 31) * 3.0f);
                    place_tree(w, x, gy, z, th);
                }
            }
        }
    }
}

/* face: 0=+Y(top), 1=-Y(bottom), 2=+Z, 3=-Z, 4=+X, 5=-X */
void block_color_rgb(uint8_t id, int face, float *r, float *g, float *b) {
    float br = 1.0f;
    if (face == 1) br = 0.55f;
    else if (face == 2 || face == 3) br = 0.82f;
    else if (face == 4 || face == 5) br = 0.70f;

    float cr = 1.0f, cg = 1.0f, cb = 1.0f;
    switch (id) {
        case BLOCK_GRASS:
            if (face == 0) { cr = 0.34f; cg = 0.72f; cb = 0.27f; }
            else { cr = 0.54f; cg = 0.38f; cb = 0.23f; }
            break;
        case BLOCK_DIRT:    cr = 0.54f; cg = 0.36f; cb = 0.21f; break;
        case BLOCK_STONE:   cr = 0.54f; cg = 0.55f; cb = 0.56f; break;
        case BLOCK_WOOD:    cr = 0.48f; cg = 0.33f; cb = 0.18f; break;
        case BLOCK_LEAVES:  cr = 0.18f; cg = 0.58f; cb = 0.22f; break;
        case BLOCK_SAND:    cr = 0.90f; cg = 0.83f; cb = 0.58f; break;
        case BLOCK_WATER:   cr = 0.18f; cg = 0.52f; cb = 0.90f; break;
        case BLOCK_PLANKS:  cr = 0.80f; cg = 0.63f; cb = 0.39f; break;
        case BLOCK_BRICK:   cr = 0.70f; cg = 0.28f; cb = 0.23f; break;
        case BLOCK_GOLD:    cr = 0.98f; cg = 0.84f; cb = 0.20f; break;
        case BLOCK_BEDROCK: cr = 0.22f; cg = 0.22f; cb = 0.24f; break;
        default: break;
    }
    *r = cr * br;
    *g = cg * br;
    *b = cb * br;
}
