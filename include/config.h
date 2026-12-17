#pragma once

#include <Arduino.h>

// ---------------- Hardware Pins ----------------
constexpr int LED_PIN         = 25;   // GPIO25 (DAC1) -> WS2812B data
constexpr int MIC_PIN         = 34;   // GPIO34 (ADC1_6) -> MAX4466 mic out
constexpr int BUZZER_PIN      = 26;   // GPIO26 (DAC2) -> Low-level trigger passive buzzer
constexpr int DHT_PIN         = 27;   // GPIO27 -> DHT22 Temp & Humidity sensor

// ---------------- Matrix Geometry ----------------
constexpr int DISPLAY_WIDTH   = 9;
constexpr int DISPLAY_HEIGHT  = 11;
constexpr int NUM_LEDS        = DISPLAY_WIDTH * DISPLAY_HEIGHT; // 99
constexpr uint32_t MAX_MA     = 3500;

// ---------------- Modes ----------------
enum DisplayMode : uint8_t {
  MODE_ART      = 0,
  MODE_AUDIO    = 1,
  MODE_CLOCK    = 2,
  MODE_POMODORO = 3,
  MODE_TEXT     = 4,
  MODE_CUSTOM   = 5,
  MODE_COUNT    = 6
};

constexpr uint8_t ART_STYLE_COUNT      = 14;
constexpr uint8_t AUDIO_STYLE_COUNT    = 4;
constexpr uint8_t CLOCK_STYLE_COUNT    = 3;
constexpr uint8_t POMODORO_STYLE_COUNT = 4;
constexpr uint8_t TEXT_STYLE_COUNT     = 6;
constexpr uint8_t CUSTOM_STYLE_COUNT   = 3;

constexpr uint8_t MAX_TEXT_ITEMS       = 8;
constexpr uint8_t MAX_TEXT_LEN         = 48;

struct TextItem {
  char line1[MAX_TEXT_LEN];
  char line2[MAX_TEXT_LEN];
};

struct AppConfig {
  uint8_t brightness;       // 0..255
  uint8_t mode;             // DisplayMode
  uint8_t styles[MODE_COUNT];
  bool    loopStyles[MODE_COUNT];
  bool    randomMode;

  // Mode parameters
  uint8_t artSpeed;         // 10..100 (default 55)
  uint8_t audioGain;        // 20..200 (default 100)
  bool    clock24h;         // true = 24h, false = 12h
  int16_t gmtOffsetMin;     // default 360 (UTC+6 Asia/Dhaka)
  char    weatherCity[32];  // display label
  float   weatherLat;       // default 23.8103 (Dhaka)
  float   weatherLon;       // default 90.4125 (Dhaka)

  uint8_t pomoWorkMin;      // default 25
  uint16_t pomoBreakSec;    // 10..600 (default 300)

  uint8_t textSpeed;        // 10..100 (default 50)
  uint32_t textColor1;      // 0xRRGGBB
  uint32_t textColor2;      // 0xRRGGBB
  uint8_t activeTextIdx;

  bool    buzzerEnabled;
  bool    ditherEnabled;
  bool    powerOn;
  bool     scheduleEnabled;
  uint16_t scheduleOnMin;   // 0..1439 (minutes from midnight, default 420 = 07:00)
  uint16_t scheduleOffMin;  // 0..1439 (minutes from midnight, default 1320 = 22:00)

  bool equals(const AppConfig& o) const {
    if (brightness != o.brightness || mode != o.mode) return false;
    for (int i = 0; i < MODE_COUNT; i++) {
      if (styles[i] != o.styles[i]) return false;
      if (loopStyles[i] != o.loopStyles[i]) return false;
    }
    return randomMode == o.randomMode &&
           artSpeed == o.artSpeed &&
           audioGain == o.audioGain &&
           clock24h == o.clock24h &&
           gmtOffsetMin == o.gmtOffsetMin &&
           strcmp(weatherCity, o.weatherCity) == 0 &&
           fabsf(weatherLat - o.weatherLat) < 0.001f &&
           fabsf(weatherLon - o.weatherLon) < 0.001f &&
           pomoWorkMin == o.pomoWorkMin &&
           pomoBreakSec == o.pomoBreakSec &&
           textSpeed == o.textSpeed &&
           textColor1 == o.textColor1 &&
           textColor2 == o.textColor2 &&
           activeTextIdx == o.activeTextIdx &&
           buzzerEnabled == o.buzzerEnabled &&
           ditherEnabled == o.ditherEnabled &&
           powerOn == o.powerOn &&
           scheduleEnabled == o.scheduleEnabled &&
           scheduleOnMin == o.scheduleOnMin &&
           scheduleOffMin == o.scheduleOffMin;
  }
};

inline AppConfig makeDefaultConfig() {
  AppConfig c{};
  c.brightness = 48;
  c.mode = MODE_ART;
  for (int i = 0; i < MODE_COUNT; i++) {
    c.styles[i] = 0;
    c.loopStyles[i] = false;
  }
  c.randomMode = false;
  c.artSpeed = 55;
  c.audioGain = 100;
  c.clock24h = true;
  c.gmtOffsetMin = 360; // Asia/Dhaka UTC+6
  strlcpy(c.weatherCity, "Dhaka", sizeof(c.weatherCity));
  c.weatherLat = 23.8103f;
  c.weatherLon = 90.4125f;
  c.pomoWorkMin = 25;
  c.pomoBreakSec = 300;
  c.textSpeed = 55;
  c.textColor1 = 0x00E5FF;
  c.textColor2 = 0xFF2E93;
  c.activeTextIdx = 0;
  c.buzzerEnabled = true;
  c.ditherEnabled = true;
  c.powerOn = true;
  c.scheduleEnabled = false;
  c.scheduleOnMin = 7 * 60;
  c.scheduleOffMin = 22 * 60;
  return c;
}

inline uint8_t getStyleCountForMode(uint8_t mode) {
  switch (mode) {
    case MODE_ART:      return ART_STYLE_COUNT;
    case MODE_AUDIO:    return AUDIO_STYLE_COUNT;
    case MODE_CLOCK:    return CLOCK_STYLE_COUNT;
    case MODE_POMODORO: return POMODORO_STYLE_COUNT;
    case MODE_TEXT:     return TEXT_STYLE_COUNT;
    case MODE_CUSTOM:   return CUSTOM_STYLE_COUNT;
    default:            return 1;
  }
}

inline const char* getModeKey(uint8_t mode) {
  switch (mode) {
    case MODE_ART:      return "art";
    case MODE_AUDIO:    return "audio";
    case MODE_CLOCK:    return "clock";
    case MODE_POMODORO: return "pomodoro";
    case MODE_TEXT:     return "text";
    case MODE_CUSTOM:   return "custom";
    default:            return "art";
  }
}
