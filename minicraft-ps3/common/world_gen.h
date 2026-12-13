#ifndef MINICRAFT_WORLD_GEN_H
#define MINICRAFT_WORLD_GEN_H

#include <stdint.h>

/* Expanded 256x256x32 world (16x larger area, 2.0 MB RAM — safe for PS3 256MB) */
#define WORLD_SIZE_X 256
#define WORLD_SIZE_Y 32
#define WORLD_SIZE_Z 256
#define WORLD_SEA_LEVEL 11

typedef enum {
    BLOCK_AIR = 0,
    BLOCK_GRASS = 1,
    BLOCK_DIRT = 2,
    BLOCK_STONE = 3,
    BLOCK_WOOD = 4,
    BLOCK_LEAVES = 5,
    BLOCK_SAND = 6,
    BLOCK_WATER = 7,
    BLOCK_PLANKS = 8,
    BLOCK_BRICK = 9,
    BLOCK_GOLD = 10,
    BLOCK_BEDROCK = 11
} BlockId;

typedef struct {
    uint8_t blocks[WORLD_SIZE_X * WORLD_SIZE_Y * WORLD_SIZE_Z];
} VoxelWorld;

void world_generate(VoxelWorld *w);
uint8_t world_get(const VoxelWorld *w, int x, int y, int z);
void world_set(VoxelWorld *w, int x, int y, int z, uint8_t id);
int world_is_solid(uint8_t id);
int world_find_spawn_y(const VoxelWorld *w, int x, int z);
void block_color_rgb(uint8_t id, int face, float *r, float *g, float *b);

#endif /* MINICRAFT_WORLD_GEN_H */
