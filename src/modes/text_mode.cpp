#include "text_mode.h"
#include "../led_matrix.h"

namespace TextMode {

static const char* STYLE_NAMES[TEXT_STYLE_COUNT] = {
  "2-Line Rainbow",
  "2-Line Dual Tone",
  "2-Char Vertical",
  "2-Char Plasma",
  "Giant 5x7 Banner",
  "Subtle Warm Ticker"
};

const char* getStyleName(uint8_t style) {
  if (style >= TEXT_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

static CRGB rgbFromHex(uint32_t hex) {
  return CRGB((hex >> 16) & 0xFF, (hex >> 8) & 0xFF, hex & 0xFF);
}

static void renderTwoLineHorizontal(const char* l1, const char* l2, uint8_t speed,
                                    const CRGB& c1, const CRGB& c2, bool rainbow) {
  int w1 = Matrix::measureText3x5(l1);
  int w2 = Matrix::measureText3x5(l2);
  int maxW = max(w1, w2);
  int span = max(DISPLAY_WIDTH + 4, maxW + DISPLAY_WIDTH + 6);
  uint32_t stepMs = map(constrain((int)speed, 10, 100), 10, 100, 150, 35);
  int offset = (millis() / stepMs) % span;
  int x1 = (w1 <= DISPLAY_WIDTH) ? ((DISPLAY_WIDTH - w1) / 2) : (DISPLAY_WIDTH - offset);
  int x2 = (w2 <= DISPLAY_WIDTH) ? ((DISPLAY_WIDTH - w2) / 2) : (DISPLAY_WIDTH - offset);
  // If either line is longer than 9px, scroll both together smoothly
  if (maxW > DISPLAY_WIDTH) {
    x1 = DISPLAY_WIDTH - offset;
    x2 = DISPLAY_WIDTH - offset;
  }
  uint8_t hue = (uint8_t)(millis() / 35);
  Matrix::drawText3x5(x1, 0, l1, c1, rainbow, hue);
  // Row 5 intentionally left blank as 1-row gap!
  Matrix::drawText3x5(x2, 6, l2, c2, rainbow, hue + 90);
}

static void renderTwoCharVertical(const char* l1, const char* l2, uint8_t speed,
                                  const CRGB& c1, const CRGB& c2, bool plasmaBg) {
  char combined[MAX_TEXT_LEN * 2 + 4];
  if (l2[0]) snprintf(combined, sizeof(combined), "%s %s ", l1, l2);
  else snprintf(combined, sizeof(combined), "%s ", l1);

  int len = strlen(combined);
  if (len == 0) return;
  if (len % 2 != 0 && len + 1 < (int)sizeof(combined)) {
    combined[len++] = ' ';
    combined[len] = '\0';
  }
  int numPairs = max(1, len / 2);

  if (plasmaBg) {
    float t = millis() / 900.0f;
    for (int y = 0; y < DISPLAY_HEIGHT; y++) {
      for (int x = 0; x < DISPLAY_WIDTH; x++) {
        uint8_t h = (uint8_t)(sinf(x * 0.6f + t) * 45 + cosf(y * 0.5f - t) * 45 + t * 30);
        Matrix::setPixel(x, y, CHSV(h, 220, 48));
      }
    }
  }

  // Each pair is 6px tall (5px glyph + 1px vertical gap)
  int totalH = numPairs * 6;
  uint32_t stepMs = map(constrain((int)speed, 10, 100), 10, 100, 170, 42);
  int scrollY = (millis() / stepMs) % totalH;
  uint8_t hue = (uint8_t)(millis() / 30);

  for (int p = 0; p < numPairs + 2; p++) {
    int pairIdx = p % numPairs;
    int y = p * 6 - scrollY;
    if (y > DISPLAY_HEIGHT || y + 5 < 0) continue;
    char chA = combined[pairIdx * 2];
    char chB = combined[pairIdx * 2 + 1];
    CRGB colA = plasmaBg ? CRGB(255, 255, 255) : CHSV(hue + pairIdx * 36, 235, 255);
    CRGB colB = plasmaBg ? CHSV(hue + 120, 220, 255) : CHSV(hue + pairIdx * 36 + 48, 235, 255);
    if (!plasmaBg && c1 != CRGB::Black && c2 != CRGB::Black && (c1 != c2)) {
      // Blend slightly with rainbow for vibrancy
      nblend(colA, c1, 100);
      nblend(colB, c2, 100);
    }
    Matrix::drawChar4x5(0, y, chA, colA);
    Matrix::drawChar4x5(5, y, chB, colB);
  }
}

static void renderGiant5x7(const char* l1, const char* l2, uint8_t speed) {
  char combined[MAX_TEXT_LEN * 2 + 4];
  if (l2[0]) snprintf(combined, sizeof(combined), "%s %s", l1, l2);
  else snprintf(combined, sizeof(combined), "%s", l1);

  int w = Matrix::measureText5x7(combined);
  int span = w + DISPLAY_WIDTH + 4;
  uint32_t stepMs = map(constrain((int)speed, 10, 100), 10, 100, 130, 30);
  int offset = (millis() / stepMs) % span;
  int x = DISPLAY_WIDTH - offset;
  uint8_t hue = (uint8_t)(millis() / 30);
  Matrix::drawText5x7(x, 2, combined, CRGB::White, true, hue);
}

void render(uint8_t style, const AppConfig& cfg, const TextItem* texts, uint8_t textCount) {
  if (style >= TEXT_STYLE_COUNT) style = 0;
  Matrix::clear();

  const char* l1 = "HELLO";
  const char* l2 = "MATRIX";
  if (textCount > 0) {
    uint8_t idx = (cfg.activeTextIdx < textCount) ? cfg.activeTextIdx : 0;
    l1 = texts[idx].line1[0] ? texts[idx].line1 : " ";
    l2 = texts[idx].line2;
  }

  CRGB c1 = rgbFromHex(cfg.textColor1);
  CRGB c2 = rgbFromHex(cfg.textColor2);

  switch (style) {
    case 0:
      renderTwoLineHorizontal(l1, l2, cfg.textSpeed, c1, c2, true);
      break;
    case 1:
      renderTwoLineHorizontal(l1, l2, cfg.textSpeed, c1, c2, false);
      break;
    case 2:
      renderTwoCharVertical(l1, l2, cfg.textSpeed, c1, c2, false);
      break;
    case 3:
      renderTwoCharVertical(l1, l2, cfg.textSpeed, c1, c2, true);
      break;
    case 4:
      renderGiant5x7(l1, l2, cfg.textSpeed);
      break;
    case 5:
      renderTwoLineHorizontal(l1, l2, cfg.textSpeed, CRGB(255, 200, 130), CRGB(220, 140, 75), false);
      break;
    default:
      renderTwoLineHorizontal(l1, l2, cfg.textSpeed, c1, c2, true);
      break;
  }
}

} // namespace TextMode
