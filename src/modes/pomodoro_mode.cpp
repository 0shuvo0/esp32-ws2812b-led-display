#include "pomodoro_mode.h"
#include "../led_matrix.h"
#include "../buzzer.h"

namespace PomodoroMode {

static const char* STYLE_NAMES[POMODORO_STYLE_COUNT] = {
  "Pixel Hourglass",
  "Countdown Digits",
  "Perimeter Ring",
  "Zen Focus Glow"
};

static PomoState state = {PHASE_WORK, false, 25 * 60000UL, 25 * 60000UL, 0};
static uint32_t lastTickMs = 0;
static uint32_t celebrationEndMs = 0;

const char* getStyleName(uint8_t style) {
  if (style >= POMODORO_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

const PomoState& getState() {
  return state;
}

static uint32_t phaseDurationMs(PomoPhase p, const AppConfig& cfg) {
  if (p == PHASE_WORK) {
    return (uint32_t)max<uint8_t>(1, cfg.pomoWorkMin) * 60000UL;
  }
  return (uint32_t)constrain(cfg.pomoBreakSec, (uint16_t)10, (uint16_t)600) * 1000UL;
}

void init(const AppConfig& cfg) {
  state.phase = PHASE_WORK;
  state.running = false;
  state.totalMs = phaseDurationMs(PHASE_WORK, cfg);
  state.remainingMs = state.totalMs;
  state.completedSessions = 0;
  lastTickMs = millis();
}

void start(const AppConfig& cfg) {
  if (state.remainingMs == 0) {
    state.totalMs = phaseDurationMs(state.phase, cfg);
    state.remainingMs = state.totalMs;
  }
  state.running = true;
  lastTickMs = millis();
}

void pause() {
  state.running = false;
}

void toggleStartPause(const AppConfig& cfg) {
  if (state.running) pause();
  else start(cfg);
}

void reset(const AppConfig& cfg) {
  state.running = false;
  state.phase = PHASE_WORK;
  state.totalMs = phaseDurationMs(PHASE_WORK, cfg);
  state.remainingMs = state.totalMs;
  lastTickMs = millis();
}

void skipPhase(const AppConfig& cfg) {
  state.phase = (state.phase == PHASE_WORK) ? PHASE_BREAK : PHASE_WORK;
  state.totalMs = phaseDurationMs(state.phase, cfg);
  state.remainingMs = state.totalMs;
  state.running = false;
  lastTickMs = millis();
}

void update(const AppConfig& cfg, bool& stateChangedOut) {
  stateChangedOut = false;
  uint32_t now = millis();
  uint32_t dt = now - lastTickMs;
  lastTickMs = now;

  // Sync totalMs if user updated duration while idle & untouched
  uint32_t expectedTotal = phaseDurationMs(state.phase, cfg);
  if (!state.running && state.remainingMs == state.totalMs && expectedTotal != state.totalMs) {
    state.totalMs = expectedTotal;
    state.remainingMs = expectedTotal;
    stateChangedOut = true;
  }

  if (!state.running) return;

  if (dt >= state.remainingMs) {
    state.remainingMs = 0;
    celebrationEndMs = now + 2200;
    if (state.phase == PHASE_WORK) {
      state.completedSessions++;
      Buzzer::playPomodoroWorkDone();
      state.phase = PHASE_BREAK;
      state.totalMs = phaseDurationMs(PHASE_BREAK, cfg);
      state.remainingMs = state.totalMs;
      state.running = true; // Auto-start rest timer
    } else {
      Buzzer::playPomodoroBreakDone();
      state.phase = PHASE_WORK;
      state.totalMs = phaseDurationMs(PHASE_WORK, cfg);
      state.remainingMs = state.totalMs;
      state.running = false; // Wait for user to tap start for next focus block
    }
    stateChangedOut = true;
  } else {
    state.remainingMs -= dt;
  }
}

// 0. Pixel Hourglass
static void renderHourglass(float fracLeft, CRGB sandCol, CRGB glassCol, bool running, uint32_t now) {
  // Hourglass outline
  for (int x = 1; x <= 7; x++) {
    Matrix::setPixel(x, 0, glassCol);
    Matrix::setPixel(x, 10, glassCol);
  }
  const int leftWall[9]  = {1, 1, 2, 3, 4, 3, 2, 1, 1};
  const int rightWall[9] = {7, 7, 6, 5, 4, 5, 6, 7, 7};
  for (int i = 0; i < 9; i++) {
    int y = i + 1;
    Matrix::setPixel(leftWall[i], y, glassCol);
    Matrix::setPixel(rightWall[i], y, glassCol);
  }

  // Interior slots: top rows 1..4 (16 pixels), bottom rows 6..9 (16 pixels)
  int topSlots = 0, botSlots = 0;
  int topCoords[16][2], botCoords[16][2];
  for (int y = 4; y >= 1; y--) {
    int lx = leftWall[y - 1] + 1;
    int rx = rightWall[y - 1] - 1;
    for (int x = lx; x <= rx; x++) {
      topCoords[topSlots][0] = x; topCoords[topSlots][1] = y;
      topSlots++;
    }
  }
  for (int y = 9; y >= 6; y--) {
    int lx = leftWall[y - 1] + 1;
    int rx = rightWall[y - 1] - 1;
    for (int x = lx; x <= rx; x++) {
      botCoords[botSlots][0] = x; botCoords[botSlots][1] = y;
      botSlots++;
    }
  }

  int topCount = (int)roundf(fracLeft * topSlots);
  int botCount = botSlots - topCount;
  for (int i = 0; i < topCount && i < topSlots; i++) {
    Matrix::setPixel(topCoords[i][0], topCoords[i][1], sandCol);
  }
  for (int i = 0; i < botCount && i < botSlots; i++) {
    Matrix::setPixel(botCoords[i][0], botCoords[i][1], sandCol);
  }

  // Animated falling grain when running
  if (running && fracLeft > 0.01f) {
    int fallY = 5 + ((now / 180) % 2);
    Matrix::setPixel(4, fallY, CRGB(255, 255, 210));
  }
}

// 1. Countdown Digits (MM / SS)
static void renderDigits(uint32_t remMs, bool isWork, bool running, uint32_t now) {
  uint32_t totalSec = (remMs + 999) / 1000;
  int mm = (int)min<uint32_t>(99, totalSec / 60);
  int ss = (int)(totalSec % 60);
  CRGB topCol = isWork ? CRGB(255, 100, 60) : CRGB(0, 240, 170);
  CRGB botCol = isWork ? CRGB(255, 200, 50) : CRGB(80, 200, 255);
  if (!running && ((now / 450) % 2 == 0)) {
    topCol.nscale8(110);
    botCol.nscale8(110);
  }
  Matrix::drawDigit3x5(1, 0, mm / 10, topCol);
  Matrix::drawDigit3x5(5, 0, mm % 10, topCol);
  Matrix::drawDigit3x5(1, 6, ss / 10, botCol);
  Matrix::drawDigit3x5(5, 6, ss % 10, botCol);
  if (running && (totalSec % 2 == 0)) {
    Matrix::setPixel(4, 5, CRGB(255, 255, 255));
  }
}

// 3. Neon Perimeter Ring (36 outer pixels)
static void renderPerimeterRing(float fracLeft, bool isWork, bool running, uint32_t now) {
  // 36 perimeter coordinates clockwise starting top-center
  static const int8_t PERIM[36][2] = {
    {4,0},{5,0},{6,0},{7,0},{8,0},
    {8,1},{8,2},{8,3},{8,4},{8,5},{8,6},{8,7},{8,8},{8,9},{8,10},
    {7,10},{6,10},{5,10},{4,10},{3,10},{2,10},{1,10},{0,10},
    {0,9},{0,8},{0,7},{0,6},{0,5},{0,4},{0,3},{0,2},{0,1},
    {0,0},{1,0},{2,0},{3,0}
  };
  int lit = (int)roundf(fracLeft * 36.0f);
  uint8_t baseHue = isWork ? 10 : 115;
  for (int i = 0; i < 36; i++) {
    if (i < lit) {
      Matrix::setPixel(PERIM[i][0], PERIM[i][1], CHSV(baseHue + i * 3, 235, 245));
    } else {
      Matrix::setPixel(PERIM[i][0], PERIM[i][1], CRGB(12, 12, 18));
    }
  }
  uint8_t pulse = running ? (uint8_t)(80 + 130 * fabsf(sinf(now / 600.0f))) : 75;
  CRGB core = isWork ? CRGB(pulse, 30, 60) : CRGB(20, pulse, 120);
  Matrix::drawRect(3, 4, 3, 3, core, true);
}

// 4. Zen Breathing Focus (Subtle style)
static void renderZenFocus(float fracLeft, bool isWork, bool running, uint32_t now) {
  float breath = running ? (0.45f + 0.55f * sinf(now / 950.0f)) : 0.4f;
  uint8_t hue = isWork ? (uint8_t)(165 - fracLeft * 35) : 108;
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = (x - 4.0f) / 4.5f;
      float dy = (y - 5.0f) / 5.5f;
      float glow = max(0.0f, 1.0f - sqrtf(dx * dx + dy * dy) * 0.72f);
      Matrix::setPixel(x, y, CHSV(hue, 195, (uint8_t)(glow * breath * 215)));
    }
  }
}

void render(uint8_t style) {
  if (style >= POMODORO_STYLE_COUNT) style = 0;
  Matrix::clear();

  uint32_t now = millis();
  if ((int32_t)(celebrationEndMs - now) > 0) {
    uint8_t hue = (uint8_t)(now / 6);
    for (int y = 0; y < DISPLAY_HEIGHT; y++) {
      for (int x = 0; x < DISPLAY_WIDTH; x++) {
        if (((x + y + (now / 120)) % 2) == 0) {
          Matrix::setPixel(x, y, CHSV(hue + x * 18 + y * 12, 230, 240));
        }
      }
    }
    return;
  }

  float fracLeft = (state.totalMs > 0) ? ((float)state.remainingMs / (float)state.totalMs) : 0.0f;
  bool isWork = (state.phase == PHASE_WORK);
  CRGB sandCol = isWork ? CRGB(255, 155, 35) : CRGB(40, 240, 175);
  CRGB glassCol = CRGB(75, 95, 130);

  switch (style) {
    case 0: renderHourglass(fracLeft, sandCol, glassCol, state.running, now); break;
    case 1: renderDigits(state.remainingMs, isWork, state.running, now); break;
    case 2: renderPerimeterRing(fracLeft, isWork, state.running, now); break;
    case 3: renderZenFocus(fracLeft, isWork, state.running, now); break;
    default: renderHourglass(fracLeft, sandCol, glassCol, state.running, now); break;
  }
}

} // namespace PomodoroMode
