#pragma once

#include <Arduino.h>
#include <FastLED.h>
#include "config.h"

namespace Matrix {

extern CRGB leds[NUM_LEDS];
extern CRGB frameBuf[NUM_LEDS];

void init();
int getLEDIndex(int top, int left);

void clear();
void fill(const CRGB& color);
void fade(uint8_t amount);

void setPixel(int x, int y, const CRGB& color);
void setPixelF(float x, float y, const CRGB& color); // soft bilinear splat
void addPixel(int x, int y, const CRGB& color);
void blendPixel(int x, int y, const CRGB& color, uint8_t amount);
CRGB getPixel(int x, int y);

void drawLine(int x0, int y0, int x1, int y1, const CRGB& color);
void drawRect(int x, int y, int w, int h, const CRGB& color, bool filled = false);
void drawCircle(int cx, int cy, int r, const CRGB& color);

// Text & glyph drawing (3x5, 4x5, 5x7)
int getCharWidth3x5(char c);
void drawChar3x5(int x, int y, char c, const CRGB& color);
void drawChar4x5(int x, int y, char c, const CRGB& color);
void drawChar5x7(int x, int y, char c, const CRGB& color);
void drawDigit3x5(int x, int y, int digit, const CRGB& color);
int measureText3x5(const char* text);
void drawText3x5(int x, int y, const char* text, const CRGB& color, bool rainbow = false, uint8_t hueOffset = 0);
int measureText5x7(const char* text);
void drawText5x7(int x, int y, const char* text, const CRGB& color, bool rainbow = false, uint8_t hueOffset = 0);

// Red WiFi error flash overlay (non-blocking)
void triggerWifiErrorFlash(uint16_t durationMs = 2400);
bool isErrorFlashActive();

// Push logical frameBuf -> FastLED physical strip (applying brightness & error flash)
void commit(uint8_t brightness);

// Enable or disable FastLED temporal dithering
void setDither(bool enabled);

} // namespace Matrix
