#include "net_weather.h"
#include "led_matrix.h"
#include "buzzer.h"
#include <WiFi.h>
#include <ESPmDNS.h>
#include <HTTPClient.h>
#include <time.h>
#include "secrets.h"

namespace NetWeather {

WeatherData weather = {false, 0, 0, true, WX_UNKNOWN, 0};

static bool mdnsStarted = false;
static bool ntpConfigured = false;
static bool timeValid = false;
static uint32_t lastWifiAttemptMs = 0;
static uint32_t lastWifiAlertMs = 0;
static int16_t activeGmtMin = 360;
static float lastLat = 0.0f;
static float lastLon = 0.0f;

static WeatherCondition mapWmoCode(int code) {
  if (code == 0 || code == 1) return WX_CLEAR;
  if (code == 2 || code == 3) return WX_CLOUDY;
  if (code == 45 || code == 48) return WX_FOG;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return WX_RAIN;
  if ((code >= 71 && code <= 77) || code == 85 || code == 86) return WX_SNOW;
  if (code >= 95) return WX_STORM;
  return WX_CLOUDY;
}

const char* getWeatherLabel(WeatherCondition c) {
  switch (c) {
    case WX_CLEAR:  return "CLR";
    case WX_CLOUDY: return "CLD";
    case WX_RAIN:   return "RAIN";
    case WX_STORM:  return "STRM";
    case WX_SNOW:   return "SNOW";
    case WX_FOG:    return "FOG";
    default:        return "---";
  }
}

void applyTimezone(int16_t gmtOffsetMin) {
  activeGmtMin = gmtOffsetMin;
  if (WiFi.status() == WL_CONNECTED) {
    configTime((long)gmtOffsetMin * 60L, 0,
               "pool.ntp.org", "time.google.com", "time.cloudflare.com");
    ntpConfigured = true;
  }
}

static void startMDNS() {
  if (mdnsStarted) return;
  if (MDNS.begin("esp32display")) {
    MDNS.addService("http", "tcp", 80);
    MDNS.addService("ws", "tcp", 81);
    mdnsStarted = true;
  }
}

void init(int16_t gmtOffsetMin, uint8_t brightness) {
  activeGmtMin = gmtOffsetMin;
  WiFi.mode(WIFI_STA);
  WiFi.setHostname("esp32display");
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  uint32_t start = millis();
  uint8_t step = 0;
  // Wait up to 10s with a smooth boot comet animation
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < 10000) {
    Matrix::fade(75);
    int x = step % DISPLAY_WIDTH;
    int y = (step / DISPLAY_WIDTH) % DISPLAY_HEIGHT;
    Matrix::setPixel(x, y, CHSV(140 + step * 3, 220, 255));
    Matrix::commit(brightness);
    step++;
    delay(45);
  }

  if (WiFi.status() == WL_CONNECTED) {
    startMDNS();
    applyTimezone(gmtOffsetMin);
    Buzzer::playSuccessChime();
  } else {
    // Failed initial WiFi connection -> red flash + buzzer + AP fallback
    notifyWifiRequiredFailure();
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP("ESP32-Display");
    startMDNS();
  }
  lastWifiAttemptMs = millis();
}

static bool fetchWeatherNow(float lat, float lon) {
  if (WiFi.status() != WL_CONNECTED) return false;

  HTTPClient http;
  http.setTimeout(2500);
  char url[192];
  snprintf(url, sizeof(url),
           "http://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=temperature_2m,weather_code,is_day",
           lat, lon);
  if (!http.begin(url)) return false;
  int code = http.GET();
  if (code == HTTP_CODE_OK) {
    String body = http.getString();
    int curIdx = body.indexOf("\"current\"");
    if (curIdx > 0) {
      int tIdx = body.indexOf("\"temperature_2m\":", curIdx);
      int wIdx = body.indexOf("\"weather_code\":", curIdx);
      int dIdx = body.indexOf("\"is_day\":", curIdx);
      if (tIdx > 0 && wIdx > 0) {
        float temp = body.substring(tIdx + 17).toFloat();
        int wmo = body.substring(wIdx + 15).toInt();
        int isDay = (dIdx > 0) ? body.substring(dIdx + 9).toInt() : 1;
        weather.valid = true;
        weather.tempC = (int8_t)roundf(temp);
        weather.wmoCode = (uint8_t)wmo;
        weather.isDay = (isDay != 0);
        weather.cond = mapWmoCode(wmo);
        weather.lastFetchMs = millis();
        lastLat = lat;
        lastLon = lon;
        http.end();
        return true;
      }
    }
  }
  http.end();
  return false;
}

void forceWeatherRefresh(const AppConfig& cfg) {
  weather.lastFetchMs = 0;
  fetchWeatherNow(cfg.weatherLat, cfg.weatherLon);
}

void update(const AppConfig& cfg) {
  uint32_t now = millis();

  if (WiFi.status() == WL_CONNECTED) {
    if (!mdnsStarted) startMDNS();
    if (!ntpConfigured) applyTimezone(cfg.gmtOffsetMin);

    if (!timeValid) {
      struct tm t;
      if (getLocalTime(&t, 0) && t.tm_year > (2020 - 1900)) {
        timeValid = true;
      }
    }

    bool coordsChanged = fabsf(cfg.weatherLat - lastLat) > 0.01f || fabsf(cfg.weatherLon - lastLon) > 0.01f;
    // Fetch weather only in clock mode or initially once synced, every 15 minutes
    if (cfg.mode != MODE_CUSTOM && (!weather.valid || coordsChanged || (now - weather.lastFetchMs) > 900000UL)) {
      if (weather.lastFetchMs == 0 || (now - weather.lastFetchMs) > 30000UL || coordsChanged) {
        weather.lastFetchMs = now;
        fetchWeatherNow(cfg.weatherLat, cfg.weatherLon);
      }
    }
  } else {
    ntpConfigured = false;
    if ((now - lastWifiAttemptMs) > 25000UL) {
      lastWifiAttemptMs = now;
      WiFi.begin(WIFI_SSID, WIFI_PASS);
    }
  }
}

void notifyWifiRequiredFailure() {
  uint32_t now = millis();
  if (lastWifiAlertMs == 0 || (now - lastWifiAlertMs) > 12000UL) {
    lastWifiAlertMs = now;
    Matrix::triggerWifiErrorFlash(2200);
    Buzzer::playWifiError();
  }
}

bool isWifiConnected() {
  return WiFi.status() == WL_CONNECTED;
}

bool isTimeSynced() {
  if (timeValid) return true;
  struct tm t;
  if (getLocalTime(&t, 0) && t.tm_year > (2020 - 1900)) {
    timeValid = true;
    return true;
  }
  return false;
}

bool getFormattedTime(struct tm& outTm) {
  return getLocalTime(&outTm, 0) && outTm.tm_year > (2020 - 1900);
}

String getIpAddress() {
  if (WiFi.status() == WL_CONNECTED) return WiFi.localIP().toString();
  return WiFi.softAPIP().toString();
}

int getRssi() {
  if (WiFi.status() == WL_CONNECTED) return WiFi.RSSI();
  return -100;
}

} // namespace NetWeather
