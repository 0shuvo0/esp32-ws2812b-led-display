#pragma once

#include <Arduino.h>
#include "config.h"

namespace PomodoroMode {

enum PomoPhase : uint8_t {
  PHASE_WORK  = 0,
  PHASE_BREAK = 1
};

struct PomoState {
  PomoPhase phase;
  bool running;
  uint32_t remainingMs;
  uint32_t totalMs;
  uint16_t completedSessions;
};

void init(const AppConfig& cfg);
void update(const AppConfig& cfg, bool& stateChangedOut);
void render(uint8_t style);

void toggleStartPause(const AppConfig& cfg);
void start(const AppConfig& cfg);
void pause();
void reset(const AppConfig& cfg);
void skipPhase(const AppConfig& cfg);

const PomoState& getState();
const char* getStyleName(uint8_t style);

} // namespace PomodoroMode
