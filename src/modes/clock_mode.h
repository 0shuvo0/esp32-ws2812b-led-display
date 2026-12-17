#pragma once

#include <Arduino.h>
#include "config.h"

namespace ClockMode {

void render(uint8_t style, const AppConfig& cfg);
const char* getStyleName(uint8_t style);

} // namespace ClockMode
