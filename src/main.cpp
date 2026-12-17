#include <Arduino.h>
#include "config.h"
#include "led_matrix.h"
#include "buzzer.h"
#include "storage.h"
#include "net_weather.h"
#include "dht_sensor.h"
#include "web_server.h"
#include "modes/art_mode.h"
#include "modes/audio_mode.h"
#include "modes/clock_mode.h"
#include "modes/pomodoro_mode.h"
#include "modes/text_mode.h"
#include "modes/custom_mode.h"

static uint32_t lastRenderMs = 0;
static uint8_t lastDisplayedMode = 0xFF;
static uint32_t modeIndicatorUntilMs = 0;
static bool wasPowerOn = true;

void setup() {
  Serial.begin(115200);
  delay(80);
  Serial.println("\n[ESP32Display] Booting 9x11 LED Matrix...");

  Storage::init();
  Buzzer::init();
  DhtSensor::init();
  Matrix::init();
  Matrix::setDither(Storage::liveConfig.ditherEnabled);
  AudioMode::init();
  PomodoroMode::init(Storage::liveConfig);
  NetWeather::init(Storage::liveConfig.gmtOffsetMin, Storage::liveConfig.brightness);
  WebServerCtrl::init();

  Serial.print("[ESP32Display] IP: ");
  Serial.println(NetWeather::getIpAddress());
  Serial.println("[ESP32Display] mDNS: http://esp32display.local");
}

void loop() {
  uint32_t now = millis();
  auto& cfg = Storage::liveConfig;

  Buzzer::update(cfg.buzzerEnabled && cfg.powerOn);
  NetWeather::update(cfg);
  if (cfg.mode != MODE_AUDIO) {
    DhtSensor::update();
  }

  // Auto On/Off Schedule (requires WiFi NTP time; wakes up if WiFi/time is unavailable)
  static int lastScheduleTarget = -1;
  static uint16_t lastSchedOnMin = 0xFFFF;
  static uint16_t lastSchedOffMin = 0xFFFF;
  if (!cfg.scheduleEnabled) {
    lastScheduleTarget = -1;
    lastSchedOnMin = 0xFFFF;
    lastSchedOffMin = 0xFFFF;
  } else {
    struct tm schedTm;
    if (!NetWeather::isWifiConnected() || !NetWeather::getFormattedTime(schedTm)) {
      lastScheduleTarget = -1;
      if (!cfg.powerOn) {
        cfg.powerOn = true;
        WebServerCtrl::notifyStateChanged();
      }
    } else {
      if (cfg.scheduleOnMin != lastSchedOnMin || cfg.scheduleOffMin != lastSchedOffMin) {
        lastScheduleTarget = -1;
        lastSchedOnMin = cfg.scheduleOnMin;
        lastSchedOffMin = cfg.scheduleOffMin;
      }
      uint16_t nowMin = (uint16_t)(schedTm.tm_hour * 60 + schedTm.tm_min);
      bool shouldBeOn = true;
      if (cfg.scheduleOnMin < cfg.scheduleOffMin) {
        shouldBeOn = (nowMin >= cfg.scheduleOnMin && nowMin < cfg.scheduleOffMin);
      } else if (cfg.scheduleOnMin > cfg.scheduleOffMin) {
        shouldBeOn = (nowMin >= cfg.scheduleOnMin || nowMin < cfg.scheduleOffMin);
      }
      int target = shouldBeOn ? 1 : 0;
      if (target != lastScheduleTarget) {
        lastScheduleTarget = target;
        if (cfg.powerOn != shouldBeOn) {
          cfg.powerOn = shouldBeOn;
          WebServerCtrl::notifyStateChanged();
        }
      }
    }
  }

  if (!cfg.powerOn) {
    if (wasPowerOn) {
      wasPowerOn = false;
      Matrix::clear();
      FastLED.clear(true);
    }
    WebServerCtrl::update();
    return;
  }
  wasPowerOn = true;

  bool pomoChanged = false;
  PomodoroMode::update(cfg, pomoChanged);
  if (pomoChanged) {
    WebServerCtrl::notifyStateChanged();
  }

  WebServerCtrl::update();

  // Auto-cycle for Random Mode (all modes except Custom) or per-mode Style Loop
  constexpr uint32_t AUTO_CYCLE_MS = 8000;
  static uint32_t lastAutoCycleMs = 0;
  static bool prevRandomMode = false;
  static uint8_t prevCycleMode = 0xFF;
  static uint8_t prevCycleStyle = 0xFF;

  if (cfg.randomMode) {
    if (!prevRandomMode || (now - lastAutoCycleMs) >= AUTO_CYCLE_MS) {
      lastAutoCycleMs = now;
      uint8_t nextMode = (uint8_t)random(MODE_CUSTOM); // 0..4 (excludes MODE_CUSTOM)
      uint8_t cnt = getStyleCountForMode(nextMode);
      uint8_t nextStyle = (uint8_t)random(cnt);
      cfg.mode = nextMode;
      cfg.styles[nextMode] = nextStyle;
      WebServerCtrl::notifyStateChanged();
    }
  } else {
    if (cfg.mode != prevCycleMode || cfg.styles[cfg.mode] != prevCycleStyle) {
      lastAutoCycleMs = now;
    } else if (cfg.mode != MODE_CUSTOM && cfg.loopStyles[cfg.mode] && (now - lastAutoCycleMs) >= AUTO_CYCLE_MS) {
      lastAutoCycleMs = now;
      uint8_t cnt = getStyleCountForMode(cfg.mode);
      cfg.styles[cfg.mode] = (cfg.styles[cfg.mode] + 1) % cnt;
      WebServerCtrl::notifyStateChanged();
    }
  }
  prevRandomMode = cfg.randomMode;
  prevCycleMode = cfg.mode;
  prevCycleStyle = cfg.styles[cfg.mode];

  // Frame pacing: faster for Audio & Custom streaming, smooth 33 FPS for others
  uint32_t intervalMs = (cfg.mode == MODE_AUDIO || cfg.mode == MODE_CUSTOM) ? 22 : 30;
  if ((now - lastRenderMs) >= intervalMs) {
    lastRenderMs = now;
    uint8_t style = cfg.styles[cfg.mode];

    switch (cfg.mode) {
      case MODE_ART:
        ArtMode::render(style, cfg.artSpeed);
        break;
      case MODE_AUDIO:
        AudioMode::render(style, cfg.audioGain);
        break;
      case MODE_CLOCK:
        ClockMode::render(style, cfg);
        break;
      case MODE_POMODORO:
        PomodoroMode::render(style);
        break;
      case MODE_TEXT:
        TextMode::render(style, cfg, Storage::liveTexts, Storage::liveTextCount);
        break;
      case MODE_CUSTOM:
        CustomMode::render(style, cfg);
        break;
      default:
        ArtMode::render(0, cfg.artSpeed);
        break;
    }

    if (cfg.mode != lastDisplayedMode) {
      lastDisplayedMode = cfg.mode;
      modeIndicatorUntilMs = now + 1500;
    }
    if ((int32_t)(modeIndicatorUntilMs - now) > 0) {
      Matrix::clear();
      Matrix::drawChar3x5(3, 0, 'M', CRGB::Cyan);
      Matrix::drawDigit3x5(3, 6, cfg.mode + 1, CRGB::Cyan);
    }

    Matrix::commit(cfg.brightness);
  }
}
