#pragma once

#include <Arduino.h>
#include "config.h"

namespace Buzzer {

void init();
void update(bool enabled);

void playTone(uint16_t freq, uint16_t durationMs);
void playTouchTick();
void playModeChime(uint8_t mode);
void playStyleTick();
void playWifiError();
void playPomodoroWorkDone();
void playPomodoroBreakDone();
void playSuccessChime();
void stopAll();

} // namespace Buzzer
