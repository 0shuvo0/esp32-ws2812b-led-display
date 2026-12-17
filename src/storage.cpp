#include "storage.h"
#include <Preferences.h>

namespace Storage {

AppConfig liveConfig;
AppConfig savedConfig;

TextItem liveTexts[MAX_TEXT_ITEMS];
uint8_t liveTextCount = 0;
TextItem savedTexts[MAX_TEXT_ITEMS];
uint8_t savedTextCount = 0;

static Preferences prefs;
static const uint32_t CONFIG_MAGIC = 0x45535032; // "ESP2"

static void setDefaultTexts() {
  liveTextCount = 3;
  strlcpy(liveTexts[0].line1, "HELLO", MAX_TEXT_LEN);
  strlcpy(liveTexts[0].line2, "WORLD", MAX_TEXT_LEN);
  strlcpy(liveTexts[1].line1, "BUILD", MAX_TEXT_LEN);
  strlcpy(liveTexts[1].line2, "CREATE", MAX_TEXT_LEN);
  strlcpy(liveTexts[2].line1, "ESP32", MAX_TEXT_LEN);
  strlcpy(liveTexts[2].line2, "MATRIX", MAX_TEXT_LEN);
  memcpy(savedTexts, liveTexts, sizeof(liveTexts));
  savedTextCount = liveTextCount;
}

static bool textsEqual() {
  if (liveTextCount != savedTextCount) return false;
  for (int i = 0; i < liveTextCount; i++) {
    if (strcmp(liveTexts[i].line1, savedTexts[i].line1) != 0) return false;
    if (strcmp(liveTexts[i].line2, savedTexts[i].line2) != 0) return false;
  }
  return true;
}

void init() {
  savedConfig = makeDefaultConfig();
  setDefaultTexts();

  if (prefs.begin("esp32disp", false)) {
    uint32_t magic = prefs.getUInt("magic", 0);
    if (magic == CONFIG_MAGIC) {
      size_t cfgLen = prefs.getBytesLength("cfg");
      if (cfgLen == sizeof(AppConfig)) {
        prefs.getBytes("cfg", &savedConfig, sizeof(AppConfig));
      }
      uint8_t tc = prefs.getUChar("tcount", 0);
      if (tc > 0 && tc <= MAX_TEXT_ITEMS) {
        size_t tLen = prefs.getBytesLength("texts");
        if (tLen == sizeof(savedTexts)) {
          prefs.getBytes("texts", savedTexts, sizeof(savedTexts));
          savedTextCount = tc;
        }
      }
    }
    prefs.end();
  }

  // Clamp & sanitize loaded config
  if (savedConfig.mode >= MODE_COUNT) savedConfig.mode = MODE_ART;
  for (int i = 0; i < MODE_COUNT; i++) {
    if (savedConfig.styles[i] >= getStyleCountForMode(i)) {
      savedConfig.styles[i] = 0;
    }
  }
  if (savedConfig.activeTextIdx >= savedTextCount) {
    savedConfig.activeTextIdx = 0;
  }

  liveConfig = savedConfig;
  memcpy(liveTexts, savedTexts, sizeof(liveTexts));
  liveTextCount = savedTextCount;

  // Boot rule from readme.md:
  // "unless it was on Pomodoro time or Custom mode then it starts in Animated art piece mode.
  //  but brightness will be same as it was before power off."
  if (liveConfig.mode == MODE_POMODORO || liveConfig.mode == MODE_CUSTOM) {
    liveConfig.mode = MODE_ART;
  }
}

bool saveToFlash() {
  if (!prefs.begin("esp32disp", false)) return false;
  prefs.putUInt("magic", CONFIG_MAGIC);
  prefs.putBytes("cfg", &liveConfig, sizeof(AppConfig));
  prefs.putUChar("tcount", liveTextCount);
  prefs.putBytes("texts", liveTexts, sizeof(liveTexts));
  prefs.end();

  savedConfig = liveConfig;
  memcpy(savedTexts, liveTexts, sizeof(liveTexts));
  savedTextCount = liveTextCount;
  return true;
}

void revertFromSaved() {
  liveConfig = savedConfig;
  memcpy(liveTexts, savedTexts, sizeof(liveTexts));
  liveTextCount = savedTextCount;
}

bool clearAllMemory() {
  bool ok = false;
  if (prefs.begin("esp32disp", false)) {
    ok = prefs.clear();
    prefs.end();
  }
  savedConfig = makeDefaultConfig();
  liveConfig = savedConfig;
  setDefaultTexts();
  return ok;
}

bool isDirty() {
  return !liveConfig.equals(savedConfig) || !textsEqual();
}

} // namespace Storage
