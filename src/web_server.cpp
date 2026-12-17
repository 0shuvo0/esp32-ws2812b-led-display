#include "web_server.h"
#include "led_matrix.h"
#include "buzzer.h"
#include "storage.h"
#include "net_weather.h"
#include "dht_sensor.h"
#include "modes/art_mode.h"
#include "modes/audio_mode.h"
#include "modes/clock_mode.h"
#include "modes/pomodoro_mode.h"
#include "modes/text_mode.h"
#include "modes/custom_mode.h"
#include "web_ui.h"

#include <WiFi.h>
#include <WebServer.h>
#include <mbedtls/sha1.h>

namespace WebServerCtrl {

static WebServer http(80);
static WiFiServer wsServer(81);

constexpr int MAX_WS_CLIENTS = 4;
struct WsClient {
  WiFiClient client;
  bool connected;
  bool handshakeDone;
  String reqBuf;
};

static WsClient wsClients[MAX_WS_CLIENTS];
static bool stateDirtyBroadcast = false;
static uint32_t pendingRestartAtMs = 0;

// ---------------- Tiny Base64 & RFC 6455 Helpers ----------------
static const char B64_TABLE[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static String base64Encode(const uint8_t* data, size_t len) {
  String out;
  out.reserve(((len + 2) / 3) * 4);
  for (size_t i = 0; i < len; i += 3) {
    uint32_t b = ((uint32_t)data[i]) << 16;
    if (i + 1 < len) b |= ((uint32_t)data[i + 1]) << 8;
    if (i + 2 < len) b |= data[i + 2];
    out += B64_TABLE[(b >> 18) & 0x3F];
    out += B64_TABLE[(b >> 12) & 0x3F];
    out += (i + 1 < len) ? B64_TABLE[(b >> 6) & 0x3F] : '=';
    out += (i + 2 < len) ? B64_TABLE[b & 0x3F] : '=';
  }
  return out;
}

static String computeWsAccept(const String& key) {
  String combined = key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  uint8_t hash[20];
  mbedtls_sha1_ret((const unsigned char*)combined.c_str(), combined.length(), hash);
  return base64Encode(hash, 20);
}

static void wsSendFrame(WiFiClient& c, uint8_t opcode, const uint8_t* payload, size_t len) {
  if (!c.connected()) return;
  uint8_t hdr[4];
  size_t hdrLen = 2;
  hdr[0] = 0x80 | (opcode & 0x0F);
  if (len < 126) {
    hdr[1] = (uint8_t)len;
  } else {
    hdr[1] = 126;
    hdr[2] = (len >> 8) & 0xFF;
    hdr[3] = len & 0xFF;
    hdrLen = 4;
  }
  c.write(hdr, hdrLen);
  if (len > 0) c.write(payload, len);
}

static void wsSendText(WiFiClient& c, const String& txt) {
  wsSendFrame(c, 0x01, (const uint8_t*)txt.c_str(), txt.length());
}

// ---------------- Lightweight JSON Helpers ----------------
static String escapeJson(const char* s) {
  String out;
  while (s && *s) {
    char ch = *s++;
    if (ch == '"' || ch == '\\') { out += '\\'; out += ch; }
    else if (ch == '\n') out += "\\n";
    else if (ch == '\r') out += "\\r";
    else if ((uint8_t)ch >= 32) out += ch;
  }
  return out;
}

static bool jsonGetInt(const String& body, const char* key, long& out) {
  String pat = String("\"") + key + "\"";
  int idx = body.indexOf(pat);
  if (idx < 0) return false;
  int col = body.indexOf(':', idx + pat.length());
  if (col < 0) return false;
  int p = col + 1;
  while (p < (int)body.length() && (body[p] == ' ' || body[p] == '\t')) p++;
  if (p >= (int)body.length()) return false;
  if (body[p] != '-' && !isdigit((unsigned char)body[p])) return false;
  out = strtol(body.c_str() + p, nullptr, 10);
  return true;
}

static bool jsonGetFloat(const String& body, const char* key, float& out) {
  String pat = String("\"") + key + "\"";
  int idx = body.indexOf(pat);
  if (idx < 0) return false;
  int col = body.indexOf(':', idx + pat.length());
  if (col < 0) return false;
  int p = col + 1;
  while (p < (int)body.length() && (body[p] == ' ' || body[p] == '\t')) p++;
  if (p >= (int)body.length()) return false;
  out = strtof(body.c_str() + p, nullptr);
  return true;
}

static bool jsonGetBool(const String& body, const char* key, bool& out) {
  String pat = String("\"") + key + "\"";
  int idx = body.indexOf(pat);
  if (idx < 0) return false;
  int col = body.indexOf(':', idx + pat.length());
  if (col < 0) return false;
  int p = col + 1;
  while (p < (int)body.length() && (body[p] == ' ' || body[p] == '\t')) p++;
  if (body.startsWith("true", p)) { out = true; return true; }
  if (body.startsWith("false", p)) { out = false; return true; }
  return false;
}

static bool jsonGetString(const String& body, const char* key, char* out, size_t maxLen) {
  String pat = String("\"") + key + "\"";
  int idx = body.indexOf(pat);
  if (idx < 0) return false;
  int col = body.indexOf(':', idx + pat.length());
  if (col < 0) return false;
  int q1 = body.indexOf('"', col + 1);
  if (q1 < 0) return false;
  String res;
  for (int i = q1 + 1; i < (int)body.length(); i++) {
    char c = body[i];
    if (c == '\\' && i + 1 < (int)body.length()) {
      res += body[++i];
    } else if (c == '"') {
      strlcpy(out, res.c_str(), maxLen);
      return true;
    } else {
      res += c;
    }
  }
  return false;
}

static String serializeConfig(const AppConfig& c) {
  String j = "{";
  j += "\"brightness\":" + String(c.brightness);
  j += ",\"mode\":" + String(c.mode);
  j += ",\"styles\":[";
  for (int i = 0; i < MODE_COUNT; i++) {
    if (i > 0) j += ",";
    j += String(c.styles[i]);
  }
  j += "]";
  j += ",\"loopStyles\":[";
  for (int i = 0; i < MODE_COUNT; i++) {
    if (i > 0) j += ",";
    j += (c.loopStyles[i] ? "true" : "false");
  }
  j += "]";
  j += ",\"randomMode\":" + String(c.randomMode ? "true" : "false");
  j += ",\"artSpeed\":" + String(c.artSpeed);
  j += ",\"audioGain\":" + String(c.audioGain);
  j += ",\"clock24h\":" + String(c.clock24h ? "true" : "false");
  j += ",\"gmtOffsetMin\":" + String(c.gmtOffsetMin);
  j += ",\"weatherCity\":\"" + escapeJson(c.weatherCity) + "\"";
  j += ",\"weatherLat\":" + String(c.weatherLat, 4);
  j += ",\"weatherLon\":" + String(c.weatherLon, 4);
  j += ",\"pomoWorkMin\":" + String(c.pomoWorkMin);
  j += ",\"pomoBreakSec\":" + String(c.pomoBreakSec);
  j += ",\"textSpeed\":" + String(c.textSpeed);
  j += ",\"textColor1\":" + String(c.textColor1);
  j += ",\"textColor2\":" + String(c.textColor2);
  j += ",\"activeTextIdx\":" + String(c.activeTextIdx);
  j += ",\"buzzerEnabled\":" + String(c.buzzerEnabled ? "true" : "false");
  j += ",\"ditherEnabled\":" + String(c.ditherEnabled ? "true" : "false");
  j += ",\"powerOn\":" + String(c.powerOn ? "true" : "false");
  j += ",\"scheduleEnabled\":" + String(c.scheduleEnabled ? "true" : "false");
  j += ",\"scheduleOnMin\":" + String(c.scheduleOnMin);
  j += ",\"scheduleOffMin\":" + String(c.scheduleOffMin);
  j += "}";
  return j;
}

static String buildStateJson(bool includeTypeWrapper = false) {
  struct tm t;
  bool hasTime = NetWeather::getFormattedTime(t);
  char timeStr[16] = "--:--:--";
  if (hasTime) {
    snprintf(timeStr, sizeof(timeStr), "%02d:%02d:%02d", t.tm_hour, t.tm_min, t.tm_sec);
  }
  const auto& pomo = PomodoroMode::getState();

  String j = includeTypeWrapper ? "{\"type\":\"state\",\"data\":{" : "{";
  j += "\"device\":{";
  j += "\"hostname\":\"esp32display.local\"";
  j += ",\"ip\":\"" + NetWeather::getIpAddress() + "\"";
  j += ",\"rssi\":" + String(NetWeather::getRssi());
  j += ",\"wifiConnected\":" + String(NetWeather::isWifiConnected() ? "true" : "false");
  j += ",\"timeSynced\":" + String(hasTime ? "true" : "false");
  j += ",\"localTime\":\"" + String(timeStr) + "\"";
  j += ",\"uptimeMs\":" + String(millis());
  j += ",\"customStreaming\":" + String(CustomMode::hasActiveStream() ? "true" : "false");
  j += ",\"weather\":{";
  j += "\"valid\":" + String(NetWeather::weather.valid ? "true" : "false");
  j += ",\"tempC\":" + String(NetWeather::weather.tempC);
  j += ",\"cond\":" + String(NetWeather::weather.cond);
  j += ",\"label\":\"" + String(NetWeather::getWeatherLabel(NetWeather::weather.cond)) + "\"";
  j += "}";
  j += ",\"dht\":{";
  j += "\"valid\":" + String(DhtSensor::data.valid ? "true" : "false");
  j += ",\"tempC\":" + String(DhtSensor::data.tempC, 1);
  j += ",\"humidity\":" + String(DhtSensor::data.humidity, 1);
  j += "}}";

  j += ",\"dirty\":" + String(Storage::isDirty() ? "true" : "false");
  j += ",\"config\":" + serializeConfig(Storage::liveConfig);
  j += ",\"savedConfig\":" + serializeConfig(Storage::savedConfig);

  j += ",\"pomodoro\":{";
  j += "\"phase\":" + String(pomo.phase);
  j += ",\"running\":" + String(pomo.running ? "true" : "false");
  j += ",\"remainingMs\":" + String(pomo.remainingMs);
  j += ",\"totalMs\":" + String(pomo.totalMs);
  j += ",\"completedSessions\":" + String(pomo.completedSessions);
  j += "}";

  j += ",\"texts\":[";
  for (int i = 0; i < Storage::liveTextCount; i++) {
    if (i > 0) j += ",";
    j += "{\"line1\":\"" + escapeJson(Storage::liveTexts[i].line1) + "\"";
    j += ",\"line2\":\"" + escapeJson(Storage::liveTexts[i].line2) + "\"}";
  }
  j += "]";

  j += includeTypeWrapper ? "}}" : "}";
  return j;
}

// ---------------- Shared Action Handlers ----------------
void handleModeChange() {
  Storage::liveConfig.mode = (Storage::liveConfig.mode + 1) % MODE_COUNT;
  Buzzer::playModeChime(Storage::liveConfig.mode);
  if (Storage::liveConfig.mode == MODE_CLOCK && !NetWeather::isWifiConnected()) {
    NetWeather::notifyWifiRequiredFailure();
  }
  notifyStateChanged();
}

void handleStyleNext() {
  uint8_t m = Storage::liveConfig.mode;
  uint8_t cnt = getStyleCountForMode(m);
  Storage::liveConfig.styles[m] = (Storage::liveConfig.styles[m] + 1) % cnt;
  Buzzer::playStyleTick();
  notifyStateChanged();
}

void handleTimerTap() {
  if (Storage::liveConfig.mode != MODE_POMODORO) {
    Storage::liveConfig.mode = MODE_POMODORO;
  }
  PomodoroMode::toggleStartPause(Storage::liveConfig);
  Buzzer::playTouchTick();
  notifyStateChanged();
}

void handleTimerReset() {
  if (Storage::liveConfig.mode != MODE_POMODORO) {
    Storage::liveConfig.mode = MODE_POMODORO;
  }
  PomodoroMode::reset(Storage::liveConfig);
  Buzzer::playStyleTick();
  notifyStateChanged();
}

static bool applyConfigBody(const String& body) {
  auto& cfg = Storage::liveConfig;
  long v = 0;
  float fv = 0.0f;
  bool bv = false;
  char sbuf[48];
  bool tzChanged = false;
  bool weatherCoordsChanged = false;

  if (jsonGetInt(body, "brightness", v)) cfg.brightness = (uint8_t)constrain(v, 0L, 255L);
  if (jsonGetInt(body, "mode", v)) {
    uint8_t newM = (uint8_t)constrain(v, 0L, (long)(MODE_COUNT - 1));
    if (newM != cfg.mode) {
      cfg.mode = newM;
      if (cfg.mode == MODE_CLOCK && !NetWeather::isWifiConnected()) {
        NetWeather::notifyWifiRequiredFailure();
      }
    }
  }
  if (jsonGetInt(body, "style", v)) {
    uint8_t cnt = getStyleCountForMode(cfg.mode);
    cfg.styles[cfg.mode] = (uint8_t)constrain(v, 0L, (long)(cnt - 1));
  }
  if (jsonGetBool(body, "loop", bv)) {
    long lm = cfg.mode;
    jsonGetInt(body, "loopMode", lm);
    uint8_t m = (uint8_t)constrain(lm, 0L, (long)(MODE_COUNT - 1));
    if (m != MODE_CUSTOM) cfg.loopStyles[m] = bv;
  }
  if (jsonGetBool(body, "randomMode", bv)) cfg.randomMode = bv;
  if (jsonGetInt(body, "artSpeed", v)) cfg.artSpeed = (uint8_t)constrain(v, 10L, 100L);
  if (jsonGetInt(body, "audioGain", v)) cfg.audioGain = (uint8_t)constrain(v, 20L, 200L);
  if (jsonGetBool(body, "clock24h", bv)) cfg.clock24h = bv;
  if (jsonGetInt(body, "gmtOffsetMin", v)) {
    int16_t newTz = (int16_t)constrain(v, -720L, 840L);
    if (newTz != cfg.gmtOffsetMin) { cfg.gmtOffsetMin = newTz; tzChanged = true; }
  }
  if (jsonGetString(body, "weatherCity", sbuf, sizeof(cfg.weatherCity))) {
    strlcpy(cfg.weatherCity, sbuf, sizeof(cfg.weatherCity));
  }
  if (jsonGetFloat(body, "weatherLat", fv)) {
    if (fabsf(fv - cfg.weatherLat) > 0.001f) { cfg.weatherLat = fv; weatherCoordsChanged = true; }
  }
  if (jsonGetFloat(body, "weatherLon", fv)) {
    if (fabsf(fv - cfg.weatherLon) > 0.001f) { cfg.weatherLon = fv; weatherCoordsChanged = true; }
  }
  if (jsonGetInt(body, "pomoWorkMin", v)) cfg.pomoWorkMin = (uint8_t)constrain(v, 1L, 120L);
  if (jsonGetInt(body, "pomoBreakSec", v)) cfg.pomoBreakSec = (uint16_t)constrain(v, 10L, 600L);
  if (jsonGetInt(body, "textSpeed", v)) cfg.textSpeed = (uint8_t)constrain(v, 10L, 100L);
  if (jsonGetInt(body, "textColor1", v)) cfg.textColor1 = (uint32_t)v & 0xFFFFFF;
  if (jsonGetInt(body, "textColor2", v)) cfg.textColor2 = (uint32_t)v & 0xFFFFFF;
  if (jsonGetInt(body, "activeTextIdx", v) && Storage::liveTextCount > 0) {
    cfg.activeTextIdx = (uint8_t)constrain(v, 0L, (long)(Storage::liveTextCount - 1));
  }
  if (jsonGetBool(body, "buzzerEnabled", bv)) cfg.buzzerEnabled = bv;
  if (jsonGetBool(body, "ditherEnabled", bv)) {
    cfg.ditherEnabled = bv;
    Matrix::setDither(cfg.ditherEnabled);
  }
  if (jsonGetBool(body, "powerOn", bv)) cfg.powerOn = bv;
  if (jsonGetBool(body, "scheduleEnabled", bv)) cfg.scheduleEnabled = bv;
  if (jsonGetInt(body, "scheduleOnMin", v)) cfg.scheduleOnMin = (uint16_t)constrain(v, 0L, 1439L);
  if (jsonGetInt(body, "scheduleOffMin", v)) cfg.scheduleOffMin = (uint16_t)constrain(v, 0L, 1439L);

  if (tzChanged) NetWeather::applyTimezone(cfg.gmtOffsetMin);
  if (weatherCoordsChanged) NetWeather::forceWeatherRefresh(cfg);

  if (jsonGetBool(body, "save", bv) && bv) {
    Storage::saveToFlash();
    Buzzer::playSuccessChime();
  }
  notifyStateChanged();
  return true;
}

static bool applyTimerAction(const char* action) {
  if (strcmp(action, "start") == 0) PomodoroMode::start(Storage::liveConfig);
  else if (strcmp(action, "pause") == 0) PomodoroMode::pause();
  else if (strcmp(action, "toggle") == 0) PomodoroMode::toggleStartPause(Storage::liveConfig);
  else if (strcmp(action, "reset") == 0) PomodoroMode::reset(Storage::liveConfig);
  else if (strcmp(action, "skip") == 0) PomodoroMode::skipPhase(Storage::liveConfig);
  else return false;
  Buzzer::playTouchTick();
  notifyStateChanged();
  return true;
}

static bool applyTouchAction(const char* action) {
  if (strcmp(action, "mode_change") == 0) handleModeChange();
  else if (strcmp(action, "mode_next") == 0) handleStyleNext();
  else if (strcmp(action, "timer_tap") == 0) handleTimerTap();
  else if (strcmp(action, "timer_reset") == 0) handleTimerReset();
  else return false;
  return true;
}

// ---------------- HTTP Route Helpers ----------------
static void sendCorsHeaders() {
  http.sendHeader("Access-Control-Allow-Origin", "*");
  http.sendHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  http.sendHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  http.sendHeader("Access-Control-Allow-Private-Network", "true");
  http.sendHeader("Access-Control-Max-Age", "86400");
}

static void sendJson(int code, const String& json) {
  sendCorsHeaders();
  http.send(code, "application/json", json);
}

static void setupHttpRoutes() {
  http.onNotFound([]() {
    if (http.method() == HTTP_OPTIONS) {
      sendCorsHeaders();
      http.send(204);
      return;
    }
    sendCorsHeaders();
    http.sendHeader("Content-Encoding", "gzip");
    http.send_P(200, "text/html", (const char*)WEB_UI_GZ, WEB_UI_GZ_LEN);
  });

  http.on("/", HTTP_GET, []() {
    sendCorsHeaders();
    http.sendHeader("Content-Encoding", "gzip");
    http.send_P(200, "text/html", (const char*)WEB_UI_GZ, WEB_UI_GZ_LEN);
  });

  http.on("/api/state", HTTP_GET, []() {
    sendJson(200, buildStateJson(false));
  });

  http.on("/api/config", HTTP_POST, []() {
    String body = http.arg("plain");
    applyConfigBody(body);
    sendJson(200, buildStateJson(false));
  });

  http.on("/api/save", HTTP_POST, []() {
    bool ok = Storage::saveToFlash();
    if (ok) Buzzer::playSuccessChime();
    notifyStateChanged();
    sendJson(ok ? 200 : 500, buildStateJson(false));
  });

  http.on("/api/revert", HTTP_POST, []() {
    Storage::revertFromSaved();
    Matrix::setDither(Storage::liveConfig.ditherEnabled);
    Buzzer::playTouchTick();
    notifyStateChanged();
    sendJson(200, buildStateJson(false));
  });

  http.on("/api/reboot", HTTP_POST, []() {
    sendJson(200, "{\"ok\":true}");
    pendingRestartAtMs = millis() + 250;
  });

  http.on("/api/reset", HTTP_POST, []() {
    bool ok = Storage::clearAllMemory();
    notifyStateChanged();
    sendJson(ok ? 200 : 500, ok ? "{\"ok\":true}" : "{\"error\":\"failed to clear memory\"}");
    if (ok) {
      pendingRestartAtMs = millis() + 250;
    }
  });

  http.on("/api/touch", HTTP_POST, []() {
    char act[24] = {0};
    if (jsonGetString(http.arg("plain"), "action", act, sizeof(act)) && applyTouchAction(act)) {
      sendJson(200, buildStateJson(false));
    } else {
      sendJson(400, "{\"error\":\"invalid touch action\"}");
    }
  });

  http.on("/api/timer", HTTP_POST, []() {
    char act[24] = {0};
    if (jsonGetString(http.arg("plain"), "action", act, sizeof(act)) && applyTimerAction(act)) {
      sendJson(200, buildStateJson(false));
    } else {
      sendJson(400, "{\"error\":\"invalid timer action\"}");
    }
  });

  http.on("/api/texts", HTTP_POST, []() {
    String body = http.arg("plain");
    char act[16] = {0};
    if (!jsonGetString(body, "action", act, sizeof(act))) {
      sendJson(400, "{\"error\":\"missing action\"}");
      return;
    }
    long idx = -1;
    jsonGetInt(body, "index", idx);
    char l1[MAX_TEXT_LEN] = {0};
    char l2[MAX_TEXT_LEN] = {0};
    jsonGetString(body, "line1", l1, sizeof(l1));
    jsonGetString(body, "line2", l2, sizeof(l2));

    if (strcmp(act, "add") == 0) {
      if (Storage::liveTextCount < MAX_TEXT_ITEMS) {
        strlcpy(Storage::liveTexts[Storage::liveTextCount].line1, l1, MAX_TEXT_LEN);
        strlcpy(Storage::liveTexts[Storage::liveTextCount].line2, l2, MAX_TEXT_LEN);
        Storage::liveConfig.activeTextIdx = Storage::liveTextCount;
        Storage::liveTextCount++;
      }
    } else if (strcmp(act, "update") == 0 && idx >= 0 && idx < Storage::liveTextCount) {
      strlcpy(Storage::liveTexts[idx].line1, l1, MAX_TEXT_LEN);
      strlcpy(Storage::liveTexts[idx].line2, l2, MAX_TEXT_LEN);
    } else if (strcmp(act, "remove") == 0 && idx >= 0 && idx < Storage::liveTextCount && Storage::liveTextCount > 1) {
      for (int i = idx; i < Storage::liveTextCount - 1; i++) {
        Storage::liveTexts[i] = Storage::liveTexts[i + 1];
      }
      Storage::liveTextCount--;
      if (Storage::liveConfig.activeTextIdx >= Storage::liveTextCount) {
        Storage::liveConfig.activeTextIdx = Storage::liveTextCount - 1;
      }
    } else if (strcmp(act, "select") == 0 && idx >= 0 && idx < Storage::liveTextCount) {
      Storage::liveConfig.activeTextIdx = (uint8_t)idx;
    }

    notifyStateChanged();
    sendJson(200, buildStateJson(false));
  });

  http.on("/api/frame", HTTP_POST, []() {
    String body = http.arg("plain");
    // Expect hex string {"hex":"RRGGBB..."} (594 hex chars)
    int hIdx = body.indexOf("\"hex\"");
    if (hIdx >= 0) {
      int q1 = body.indexOf('"', hIdx + 5);
      int q2 = (q1 >= 0) ? body.indexOf('"', q1 + 1) : -1;
      if (q1 >= 0 && q2 > q1 && (q2 - q1 - 1) >= NUM_LEDS * 6) {
        uint8_t rgb[NUM_LEDS * 3];
        const char* hex = body.c_str() + q1 + 1;
        for (int i = 0; i < NUM_LEDS * 3; i++) {
          char byteStr[3] = {hex[i * 2], hex[i * 2 + 1], 0};
          rgb[i] = (uint8_t)strtol(byteStr, nullptr, 16);
        }
        CustomMode::setFrameRGB(rgb);
        sendJson(200, "{\"ok\":true}");
        return;
      }
    }
    sendJson(400, "{\"error\":\"invalid frame\"}");
  });

  http.begin();
}

// ---------------- RFC 6455 WebSocket Handling ----------------
static void handleWsTextMsg(WsClient& slot, const String& msg) {
  char cmd[24] = {0};
  if (!jsonGetString(msg, "cmd", cmd, sizeof(cmd))) return;

  if (strcmp(cmd, "buzzer") == 0) {
    long freq = 880, ms = 60;
    jsonGetInt(msg, "freq", freq);
    jsonGetInt(msg, "ms", ms);
    if (Storage::liveConfig.buzzerEnabled) {
      Buzzer::playTone((uint16_t)constrain(freq, 80L, 6000L), (uint16_t)constrain(ms, 10L, 1000L));
    }
  } else if (strcmp(cmd, "config") == 0) {
    applyConfigBody(msg);
  } else if (strcmp(cmd, "touch") == 0) {
    char act[24] = {0};
    if (jsonGetString(msg, "action", act, sizeof(act))) applyTouchAction(act);
  } else if (strcmp(cmd, "timer") == 0) {
    char act[24] = {0};
    if (jsonGetString(msg, "action", act, sizeof(act))) applyTimerAction(act);
  }
}

static void pollWsClients() {
  // Accept new connections
  if (wsServer.hasClient()) {
    WiFiClient incoming = wsServer.available();
    bool placed = false;
    for (int i = 0; i < MAX_WS_CLIENTS; i++) {
      if (!wsClients[i].connected || !wsClients[i].client.connected()) {
        if (wsClients[i].connected) wsClients[i].client.stop();
        wsClients[i].client = incoming;
        wsClients[i].client.setNoDelay(true);
        wsClients[i].connected = true;
        wsClients[i].handshakeDone = false;
        wsClients[i].reqBuf = "";
        placed = true;
        break;
      }
    }
    if (!placed) incoming.stop();
  }

  for (int i = 0; i < MAX_WS_CLIENTS; i++) {
    WsClient& slot = wsClients[i];
    if (!slot.connected) continue;
    if (!slot.client.connected()) {
      slot.client.stop();
      slot.connected = false;
      slot.handshakeDone = false;
      continue;
    }

    if (!slot.handshakeDone) {
      while (slot.client.available()) {
        char c = (char)slot.client.read();
        slot.reqBuf += c;
        if (slot.reqBuf.endsWith("\r\n\r\n")) {
          int kIdx = slot.reqBuf.indexOf("Sec-WebSocket-Key:");
          if (kIdx < 0) kIdx = slot.reqBuf.indexOf("sec-websocket-key:");
          if (kIdx >= 0) {
            int start = kIdx + 18;
            while (start < (int)slot.reqBuf.length() && slot.reqBuf[start] == ' ') start++;
            int end = slot.reqBuf.indexOf('\r', start);
            String key = slot.reqBuf.substring(start, end);
            key.trim();
            String accept = computeWsAccept(key);
            String resp = "HTTP/1.1 101 Switching Protocols\r\n"
                          "Upgrade: websocket\r\n"
                          "Connection: Upgrade\r\n"
                          "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            slot.client.print(resp);
            slot.handshakeDone = true;
            slot.reqBuf = "";
            wsSendText(slot.client, buildStateJson(true));
          } else {
            slot.client.stop();
            slot.connected = false;
          }
          break;
        }
        if (slot.reqBuf.length() > 2048) {
          slot.client.stop();
          slot.connected = false;
          break;
        }
      }
      continue;
    }

    // Parse incoming WebSocket frames (non-blocking if >= 2 bytes available)
    while (slot.client.available() >= 2) {
      uint8_t b0 = slot.client.read();
      uint8_t b1 = slot.client.read();
      uint8_t opcode = b0 & 0x0F;
      bool masked = (b1 & 0x80) != 0;
      uint16_t len = b1 & 0x7F;
      if (len == 126) {
        uint32_t t0 = millis();
        while (slot.client.available() < 2 && (millis() - t0) < 20) {}
        if (slot.client.available() < 2) break;
        len = ((uint16_t)slot.client.read() << 8) | slot.client.read();
      } else if (len == 127) {
        slot.client.stop();
        slot.connected = false;
        break;
      }

      if (len > 1024) {
        slot.client.stop();
        slot.connected = false;
        break;
      }

      uint8_t mask[4] = {0};
      if (masked) {
        uint32_t t0 = millis();
        while (slot.client.available() < 4 && (millis() - t0) < 20) {}
        if (slot.client.available() < 4) break;
        slot.client.readBytes(mask, 4);
      }

      static uint8_t payload[1025];
      if (len > 0) {
        uint32_t t0 = millis();
        while (slot.client.available() < len && (millis() - t0) < 40) {}
        int got = slot.client.readBytes(payload, len);
        if (got < len) break;
        if (masked) {
          for (int k = 0; k < len; k++) payload[k] ^= mask[k % 4];
        }
      }
      payload[len] = 0;

      if (opcode == 0x08) { // Close
        slot.client.stop();
        slot.connected = false;
        break;
      } else if (opcode == 0x09) { // Ping -> Pong
        wsSendFrame(slot.client, 0x0A, payload, len);
      } else if (opcode == 0x02) { // Binary frame -> Custom LED pixels
        if (len == NUM_LEDS * 3 + 1 && payload[0] == 0x02) {
          CustomMode::setFrameRGB(payload + 1);
        } else if (len == NUM_LEDS * 3) {
          CustomMode::setFrameRGB(payload);
        }
      } else if (opcode == 0x01) { // Text JSON command
        handleWsTextMsg(slot, String((const char*)payload));
      }
    }
  }
}

void notifyStateChanged() {
  stateDirtyBroadcast = true;
}

void init() {
  setupHttpRoutes();
  wsServer.begin();
}

void update() {
  http.handleClient();
  pollWsClients();

  uint32_t now = millis();
  if (pendingRestartAtMs != 0 && (int32_t)(now - pendingRestartAtMs) >= 0) {
    pendingRestartAtMs = 0;
    delay(20);
    ESP.restart();
  }
  if (stateDirtyBroadcast) {
    stateDirtyBroadcast = false;
    String s = buildStateJson(true);
    for (int i = 0; i < MAX_WS_CLIENTS; i++) {
      if (wsClients[i].connected && wsClients[i].handshakeDone) {
        wsSendText(wsClients[i].client, s);
      }
    }
  }
}

} // namespace WebServerCtrl
