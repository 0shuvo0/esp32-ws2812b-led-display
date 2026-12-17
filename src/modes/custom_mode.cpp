#include "custom_mode.h"
#include "../led_matrix.h"
#include "../net_weather.h"

namespace CustomMode {

static const char* STYLE_NAMES[CUSTOM_STYLE_COUNT] = {
  "Stream / Radar",
  "Calibration Grid",
  "Solid Canvas"
};

static uint8_t customRgb[NUM_LEDS * 3];
static uint32_t lastFrameMs = 0;

const char* getStyleName(uint8_t style) {
  if (style >= CUSTOM_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

void setFrameRGB(const uint8_t* rgb297) {
  memcpy(customRgb, rgb297, NUM_LEDS * 3);
  lastFrameMs = millis();
}

bool hasActiveStream() {
  return lastFrameMs != 0 && (millis() - lastFrameMs) < 5000UL;
}

void render(uint8_t style, const AppConfig& cfg) {
  if (style >= CUSTOM_STYLE_COUNT) style = 0;

  if (!NetWeather::isWifiConnected()) {
    NetWeather::notifyWifiRequiredFailure();
  }

  if (hasActiveStream()) {
    for (int y = 0; y < DISPLAY_HEIGHT; y++) {
      for (int x = 0; x < DISPLAY_WIDTH; x++) {
        int idx = (y * DISPLAY_WIDTH + x) * 3;
        Matrix::setPixel(x, y, CRGB(customRgb[idx], customRgb[idx + 1], customRgb[idx + 2]));
      }
    }
    return;
  }

  // Standby patterns when waiting for browser stream
  uint32_t now = millis();
  Matrix::clear();
  if (style == 0) {
    // Cyan radar sweep waiting for stream
    float ang = (now / 450.0f);
    for (int y = 0; y < DISPLAY_HEIGHT; y++) {
      for (int x = 0; x < DISPLAY_WIDTH; x++) {
        float dx = x - 4.0f;
        float dy = y - 5.0f;
        float r = sqrtf(dx * dx + dy * dy);
        float a = atan2f(dy, dx);
        float diff = fmodf(ang - a + TWO_PI * 4.0f, TWO_PI);
        if (r < 4.5f && diff < 1.1f) {
          uint8_t v = (uint8_t)((1.0f - diff / 1.1f) * 180.0f);
          Matrix::setPixel(x, y, CRGB(0, v, v));
        }
      }
    }
    Matrix::setPixel(4, 5, CRGB(0, 255, 220));
  } else if (style == 1) {
    // Alignment test grid (RGB corners + center white)
    Matrix::setPixel(0, 0, CRGB::Red);
    Matrix::setPixel(8, 0, CRGB::Green);
    Matrix::setPixel(0, 10, CRGB::Blue);
    Matrix::setPixel(8, 10, CRGB::Yellow);
    Matrix::setPixel(4, 5, CRGB::White);
  } else {
    CRGB c((cfg.textColor1 >> 16) & 0xFF, (cfg.textColor1 >> 8) & 0xFF, cfg.textColor1 & 0xFF);
    Matrix::fill(c);
  }
}

} // namespace CustomMode
