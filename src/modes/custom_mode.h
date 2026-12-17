#pragma once

#include <Arduino.h>
#include "config.h"

namespace CustomMode {

void setFrameRGB(const uint8_t* rgb297);
bool hasActiveStream();
void render(uint8_t style, const AppConfig& cfg);
const char* getStyleName(uint8_t style);

} // namespace CustomMode
