CC ?= clang
CFLAGS = -O2 -Wall -Wextra -std=c99 $(shell sdl2-config --cflags)
LDFLAGS = $(shell sdl2-config --libs) -lm

UNAME_S := $(shell uname -s)
ifeq ($(UNAME_S),Darwin)
    LDFLAGS += -framework OpenGL
else
    LDFLAGS += -lGL
endif

TARGET = minicraft_pc
SRCS = main.c ../common/world_gen.c

all: $(TARGET)

$(TARGET): $(SRCS) ../common/world_gen.h ../common/protocol.h
	$(CC) $(CFLAGS) -o $(TARGET) $(SRCS) $(LDFLAGS)

clean:
	rm -f $(TARGET)

.PHONY: all clean
