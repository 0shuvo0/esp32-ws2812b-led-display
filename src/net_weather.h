#pragma once

#include <Arduino.h>
#include "config.h"

namespace NetWeather {

enum WeatherCondition : uint8_t {
  WX_UNKNOWN = 0,
  WX_CLEAR   = 1,
  WX_CLOUDY  = 2,
  WX_RAIN    = 3,
  WX_STORM   = 4,
  WX_SNOW    = 5,
  WX_FOG     = 6
};

struct WeatherData {
  bool valid;
  int8_t tempC;
  uint8_t wmoCode;
  bool isDay;
  WeatherCondition cond;
  uint32_t lastFetchMs;
};

extern WeatherData weather;

void init(int16_t gmtOffsetMin, uint8_t brightness);
void update(const AppConfig& cfg);
void applyTimezone(int16_t gmtOffsetMin);
void forceWeatherRefresh(const AppConfig& cfg);

bool isWifiConnected();
bool isTimeSynced();
bool getFormattedTime(struct tm& outTm);
String getIpAddress();
int getRssi();
const char* getWeatherLabel(WeatherCondition c);

// Trigger red flash + buzzer alert if WiFi-required mode fails
void notifyWifiRequiredFailure();

} // namespace NetWeather
