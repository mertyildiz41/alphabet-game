# PSL1GHT Homebrew Makefile for MiniCraft PS3 Cross-Play
# Build locally with PSL1GHT installed, OR run ./build-ps3.sh (uses Docker).

.SUFFIXES:
ifeq ($(strip $(PSL1GHT)),)
$(error "Please set PSL1GHT in your environment, or run ./build-ps3.sh via Docker.")
endif

include $(PSL1GHT)/ppu_rules

TARGET      := minicraft_ps3
TITLE       := MiniCraft Cross-Play
APPID       := MNCR00001
CONTENTID   := UP0001-$(APPID)_00-0000000000000000

BUILD       := build
SOURCES     := source ../common
INCLUDES    := ../common

CFLAGS      := -O2 -Wall -std=gnu99 $(MACHDEP) -I$(PS3DEV)/ppu/include -I$(PS3DEV)/portlibs/ppu/include -I../common
LDFLAGS     := $(MACHDEP) -L$(PS3DEV)/ppu/lib -L$(PS3DEV)/portlibs/ppu/lib -Wl,-Map,$(notdir $@).map
LIBS        := -ltiny3d -lrsx -lgcm_sys -lnet -lio -lsysutil -lsysmodule -lm

CFILES      := source/main.c ../common/world_gen.c
OFILES      := $(BUILD)/main.o $(BUILD)/world_gen.o

.PHONY: all pkg clean

all: $(TARGET).self

$(BUILD):
	@mkdir -p $(BUILD)

$(BUILD)/main.o: source/main.c | $(BUILD)
	$(CC) $(CFLAGS) -I../common -c $< -o $@

$(BUILD)/world_gen.o: ../common/world_gen.c | $(BUILD)
	$(CC) $(CFLAGS) -I../common -c $< -o $@

$(TARGET).elf: $(OFILES)
	$(CC) $(OFILES) $(LDFLAGS) $(LIBS) -o $@
	$(SPRX) $@

pkg: $(TARGET).pkg

clean:
	rm -rf $(BUILD) pkg $(TARGET).elf $(TARGET).self $(TARGET).pkg
