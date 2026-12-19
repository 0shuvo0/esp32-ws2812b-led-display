#include "art_mode.h"
#include "../led_matrix.h"

namespace ArtMode {

static const char* STYLE_NAMES[ART_STYLE_COUNT] = {
  "Rainbow Plasma",
  "Matrix Rain",
  "Lava Lamp",
  "Synthwave Sunset",
  "Kaleidoscope",
  "Portal Vortex",
  "Cosmic Atom",
  "Zen Ripple",
  "Space Invader",
  "Pixel Heart",
  "Pac-Man",
  "Arcade Ghost",
  "Pixel Rocket",
  "Power-Up Mushroom",
  "Neon Metaballs",
  "Prism Waves",
  "Supernova",
  "Cyber Grid",
  "Pixel Emojis"
};

// State buffers reused safely across animations
static float dropY[DISPLAY_WIDTH];
static float dropSpeed[DISPLAY_WIDTH];
static uint8_t lastStyle = 255;

const char* getStyleName(uint8_t style) {
  if (style >= ART_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

void reset() {
  for (int x = 0; x < DISPLAY_WIDTH; x++) {
    dropY[x] = -(float)(random8(12));
    dropSpeed[x] = 0.14f + (random8(20) / 100.0f);
  }
}

static float speedScale(uint8_t speed) {
  return 0.35f + (speed / 100.0f) * 1.45f;
}

// 0. Rainbow Plasma
static void animPlasma(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float v = sinf(x * 0.55f + t * 1.6f)
              + sinf(y * 0.45f - t * 1.2f)
              + sinf((x + y) * 0.42f + t * 0.9f)
              + sinf(sqrtf((x - 4.0f) * (x - 4.0f) + (y - 5.0f) * (y - 5.0f)) * 0.85f - t * 2.0f);
      uint8_t hue = (uint8_t)((v + 4.0f) * 32.0f + t * 24.0f);
      uint8_t val = (uint8_t)(175 + 80 * sinf(v * 0.8f));
      Matrix::setPixel(x, y, CHSV(hue, 235, val));
    }
  }
}

// 1. Matrix Digital Rain
static void animMatrixRain(float dt) {
  Matrix::fade(52);
  for (int x = 0; x < DISPLAY_WIDTH; x++) {
    dropY[x] += dropSpeed[x] * dt * 26.0f;
    int hy = (int)dropY[x];
    if (hy >= 0 && hy < DISPLAY_HEIGHT) {
      Matrix::setPixel(x, hy, CRGB(175, 255, 195));
      if (hy - 1 >= 0) Matrix::setPixel(x, hy - 1, CRGB(0, 235, 65));
      if (hy - 2 >= 0) Matrix::setPixel(x, hy - 2, CRGB(0, 150, 35));
    }
    if (dropY[x] > DISPLAY_HEIGHT + 5) {
      dropY[x] = -(float)random8(2, 8);
      dropSpeed[x] = 0.14f + (random8(22) / 100.0f);
    }
  }
}

// 3. Lava Lamp
static void animLavaLamp(float t) {
  float bx[4] = {
    4.0f + 2.7f * sinf(t * 0.7f),
    4.0f + 2.9f * cosf(t * 0.55f + 1.4f),
    4.0f + 2.4f * sinf(t * 0.9f + 2.8f),
    4.0f + 2.2f * cosf(t * 0.65f + 4.1f)
  };
  float by[4] = {
    5.0f + 4.2f * cosf(t * 0.45f),
    5.0f + 4.0f * sinf(t * 0.62f + 1.0f),
    5.0f + 3.8f * cosf(t * 0.75f + 2.2f),
    5.0f + 4.3f * sinf(t * 0.38f + 3.7f)
  };
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float field = 0.0f;
      for (int i = 0; i < 4; i++) {
        float dx = x - bx[i];
        float dy = y - by[i];
        field += 2.2f / (dx * dx + dy * dy + 0.65f);
      }
      uint8_t bri = (uint8_t)constrain((int)((field - 0.55f) * 210.0f), 12, 255);
      uint8_t hue = (uint8_t)(215 + (int)(field * 26.0f) + (int)(t * 10.0f)); // magenta -> orange -> gold
      Matrix::setPixel(x, y, CHSV(hue, 235, bri));
    }
  }
}

// 4. Synthwave Sunset
static void animSynthwave(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      if (y <= 6) {
        // Sky gradient + striped neon sun
        float dx = x - 4.0f;
        float dy = y - 4.2f;
        float d = sqrtf(dx * dx + dy * dy);
        if (d < 3.1f) {
          // Horizontal scanline cutouts near bottom of sun
          bool stripe = (y >= 4 && ((y + (int)(t * 2)) % 2 == 0) && y == 6);
          if (stripe) {
            Matrix::setPixel(x, y, CRGB(40, 0, 75));
          } else {
            uint8_t sunHue = (uint8_t)constrain(38 - y * 6, 0, 42); // yellow -> orange -> hot pink
            Matrix::setPixel(x, y, CHSV(sunHue, 240, 255));
          }
        } else {
          // Deep twilight sky
          Matrix::setPixel(x, y, CHSV(195 + y * 5, 220, 45 + y * 10));
        }
      } else {
        // Neon cyan/magenta ocean & perspective grid shimmer
        float wave = sinf(x * 0.9f + t * 2.5f + y * 0.7f);
        uint8_t hue = (wave > 0.2f) ? 132 : 212;
        uint8_t val = (uint8_t)(95 + 115 * (0.5f + 0.5f * wave));
        Matrix::setPixel(x, y, CHSV(hue, 235, val));
      }
    }
  }
}

// 4. Hypnotic Kaleidoscope
static void animKaleidoscope(float t) {
  for (int y = 0; y < 6; y++) {
    for (int x = 0; x < 5; x++) {
      float dx = 4.0f - x;
      float dy = 5.0f - y;
      float r = sqrtf(dx * dx + dy * dy);
      float ang = atan2f(dy, dx);
      float pat = sinf(r * 1.4f - t * 2.6f) + cosf(ang * 4.0f + t * 1.7f);
      uint8_t hue = (uint8_t)(pat * 42.0f + r * 26.0f + t * 30.0f);
      uint8_t val = (uint8_t)constrain((int)(160 + 95 * sinf(pat * 1.5f)), 40, 255);
      CRGB c = CHSV(hue, 240, val);
      Matrix::setPixel(x, y, c);
      Matrix::setPixel(DISPLAY_WIDTH - 1 - x, y, c);
      Matrix::setPixel(x, DISPLAY_HEIGHT - 1 - y, c);
      Matrix::setPixel(DISPLAY_WIDTH - 1 - x, DISPLAY_HEIGHT - 1 - y, c);
    }
  }
}

// 5. Portal Vortex
static void animVortex(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = x - 4.0f;
      float dy = y - 5.0f;
      float r = sqrtf(dx * dx + dy * dy);
      float ang = atan2f(dy, dx);
      float spiral = sinf(ang * 3.0f + r * 1.35f - t * 4.2f);
      uint8_t hue = (uint8_t)(135 + r * 18.0f + spiral * 35.0f - t * 35.0f);
      uint8_t val = (uint8_t)constrain((int)(145 + 110 * spiral), 20, 255);
      if (r < 0.8f) {
        Matrix::setPixel(x, y, CRGB(210, 245, 255));
      } else {
        Matrix::setPixel(x, y, CHSV(hue, 240, val));
      }
    }
  }
}

// 12. Cosmic Atom Orbit
static void animAtom(float t) {
  Matrix::fade(62);
  // Glowing nucleus
  uint8_t corePulse = (uint8_t)(190 + 60 * sinf(t * 4.0f));
  Matrix::setPixel(4, 5, CHSV(25, 180, corePulse));

  // 3 tilted orbital electrons
  const float tilts[3] = {0.0f, 1.047f, 2.094f};
  const uint8_t hues[3] = {135, 215, 85};
  for (int i = 0; i < 3; i++) {
    float a = t * (2.6f + i * 0.45f) + i * 2.1f;
    float ex = 3.6f * cosf(a);
    float ey = 1.45f * sinf(a);
    float ct = cosf(tilts[i]);
    float st = sinf(tilts[i]);
    float px = 4.0f + ex * ct - ey * st;
    float py = 5.0f + (ex * st + ey * ct) * 1.2f;
    Matrix::setPixelF(px, py, CHSV(hues[i], 235, 255));
  }
}

// 13. Zen Breathing Ripple (Subtle ambient style)
static void animZenRipple(float t) {
  float breath = 0.5f + 0.5f * sinf(t * 0.85f);
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = x - 4.0f;
      float dy = y - 5.0f;
      float r = sqrtf(dx * dx + dy * dy);
      float w = 0.5f + 0.5f * sinf(r * 1.1f - t * 1.35f);
      uint8_t hue = (uint8_t)(22 + 120 * breath); // Warm amber <-> soft seafoam
      uint8_t val = (uint8_t)(30 + 135 * w * (0.45f + 0.55f * breath));
      Matrix::setPixel(x, y, CHSV(hue, 185, val));
    }
  }
}

// 8. Space Invader
static void animSpaceInvader(float t) {
  Matrix::clear();
  bool frame2 = ((int)(t * 3.5f) % 2) == 1;
  static const uint8_t INV[2][6] = {
    {0b00100100, 0b00011000, 0b01111110, 0b11011011, 0b11111111, 0b01000010},
    {0b00100100, 0b10011001, 0b11111111, 0b11011011, 0b01111110, 0b10000001}
  };
  const uint8_t* sp = INV[frame2 ? 1 : 0];
  int oy = 2 + (int)roundf(sinf(t * 2.2f));
  for (int r = 0; r < 6; r++) {
    for (int c = 0; c < 8; c++) {
      if (sp[r] & (1 << (7 - c))) {
        Matrix::setPixel(c, oy + r, CHSV(100 + (uint8_t)(t * 25), 235, 255));
      }
    }
  }
}

// 9. Pulsing Pixel Heart
static void animPixelHeart(float t) {
  Matrix::clear();
  static const uint8_t HEART[6] = {
    0b0110110, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000
  };
  uint8_t v = (uint8_t)(160 + 95 * fabsf(sinf(t * 3.2f)));
  for (int r = 0; r < 6; r++) {
    for (int c = 0; c < 7; c++) {
      if (HEART[r] & (1 << (6 - c))) {
        Matrix::setPixel(1 + c, 2 + r, CHSV(245, 240, v));
      }
    }
  }
}

// 10. Pac-Man
static void animPacMan(float t) {
  Matrix::clear();
  bool frame2 = ((int)(t * 3.5f) % 2) == 1;
  int px = ((int)(t * 4.5f)) % 12 - 2;
  for (int dotX = 1; dotX <= 7; dotX += 2) {
    if (dotX > px + 1) Matrix::setPixel(dotX, 5, CRGB(255, 210, 140));
  }
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= 5) {
        if (frame2 && dx > 0 && abs(dy) <= dx) continue; // mouth open
        Matrix::setPixel(px + dx, 5 + dy, CRGB(255, 220, 0));
      }
    }
  }
}

// 11. Arcade Ghost
static void animArcadeGhost(float t) {
  Matrix::clear();
  bool frame2 = ((int)(t * 3.5f) % 2) == 1;
  static const uint8_t GHOST[2][7] = {
    {0b0111110, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b1010101},
    {0b0111110, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b0101010}
  };
  static const uint8_t GHOST_HUES[4] = {0, 218, 132, 24}; // Red, Pink, Cyan, Orange
  uint8_t hue = GHOST_HUES[((int)(t * 1.1f)) % 4];
  const uint8_t* sp = GHOST[frame2 ? 1 : 0];
  int oy = 2 + (frame2 ? 0 : 1);
  for (int r = 0; r < 7; r++) {
    for (int c = 0; c < 7; c++) {
      if (sp[r] & (1 << (6 - c))) {
        Matrix::setPixel(1 + c, oy + r, CHSV(hue, 235, 255));
      }
    }
  }
  int eyeOff = frame2 ? 1 : 0;
  Matrix::setPixel(2, oy + 2, CRGB::White); Matrix::setPixel(3, oy + 2, CRGB::White);
  Matrix::setPixel(5, oy + 2, CRGB::White); Matrix::setPixel(6, oy + 2, CRGB::White);
  Matrix::setPixel(2 + eyeOff, oy + 2, CRGB(30, 80, 255));
  Matrix::setPixel(5 + eyeOff, oy + 2, CRGB(30, 80, 255));
}

// 12. Pixel Rocket
static void animPixelRocket(float t) {
  Matrix::clear();
  bool frame2 = ((int)(t * 3.5f) % 2) == 1;
  int oy = (int)roundf(sinf(t * 4.5f));
  Matrix::setPixel(4, 1 + oy, CRGB(255, 60, 60));
  Matrix::drawRect(3, 2 + oy, 3, 5, CRGB(235, 240, 255), true);
  Matrix::setPixel(4, 3 + oy, CRGB(0, 215, 255));
  Matrix::setPixel(4, 4 + oy, CRGB(0, 215, 255));
  Matrix::setPixel(2, 5 + oy, CRGB(255, 50, 70));
  Matrix::setPixel(2, 6 + oy, CRGB(255, 50, 70));
  Matrix::setPixel(6, 5 + oy, CRGB(255, 50, 70));
  Matrix::setPixel(6, 6 + oy, CRGB(255, 50, 70));
  Matrix::setPixel(4, 7 + oy, CRGB(255, 220, 40));
  Matrix::setPixel(3, 8 + oy, frame2 ? CRGB(255, 110, 0) : CRGB(255, 60, 0));
  Matrix::setPixel(5, 8 + oy, frame2 ? CRGB(255, 110, 0) : CRGB(255, 60, 0));
  Matrix::setPixel(4, 8 + oy, CRGB(255, 255, 180));
  if (frame2) Matrix::setPixel(4, 9 + oy, CRGB(255, 90, 0));
}

// 13. Power-Up Mushroom
static void animMushroom(float t) {
  Matrix::clear();
  bool frame2 = ((int)(t * 3.5f) % 2) == 1;
  int oy = 2 + (frame2 ? 0 : 1);
  static const uint8_t CAP[4] = {0b0111110, 0b1111111, 0b1111111, 0b1111111};
  for (int r = 0; r < 4; r++) {
    for (int c = 0; c < 7; c++) {
      if (CAP[r] & (1 << (6 - c))) {
        Matrix::setPixel(1 + c, oy + r, CRGB(255, 35, 65));
      }
    }
  }
  Matrix::setPixel(2, oy + 1, CRGB::White); Matrix::setPixel(3, oy + 1, CRGB::White);
  Matrix::setPixel(6, oy + 1, CRGB::White);
  Matrix::setPixel(4, oy + 2, CRGB::White); Matrix::setPixel(5, oy + 2, CRGB::White);
  Matrix::drawRect(2, oy + 4, 5, 3, CRGB(255, 225, 175), true);
  Matrix::setPixel(3, oy + 4, CRGB(40, 30, 30));
  Matrix::setPixel(5, oy + 4, CRGB(40, 30, 30));
}

// 15. Neon Metaballs (Additive R/G/B collision)
static void animNeonMetaballs(float t) {
  float cx[3] = {4.0f + 3.0f * sinf(t * 1.1f), 4.0f + 3.2f * cosf(t * 0.85f + 2.0f), 4.0f + 2.8f * sinf(t * 1.4f + 4.0f)};
  float cy[3] = {5.0f + 4.0f * cosf(t * 0.9f), 5.0f + 4.2f * sinf(t * 1.2f + 1.0f), 5.0f + 3.8f * cosf(t * 0.7f + 3.0f)};
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float ch[3] = {0, 0, 0};
      for (int i = 0; i < 3; i++) {
        float dx = x - cx[i];
        float dy = y - cy[i];
        ch[i] = 255.0f * expf(-(dx * dx + dy * dy) * 0.28f);
      }
      Matrix::setPixel(x, y, CRGB(
        (uint8_t)constrain((int)ch[0], 0, 255),
        (uint8_t)constrain((int)ch[1], 0, 255),
        (uint8_t)constrain((int)ch[2], 0, 255)
      ));
    }
  }
}

// 10. Prism Waves (Full-matrix vibrant diagonal interference)
static void animPrismWaves(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float w1 = sinf(x * 0.65f + y * 0.48f - t * 3.1f);
      float w2 = cosf(x * 0.45f - y * 0.62f + t * 2.3f);
      float comb = (w1 + w2) * 0.5f;
      uint8_t hue = (uint8_t)(x * 16 + y * 14 + t * 55 + comb * 42);
      uint8_t val = (uint8_t)constrain((int)(185 + 70 * comb), 115, 255);
      Matrix::setPixel(x, y, CHSV(hue, 240, val));
    }
  }
}

// 11. Supernova (Full-matrix radial shockwaves & starburst)
static void animSupernova(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = x - 4.0f;
      float dy = y - 5.0f;
      float r = sqrtf(dx * dx + dy * dy);
      float ang = atan2f(dy, dx);
      float ring = 0.5f + 0.5f * sinf(r * 1.55f - t * 4.2f);
      float rays = 0.5f + 0.5f * cosf(ang * 5.0f + t * 2.1f);
      float energy = ring * 0.65f + rays * 0.35f;
      uint8_t hue = (uint8_t)(r * 28 - t * 45 + rays * 40);
      uint8_t val = (uint8_t)constrain((int)(110 + energy * 145), 95, 255);
      Matrix::setPixel(x, y, CHSV(hue, 235, val));
    }
  }
}

// 12. Cyber Grid (Full-matrix neon grid with traveling energy waves)
static void animCyberGrid(float t) {
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      bool onX = (x % 3) == 0;
      bool onY = (y % 3) == 0;
      float pulse = 0.5f + 0.5f * sinf(x * 0.7f + y * 0.7f - t * 4.0f);
      uint8_t bgHue = (uint8_t)(150 + 45 * sinf(t * 0.8f + x * 0.25f));
      if (onX && onY) {
        Matrix::setPixel(x, y, CHSV((uint8_t)(t * 45 + x * 18 + y * 14), 220, (uint8_t)(180 + 75 * pulse)));
      } else if (onX || onY) {
        Matrix::setPixel(x, y, CHSV(132 + (uint8_t)(pulse * 85), 240, (uint8_t)(125 + 125 * pulse)));
      } else {
        Matrix::setPixel(x, y, CHSV(bgHue, 220, (uint8_t)(55 + 55 * pulse)));
      }
    }
  }
}

// 13. Pixel Emojis (Animated emoji characters on vibrant full-LED backdrop)
static void animPixelEmojis(float t) {
  // Vibrant shifting full-matrix backdrop
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      uint8_t h = (uint8_t)(165 + x * 10 + y * 8 + t * 28);
      Matrix::setPixel(x, y, CHSV(h, 215, 72));
    }
  }

  int scene = ((int)(t * 0.35f)) % 5;
  bool frame2 = ((int)(t * 3.0f) % 2) == 1;

  // Helper 7x7 round emoji face mask
  static const uint8_t FACE[7] = {
    0b0111110, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b1111111, 0b0111110
  };

  if (scene == 0) {
    // Cool Shades Emoji
    for (int r = 0; r < 7; r++)
      for (int c = 0; c < 7; c++)
        if (FACE[r] & (1 << (6 - c))) Matrix::setPixel(1 + c, 2 + r, CRGB(255, 200, 15));
    // Sunglasses
    for (int c = 1; c <= 7; c++) Matrix::setPixel(c, 4, CRGB(20, 20, 35));
    Matrix::setPixel(2, 5, CRGB(20, 20, 35)); Matrix::setPixel(3, 5, CRGB(20, 20, 35));
    Matrix::setPixel(5, 5, CRGB(20, 20, 35)); Matrix::setPixel(6, 5, CRGB(20, 20, 35));
    // Glint
    Matrix::setPixel(frame2 ? 3 : 2, 4, CRGB(120, 235, 255));
    Matrix::setPixel(frame2 ? 6 : 5, 4, CRGB(120, 235, 255));
    // Smile
    Matrix::setPixel(3, 7, CRGB(160, 60, 0)); Matrix::setPixel(4, 7, CRGB(160, 60, 0)); Matrix::setPixel(5, 7, CRGB(160, 60, 0));
  } else if (scene == 1) {
    // Heart-Eyes Emoji
    for (int r = 0; r < 7; r++)
      for (int c = 0; c < 7; c++)
        if (FACE[r] & (1 << (6 - c))) Matrix::setPixel(1 + c, 2 + r, CRGB(255, 205, 20));
    CRGB eyeCol = frame2 ? CRGB(255, 30, 80) : CRGB(255, 70, 120);
    Matrix::setPixel(2, 4, eyeCol); Matrix::setPixel(3, 4, eyeCol); Matrix::setPixel(2, 5, eyeCol);
    Matrix::setPixel(5, 4, eyeCol); Matrix::setPixel(6, 4, eyeCol); Matrix::setPixel(5, 5, eyeCol);
    Matrix::setPixel(2, 6, CRGB(150, 50, 0)); Matrix::setPixel(6, 6, CRGB(150, 50, 0));
    Matrix::setPixel(3, 7, CRGB(150, 50, 0)); Matrix::setPixel(4, 7, CRGB(150, 50, 0)); Matrix::setPixel(5, 7, CRGB(150, 50, 0));
  } else if (scene == 2) {
    // Neon Cyber Alien
    static const uint8_t ALIEN[7] = {
      0b0100010, 0b0011100, 0b0111110, 0b1111111, 0b1111111, 0b0111110, 0b0010100
    };
    CRGB body = CHSV(105 + (uint8_t)(t * 30), 230, 255);
    for (int r = 0; r < 7; r++)
      for (int c = 0; c < 7; c++)
        if (ALIEN[r] & (1 << (6 - c))) Matrix::setPixel(1 + c, 2 + r, body);
    Matrix::setPixel(2, 5, CRGB(255, 40, 200));
    Matrix::setPixel(6, 5, frame2 ? CRGB(255, 40, 200) : CRGB(255, 220, 60));
    Matrix::setPixel(4, 6, CRGB(20, 30, 40));
  } else if (scene == 3) {
    // Starry Wink Emoji
    for (int r = 0; r < 7; r++)
      for (int c = 0; c < 7; c++)
        if (FACE[r] & (1 << (6 - c))) Matrix::setPixel(1 + c, 2 + r, CRGB(255, 205, 15));
    Matrix::setPixel(3, 4, CRGB(40, 25, 15));
    if (frame2) { Matrix::setPixel(5, 4, CRGB(40, 25, 15)); }
    else { Matrix::setPixel(5, 4, CRGB(180, 90, 0)); Matrix::setPixel(6, 4, CRGB(180, 90, 0)); }
    Matrix::setPixel(2, 6, CRGB(255, 90, 120)); Matrix::setPixel(6, 6, CRGB(255, 90, 120));
    Matrix::setPixel(3, 7, CRGB(150, 50, 0)); Matrix::setPixel(4, 7, CRGB(150, 50, 0)); Matrix::setPixel(5, 7, CRGB(150, 50, 0));
    // Corner sparkles
    if (frame2) { Matrix::setPixel(0, 1, CRGB(255, 255, 120)); Matrix::setPixel(8, 9, CRGB(255, 255, 120)); }
    else { Matrix::setPixel(8, 1, CRGB(120, 255, 255)); Matrix::setPixel(0, 9, CRGB(120, 255, 255)); }
  } else {
    // Blazing Pixel Flame Spirit
    for (int y = 2; y <= 9; y++) {
      for (int x = 1; x <= 7; x++) {
        float dx = (x - 4.0f) / (1.2f + (y - 2) * 0.25f);
        float sway = sinf(t * 7.0f + y * 0.8f) * 0.35f;
        float d = fabsf(dx + sway);
        if (d < 1.0f && (y > 3 || d < 0.55f)) {
          if (d < 0.45f && y >= 5 && y <= 8) Matrix::setPixel(x, y, CRGB(255, 245, 130));
          else if (d < 0.75f && y >= 4) Matrix::setPixel(x, y, CRGB(255, 130, 15));
          else Matrix::setPixel(x, y, CRGB(255, 40, 20));
        }
      }
    }
    Matrix::setPixel(4, frame2 ? 1 : 2, CRGB(255, 200, 50));
  }
}

void render(uint8_t style, uint8_t speed) {
  if (style >= ART_STYLE_COUNT) style = 0;
  if (style != lastStyle) {
    lastStyle = style;
    reset();
  }

  static uint32_t lastMs = 0;
  uint32_t now = millis();
  float dt = (lastMs == 0) ? 0.02f : min(0.08f, (now - lastMs) / 1000.0f);
  lastMs = now;

  float sp = speedScale(speed);
  float t = (now / 1000.0f) * sp;

  switch (style) {
    case 0:  animPlasma(t); break;
    case 1:  animMatrixRain(dt * sp); break;
    case 2:  animLavaLamp(t); break;
    case 3:  animSynthwave(t); break;
    case 4:  animKaleidoscope(t); break;
    case 5:  animVortex(t); break;
    case 6:  animAtom(t); break;
    case 7:  animZenRipple(t); break;
    case 8:  animSpaceInvader(t); break;
    case 9:  animPixelHeart(t); break;
    case 10: animPacMan(t); break;
    case 11: animArcadeGhost(t); break;
    case 12: animPixelRocket(t); break;
    case 13: animMushroom(t); break;
    case 14: animNeonMetaballs(t); break;
    case 15: animPrismWaves(t); break;
    case 16: animSupernova(t); break;
    case 17: animCyberGrid(t); break;
    case 18: animPixelEmojis(t); break;
    default: animPlasma(t); break;
  }
}

} // namespace ArtMode
