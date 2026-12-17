#include "led_matrix.h"

namespace Matrix {

CRGB leds[NUM_LEDS];
CRGB frameBuf[NUM_LEDS];

static uint32_t errorFlashEndMs = 0;

// 3x5 digits (0-9) packed as 5 rows of 3 bits (MSB = left)
static const uint8_t DIGITS_3X5[10][5] = {
  {0b111, 0b101, 0b101, 0b101, 0b111}, // 0
  {0b010, 0b110, 0b010, 0b010, 0b111}, // 1
  {0b111, 0b001, 0b111, 0b100, 0b111}, // 2
  {0b111, 0b001, 0b111, 0b001, 0b111}, // 3
  {0b101, 0b101, 0b111, 0b001, 0b001}, // 4
  {0b111, 0b100, 0b111, 0b001, 0b111}, // 5
  {0b111, 0b100, 0b111, 0b101, 0b111}, // 6
  {0b111, 0b001, 0b001, 0b010, 0b010}, // 7
  {0b111, 0b101, 0b111, 0b101, 0b111}, // 8
  {0b111, 0b101, 0b111, 0b001, 0b111}, // 9
};

// Compact 3x5 uppercase font (A-Z) + punctuation
static const uint8_t ALPHA_3X5[26][5] = {
  {0b010, 0b101, 0b111, 0b101, 0b101}, // A
  {0b110, 0b101, 0b110, 0b101, 0b110}, // B
  {0b011, 0b100, 0b100, 0b100, 0b011}, // C
  {0b110, 0b101, 0b101, 0b101, 0b110}, // D
  {0b111, 0b100, 0b110, 0b100, 0b111}, // E
  {0b111, 0b100, 0b110, 0b100, 0b100}, // F
  {0b011, 0b100, 0b101, 0b101, 0b011}, // G
  {0b101, 0b101, 0b111, 0b101, 0b101}, // H
  {0b111, 0b010, 0b010, 0b010, 0b111}, // I
  {0b001, 0b001, 0b001, 0b101, 0b010}, // J
  {0b101, 0b101, 0b110, 0b101, 0b101}, // K
  {0b100, 0b100, 0b100, 0b100, 0b111}, // L
  {0b101, 0b111, 0b111, 0b101, 0b101}, // M
  {0b101, 0b111, 0b111, 0b111, 0b101}, // N
  {0b010, 0b101, 0b101, 0b101, 0b010}, // O
  {0b110, 0b101, 0b110, 0b100, 0b100}, // P
  {0b010, 0b101, 0b101, 0b111, 0b011}, // Q
  {0b110, 0b101, 0b110, 0b101, 0b101}, // R
  {0b011, 0b100, 0b010, 0b001, 0b110}, // S
  {0b111, 0b010, 0b010, 0b010, 0b010}, // T
  {0b101, 0b101, 0b101, 0b101, 0b111}, // U
  {0b101, 0b101, 0b101, 0b101, 0b010}, // V
  {0b101, 0b101, 0b111, 0b111, 0b101}, // W
  {0b101, 0b101, 0b010, 0b101, 0b101}, // X
  {0b101, 0b101, 0b010, 0b010, 0b010}, // Y
  {0b111, 0b001, 0b010, 0b100, 0b111}, // Z
};

// 4x5 uppercase/digit glyphs for bold 2-character vertical marquee (9px wide = 4 + 1 + 4)
static const uint8_t DIGITS_4X5[10][5] = {
  {0b0110, 0b1001, 0b1001, 0b1001, 0b0110}, // 0
  {0b0010, 0b0110, 0b0010, 0b0010, 0b0111}, // 1
  {0b1110, 0b0001, 0b0110, 0b1000, 0b1111}, // 2
  {0b1110, 0b0001, 0b0110, 0b0001, 0b1110}, // 3
  {0b1001, 0b1001, 0b1111, 0b0001, 0b0001}, // 4
  {0b1111, 0b1000, 0b1110, 0b0001, 0b1110}, // 5
  {0b0111, 0b1000, 0b1110, 0b1001, 0b0110}, // 6
  {0b1111, 0b0001, 0b0010, 0b0100, 0b0100}, // 7
  {0b0110, 0b1001, 0b0110, 0b1001, 0b0110}, // 8
  {0b0110, 0b1001, 0b0111, 0b0001, 0b1110}, // 9
};

static const uint8_t ALPHA_4X5[26][5] = {
  {0b0110, 0b1001, 0b1111, 0b1001, 0b1001}, // A
  {0b1110, 0b1001, 0b1110, 0b1001, 0b1110}, // B
  {0b0111, 0b1000, 0b1000, 0b1000, 0b0111}, // C
  {0b1110, 0b1001, 0b1001, 0b1001, 0b1110}, // D
  {0b1111, 0b1000, 0b1110, 0b1000, 0b1111}, // E
  {0b1111, 0b1000, 0b1110, 0b1000, 0b1000}, // F
  {0b0111, 0b1000, 0b1011, 0b1001, 0b0111}, // G
  {0b1001, 0b1001, 0b1111, 0b1001, 0b1001}, // H
  {0b1110, 0b0100, 0b0100, 0b0100, 0b1110}, // I
  {0b0001, 0b0001, 0b0001, 0b1001, 0b0110}, // J
  {0b1001, 0b1010, 0b1100, 0b1010, 0b1001}, // K
  {0b1000, 0b1000, 0b1000, 0b1000, 0b1111}, // L
  {0b1001, 0b1111, 0b1111, 0b1001, 0b1001}, // M
  {0b1001, 0b1101, 0b1011, 0b1001, 0b1001}, // N
  {0b0110, 0b1001, 0b1001, 0b1001, 0b0110}, // O
  {0b1110, 0b1001, 0b1110, 0b1000, 0b1000}, // P
  {0b0110, 0b1001, 0b1001, 0b1011, 0b0111}, // Q
  {0b1110, 0b1001, 0b1110, 0b1010, 0b1001}, // R
  {0b0111, 0b1000, 0b0110, 0b0001, 0b1110}, // S
  {0b1111, 0b0110, 0b0110, 0b0110, 0b0110}, // T
  {0b1001, 0b1001, 0b1001, 0b1001, 0b0110}, // U
  {0b1001, 0b1001, 0b1001, 0b0110, 0b0110}, // V
  {0b1001, 0b1001, 0b1111, 0b1111, 0b1001}, // W
  {0b1001, 0b0110, 0b0110, 0b0110, 0b1001}, // X
  {0b1001, 0b1001, 0b0110, 0b0010, 0b0010}, // Y
  {0b1111, 0b0010, 0b0100, 0b1000, 0b1111}, // Z
};

// 5x7 bold font for Giant Single Line mode (0-9, A-Z)
static const uint8_t DIGITS_5X7[10][7] = {
  {0b01110,0b10001,0b10011,0b10101,0b11001,0b10001,0b01110}, // 0
  {0b00100,0b01100,0b00100,0b00100,0b00100,0b00100,0b01110}, // 1
  {0b01110,0b10001,0b00001,0b00110,0b01000,0b10000,0b11111}, // 2
  {0b11111,0b00010,0b00100,0b00110,0b00001,0b10001,0b01110}, // 3
  {0b00010,0b00110,0b01010,0b10010,0b11111,0b00010,0b00010}, // 4
  {0b11111,0b10000,0b11110,0b00001,0b00001,0b10001,0b01110}, // 5
  {0b00110,0b01000,0b10000,0b11110,0b10001,0b10001,0b01110}, // 6
  {0b11111,0b00001,0b00010,0b00100,0b01000,0b01000,0b01000}, // 7
  {0b01110,0b10001,0b10001,0b01110,0b10001,0b10001,0b01110}, // 8
  {0b01110,0b10001,0b10001,0b01111,0b00001,0b00010,0b01100}, // 9
};

static const uint8_t ALPHA_5X7[26][7] = {
  {0b01110,0b10001,0b10001,0b11111,0b10001,0b10001,0b10001}, // A
  {0b11110,0b10001,0b10001,0b11110,0b10001,0b10001,0b11110}, // B
  {0b01110,0b10001,0b10000,0b10000,0b10000,0b10001,0b01110}, // C
  {0b11100,0b10010,0b10001,0b10001,0b10001,0b10010,0b11100}, // D
  {0b11111,0b10000,0b10000,0b11110,0b10000,0b10000,0b11111}, // E
  {0b11111,0b10000,0b10000,0b11110,0b10000,0b10000,0b10000}, // F
  {0b01110,0b10001,0b10000,0b10111,0b10001,0b10001,0b01111}, // G
  {0b10001,0b10001,0b10001,0b11111,0b10001,0b10001,0b10001}, // H
  {0b01110,0b00100,0b00100,0b00100,0b00100,0b00100,0b01110}, // I
  {0b00111,0b00010,0b00010,0b00010,0b00010,0b10010,0b01100}, // J
  {0b10001,0b10010,0b10100,0b11000,0b10100,0b10010,0b10001}, // K
  {0b10000,0b10000,0b10000,0b10000,0b10000,0b10000,0b11111}, // L
  {0b10001,0b11011,0b10101,0b10101,0b10001,0b10001,0b10001}, // M
  {0b10001,0b11001,0b10101,0b10011,0b10001,0b10001,0b10001}, // N
  {0b01110,0b10001,0b10001,0b10001,0b10001,0b10001,0b01110}, // O
  {0b11110,0b10001,0b10001,0b11110,0b10000,0b10000,0b10000}, // P
  {0b01110,0b10001,0b10001,0b10001,0b10101,0b10010,0b01101}, // Q
  {0b11110,0b10001,0b10001,0b11110,0b10100,0b10010,0b10001}, // R
  {0b01111,0b10000,0b10000,0b01110,0b00001,0b00001,0b11110}, // S
  {0b11111,0b00100,0b00100,0b00100,0b00100,0b00100,0b00100}, // T
  {0b10001,0b10001,0b10001,0b10001,0b10001,0b10001,0b01110}, // U
  {0b10001,0b10001,0b10001,0b10001,0b10001,0b01010,0b00100}, // V
  {0b10001,0b10001,0b10001,0b10101,0b10101,0b11011,0b10001}, // W
  {0b10001,0b10001,0b01010,0b00100,0b01010,0b10001,0b10001}, // X
  {0b10001,0b10001,0b01010,0b00100,0b00100,0b00100,0b00100}, // Y
  {0b11111,0b00001,0b00010,0b00100,0b01000,0b10000,0b11111}, // Z
};

void init() {
  FastLED.addLeds<WS2812B, LED_PIN, GRB>(leds, NUM_LEDS);
  FastLED.setMaxPowerInVoltsAndMilliamps(5, MAX_MA);
  FastLED.setCorrection(TypicalLEDStrip);
  clear();
  FastLED.clear(true);
}

int getLEDIndex(int top, int left) {
  if (top < 0 || top >= DISPLAY_HEIGHT || left < 0 || left >= DISPLAY_WIDTH) {
    return -1;
  }
  int column = DISPLAY_WIDTH - 1 - left;
  int row = (column % 2 == 0) ? top : (DISPLAY_HEIGHT - 1 - top);
  return column * DISPLAY_HEIGHT + row;
}

void clear() {
  fill_solid(frameBuf, NUM_LEDS, CRGB::Black);
}

void fill(const CRGB& color) {
  fill_solid(frameBuf, NUM_LEDS, color);
}

void fade(uint8_t amount) {
  fadeToBlackBy(frameBuf, NUM_LEDS, amount);
}

void setPixel(int x, int y, const CRGB& color) {
  if (x < 0 || x >= DISPLAY_WIDTH || y < 0 || y >= DISPLAY_HEIGHT) return;
  frameBuf[y * DISPLAY_WIDTH + x] = color;
}

void setPixelF(float x, float y, const CRGB& color) {
  int x0 = floorf(x);
  int y0 = floorf(y);
  float fx = x - x0;
  float fy = y - y0;
  float w[4] = {(1.0f - fx) * (1.0f - fy), fx * (1.0f - fy), (1.0f - fx) * fy, fx * fy};
  int dx[4] = {0, 1, 0, 1};
  int dy[4] = {0, 0, 1, 1};
  for (int i = 0; i < 4; i++) {
    uint8_t scale = (uint8_t)(w[i] * 255.0f);
    if (scale > 4) {
      CRGB c = color;
      c.nscale8_video(scale);
      addPixel(x0 + dx[i], y0 + dy[i], c);
    }
  }
}

void addPixel(int x, int y, const CRGB& color) {
  if (x < 0 || x >= DISPLAY_WIDTH || y < 0 || y >= DISPLAY_HEIGHT) return;
  frameBuf[y * DISPLAY_WIDTH + x] += color;
}

void blendPixel(int x, int y, const CRGB& color, uint8_t amount) {
  if (x < 0 || x >= DISPLAY_WIDTH || y < 0 || y >= DISPLAY_HEIGHT) return;
  nblend(frameBuf[y * DISPLAY_WIDTH + x], color, amount);
}

CRGB getPixel(int x, int y) {
  if (x < 0 || x >= DISPLAY_WIDTH || y < 0 || y >= DISPLAY_HEIGHT) return CRGB::Black;
  return frameBuf[y * DISPLAY_WIDTH + x];
}

void drawLine(int x0, int y0, int x1, int y1, const CRGB& color) {
  int dx = abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  int dy = -abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  int err = dx + dy;
  while (true) {
    setPixel(x0, y0, color);
    if (x0 == x1 && y0 == y1) break;
    int e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

void drawRect(int x, int y, int w, int h, const CRGB& color, bool filled) {
  for (int j = 0; j < h; j++) {
    for (int i = 0; i < w; i++) {
      if (filled || i == 0 || j == 0 || i == w - 1 || j == h - 1) {
        setPixel(x + i, y + j, color);
      }
    }
  }
}

void drawCircle(int cx, int cy, int r, const CRGB& color) {
  int x = r, y = 0, err = 1 - x;
  while (x >= y) {
    setPixel(cx + x, cy + y, color);
    setPixel(cx + y, cy + x, color);
    setPixel(cx - y, cy + x, color);
    setPixel(cx - x, cy + y, color);
    setPixel(cx - x, cy - y, color);
    setPixel(cx - y, cy - x, color);
    setPixel(cx + y, cy - x, color);
    setPixel(cx + x, cy - y, color);
    y++;
    if (err < 0) err += 2 * y + 1;
    else { x--; err += 2 * (y - x + 1); }
  }
}

static bool getGlyphRows3x5(char c, uint8_t rows[5], int& width) {
  width = 3;
  if (c >= '0' && c <= '9') {
    memcpy(rows, DIGITS_3X5[c - '0'], 5);
    return true;
  }
  if (c >= 'a' && c <= 'z') c -= 32;
  if (c >= 'A' && c <= 'Z') {
    memcpy(rows, ALPHA_3X5[c - 'A'], 5);
    return true;
  }
  switch (c) {
    case ' ': memset(rows, 0, 5); width = 2; return true;
    case ':': rows[0]=0; rows[1]=1; rows[2]=0; rows[3]=1; rows[4]=0; width=1; return true;
    case '.': rows[0]=0; rows[1]=0; rows[2]=0; rows[3]=0; rows[4]=1; width=1; return true;
    case ',': rows[0]=0; rows[1]=0; rows[2]=0; rows[3]=1; rows[4]=2; width=2; return true;
    case '!': rows[0]=1; rows[1]=1; rows[2]=1; rows[3]=0; rows[4]=1; width=1; return true;
    case '?': rows[0]=0b111; rows[1]=0b001; rows[2]=0b010; rows[3]=0b000; rows[4]=0b010; return true;
    case '-': rows[0]=0; rows[1]=0; rows[2]=0b111; rows[3]=0; rows[4]=0; return true;
    case '+': rows[0]=0; rows[1]=0b010; rows[2]=0b111; rows[3]=0b010; rows[4]=0; return true;
    case '/': rows[0]=0b001; rows[1]=0b001; rows[2]=0b010; rows[3]=0b100; rows[4]=0b100; return true;
    case '*': rows[0]=0b101; rows[1]=0b010; rows[2]=0b101; rows[3]=0; rows[4]=0; return true;
    case '%': rows[0]=0b101; rows[1]=0b001; rows[2]=0b010; rows[3]=0b100; rows[4]=0b101; return true;
    case '^': rows[0]=0b010; rows[1]=0b101; rows[2]=0; rows[3]=0; rows[4]=0; return true; // degree symbol
    case '@': rows[0]=0b110; rows[1]=0b110; rows[2]=0; rows[3]=0; rows[4]=0; width=2; return true; // compact degree
    case '<': rows[0]=0b001; rows[1]=0b010; rows[2]=0b100; rows[3]=0b010; rows[4]=0b001; return true;
    case '>': rows[0]=0b100; rows[1]=0b010; rows[2]=0b001; rows[3]=0b010; rows[4]=0b100; return true;
    case '=': rows[0]=0; rows[1]=0b111; rows[2]=0; rows[3]=0b111; rows[4]=0; return true;
    case '_': rows[0]=0; rows[1]=0; rows[2]=0; rows[3]=0; rows[4]=0b111; return true;
    case '\'': rows[0]=1; rows[1]=1; rows[2]=0; rows[3]=0; rows[4]=0; width=1; return true;
    default:  rows[0]=0b111; rows[1]=0b101; rows[2]=0b101; rows[3]=0b101; rows[4]=0b111; return true;
  }
}

int getCharWidth3x5(char c) {
  uint8_t rows[5];
  int w = 3;
  getGlyphRows3x5(c, rows, w);
  return w;
}

void drawChar3x5(int x, int y, char c, const CRGB& color) {
  uint8_t rows[5];
  int w = 3;
  getGlyphRows3x5(c, rows, w);
  for (int r = 0; r < 5; r++) {
    for (int col = 0; col < w; col++) {
      if (rows[r] & (1 << (w - 1 - col))) {
        setPixel(x + col, y + r, color);
      }
    }
  }
}

void drawChar4x5(int x, int y, char c, const CRGB& color) {
  uint8_t rows[5] = {0};
  if (c >= '0' && c <= '9') {
    memcpy(rows, DIGITS_4X5[c - '0'], 5);
  } else {
    if (c >= 'a' && c <= 'z') c -= 32;
    if (c >= 'A' && c <= 'Z') {
      memcpy(rows, ALPHA_4X5[c - 'A'], 5);
    } else if (c == ' ') {
      return;
    } else if (c == '!') {
      rows[0]=0b0100; rows[1]=0b0100; rows[2]=0b0100; rows[3]=0; rows[4]=0b0100;
    } else if (c == ':') {
      rows[1]=0b0100; rows[3]=0b0100;
    } else if (c == '-') {
      rows[2]=0b1111;
    } else if (c == '+') {
      rows[1]=0b0100; rows[2]=0b1110; rows[3]=0b0100;
    } else if (c == '*') {
      rows[0]=0b1010; rows[1]=0b0100; rows[2]=0b1010;
    } else if (c == '?') {
      rows[0]=0b1110; rows[1]=0b0010; rows[2]=0b0100; rows[4]=0b0100;
    } else {
      drawChar3x5(x, y, c, color);
      return;
    }
  }
  for (int r = 0; r < 5; r++) {
    for (int col = 0; col < 4; col++) {
      if (rows[r] & (1 << (3 - col))) {
        setPixel(x + col, y + r, color);
      }
    }
  }
}

void drawChar5x7(int x, int y, char c, const CRGB& color) {
  uint8_t rows[7] = {0};
  if (c >= '0' && c <= '9') {
    memcpy(rows, DIGITS_5X7[c - '0'], 7);
  } else {
    if (c >= 'a' && c <= 'z') c -= 32;
    if (c >= 'A' && c <= 'Z') {
      memcpy(rows, ALPHA_5X7[c - 'A'], 7);
    } else if (c == ' ') {
      return;
    } else if (c == '!') {
      rows[0]=0b00100; rows[1]=0b00100; rows[2]=0b00100; rows[3]=0b00100; rows[4]=0b00100; rows[6]=0b00100;
    } else if (c == ':') {
      rows[2]=0b00100; rows[4]=0b00100;
    } else if (c == '-') {
      rows[3]=0b11111;
    } else if (c == '.') {
      rows[6]=0b00100;
    } else {
      drawChar4x5(x, y + 1, c, color);
      return;
    }
  }
  for (int r = 0; r < 7; r++) {
    for (int col = 0; col < 5; col++) {
      if (rows[r] & (1 << (4 - col))) {
        setPixel(x + col, y + r, color);
      }
    }
  }
}

void drawDigit3x5(int x, int y, int digit, const CRGB& color) {
  if (digit < 0 || digit > 9) return;
  drawChar3x5(x, y, '0' + digit, color);
}

int measureText3x5(const char* text) {
  if (!text || !text[0]) return 0;
  int total = 0;
  for (int i = 0; text[i]; i++) {
    total += getCharWidth3x5(text[i]);
    if (text[i + 1]) total += 1;
  }
  return total;
}

void drawText3x5(int x, int y, const char* text, const CRGB& color, bool rainbow, uint8_t hueOffset) {
  if (!text) return;
  int cx = x;
  for (int i = 0; text[i]; i++) {
    int w = getCharWidth3x5(text[i]);
    if (cx + w >= 0 && cx < DISPLAY_WIDTH) {
      CRGB col = rainbow ? CRGB(CHSV(hueOffset + i * 24, 240, 255)) : color;
      drawChar3x5(cx, y, text[i], col);
    }
    cx += w + 1;
  }
}

int measureText5x7(const char* text) {
  if (!text || !text[0]) return 0;
  int total = 0;
  for (int i = 0; text[i]; i++) {
    total += (text[i] == ' ') ? 3 : 5;
    if (text[i + 1]) total += 1;
  }
  return total;
}

void drawText5x7(int x, int y, const char* text, const CRGB& color, bool rainbow, uint8_t hueOffset) {
  if (!text) return;
  int cx = x;
  for (int i = 0; text[i]; i++) {
    int w = (text[i] == ' ') ? 3 : 5;
    if (cx + w >= 0 && cx < DISPLAY_WIDTH) {
      CRGB col = rainbow ? CRGB(CHSV(hueOffset + i * 28, 240, 255)) : color;
      drawChar5x7(cx, y, text[i], col);
    }
    cx += w + 1;
  }
}

void triggerWifiErrorFlash(uint16_t durationMs) {
  errorFlashEndMs = millis() + durationMs;
}

bool isErrorFlashActive() {
  return (int32_t)(errorFlashEndMs - millis()) > 0;
}

void commit(uint8_t brightness) {
  bool err = isErrorFlashActive();
  uint32_t now = millis();
  bool flashOn = err && (((now / 160) % 2) == 0);

  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      int phys = getLEDIndex(y, x);
      if (phys >= 0 && phys < NUM_LEDS) {
        if (err) {
          leds[phys] = flashOn ? CRGB(255, 16, 16) : CRGB(24, 0, 0);
        } else {
          leds[phys] = frameBuf[y * DISPLAY_WIDTH + x];
        }
      }
    }
  }
  FastLED.setBrightness(err ? max<uint8_t>(brightness, 60) : brightness);
  FastLED.show();
}

void setDither(bool enabled) {
  FastLED.setDither(enabled ? BINARY_DITHER : DISABLE_DITHER);
}

} // namespace Matrix
