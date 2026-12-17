#include "clock_mode.h"
#include "../led_matrix.h"
#include "../net_weather.h"
#include "../dht_sensor.h"
#include "../buzzer.h"

namespace ClockMode {

static const char* STYLE_NAMES[CLOCK_STYLE_COUNT] = {
  "Room Climate Split",
  "Aurora Digits",
  "Nebula Pulse"
};

const char* getStyleName(uint8_t style) {
  if (style >= CLOCK_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

static void drawStackedDigits(int hh, int mm, int ss, const CRGB& cTop, const CRGB& cBot, bool showSecBar, const CRGB& secCol) {
  Matrix::drawDigit3x5(1, 0, hh / 10, cTop);
  Matrix::drawDigit3x5(5, 0, hh % 10, cTop);
  Matrix::drawDigit3x5(1, 6, mm / 10, cBot);
  Matrix::drawDigit3x5(5, 6, mm % 10, cBot);
  if (showSecBar) {
    int bar = (ss * DISPLAY_WIDTH) / 60;
    for (int x = 0; x <= bar && x < DISPLAY_WIDTH; x++) {
      Matrix::setPixel(x, 5, (x == bar) ? CRGB(255, 255, 255) : secCol);
    }
  } else {
    // Subtle blinking colon dots on row 5
    if ((ss % 2) == 0) {
      Matrix::setPixel(3, 5, secCol);
      Matrix::setPixel(5, 5, secCol);
    }
  }
}

// 0. Room Climate Split (cycles Clock -> Room Temp -> Room Humidity)
static void renderRoomClimateSplit(int hh, int mm, int ss, uint32_t now) {
  int slot = (now / 4000) % 3;
  if (slot == 0 || !DhtSensor::data.valid) {
    drawStackedDigits(hh, mm, ss, CRGB(0, 225, 255), CRGB(255, 110, 210), false, CRGB(255, 220, 80));
    return;
  }
  if (slot == 1) {
    // Top: "IN" or "TP" label, Bottom: Temperature in C
    int t = (int)roundf(DhtSensor::data.tempC);
    CRGB col = (t >= 30) ? CRGB(255, 95, 40) : (t >= 18 ? CRGB(40, 235, 140) : CRGB(80, 180, 255));
    Matrix::drawChar3x5(1, 0, 'T', CRGB(255, 190, 60));
    Matrix::drawChar3x5(5, 0, 'C', CRGB(255, 190, 60));
    int absT = abs(t);
    Matrix::drawDigit3x5(1, 6, (absT / 10) % 10, col);
    Matrix::drawDigit3x5(5, 6, absT % 10, col);
    Matrix::setPixel(8, 6, CRGB(255, 220, 120)); // degree dot
  } else {
    // Top: "RH" label, Bottom: Humidity %
    int h = constrain((int)roundf(DhtSensor::data.humidity), 0, 99);
    CRGB col = CRGB(50, 210, 255);
    Matrix::drawChar3x5(1, 0, 'R', CRGB(120, 230, 255));
    Matrix::drawChar3x5(5, 0, 'H', CRGB(120, 230, 255));
    Matrix::drawDigit3x5(1, 6, h / 10, col);
    Matrix::drawDigit3x5(5, 6, h % 10, col);
    Matrix::setPixel(8, 10, CRGB(180, 240, 255)); // % dot
  }
}

// 1. Aurora Digits (Dreamy flowing northern lights behind crisp digits)
static void renderAuroraDigits(int hh, int mm, int ss, uint32_t now) {
  float t = now / 1000.0f;
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float curtain = sinf(x * 0.65f + t * 0.65f + sinf(y * 0.35f - t * 0.4f));
      float ribbon = expf(-powf((y - 5.0f - curtain * 2.2f) * 0.42f, 2.0f));
      float shimmer = 0.65f + 0.35f * sinf(x * 1.2f - t * 1.5f + y * 0.4f);
      uint8_t val = (uint8_t)constrain((int)(18 + ribbon * shimmer * 78.0f), 14, 96);
      uint8_t hue = (uint8_t)(104 + curtain * 26.0f + y * 6.0f + t * 4.0f);
      Matrix::setPixel(x, y, CHSV(hue, 225, val));
    }
  }
  uint8_t colonBri = (uint8_t)(120 + 135 * fabsf(sinf(t * 2.2f)));
  CRGB secCol = CHSV((uint8_t)(125 + 30 * sinf(t)), 180, colonBri);
  drawStackedDigits(hh, mm, ss, CRGB(235, 252, 255), CRGB(175, 245, 235), false, secCol);
}

// 2. Nebula Pulse (Mesmerizing radial cosmic waves behind luminous digits)
static void renderNebulaPulse(int hh, int mm, int ss, uint32_t now) {
  float t = now / 1000.0f;
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = x - 4.0f;
      float dy = y - 5.0f;
      float r = sqrtf(dx * dx + dy * dy);
      float ang = atan2f(dy, dx);
      float wave = 0.5f + 0.5f * sinf(r * 1.25f - t * 1.6f + cosf(ang * 2.0f + t * 0.7f));
      uint8_t hue = (uint8_t)(185 + r * 18.0f + t * 14.0f + wave * 32.0f);
      uint8_t val = (uint8_t)constrain((int)(20 + wave * 68.0f), 16, 88);
      Matrix::setPixel(x, y, CHSV(hue, 230, val));
    }
  }
  uint8_t hHue = (uint8_t)(28 + 14 * sinf(t * 0.5f));
  drawStackedDigits(hh, mm, ss, CHSV(hHue, 70, 255), CRGB(255, 215, 245), true, CHSV((uint8_t)(t * 24), 210, 210));
}

void render(uint8_t style, const AppConfig& cfg) {
  if (style >= CLOCK_STYLE_COUNT) style = 0;
  Matrix::clear();

  if (!NetWeather::isWifiConnected()) {
    NetWeather::notifyWifiRequiredFailure();
    // Show subtle WiFi warning symbol if not yet synced
    if (!NetWeather::isTimeSynced()) {
      Matrix::drawText3x5(1, 3, "NO", CRGB(255, 50, 50));
      Matrix::drawChar3x5(3, 6, '!', CRGB(255, 140, 40));
      return;
    }
  }

  struct tm t;
  if (!NetWeather::getFormattedTime(t)) {
    // Syncing NTP pulse
    uint8_t p = (uint8_t)(80 + 160 * fabsf(sinf(millis() / 300.0f)));
    Matrix::drawText3x5(1, 3, "NTP", CRGB(0, p, 255));
    return;
  }

  int rawH = t.tm_hour;
  static int lastHour = -1;
  if (lastHour == -1) {
    lastHour = rawH;
  } else if (rawH != lastHour) {
    lastHour = rawH;
    // Play a small hourly beep during daytime only (skip 8pm..5am sleep hours)
    if (t.tm_min == 0 && t.tm_sec < 5 && rawH >= 5 && rawH < 20) {
      Buzzer::playTone(1047, 70);
    }
  }
  int hh = cfg.clock24h ? rawH : ((rawH % 12 == 0) ? 12 : (rawH % 12));
  int mm = t.tm_min;
  int ss = t.tm_sec;
  uint32_t now = millis();

  switch (style) {
    case 0:
      renderRoomClimateSplit(hh, mm, ss, now);
      break;
    case 1:
      renderAuroraDigits(hh, mm, ss, now);
      break;
    case 2:
      renderNebulaPulse(hh, mm, ss, now);
      break;
    default:
      renderRoomClimateSplit(hh, mm, ss, now);
      break;
  }
}

} // namespace ClockMode
