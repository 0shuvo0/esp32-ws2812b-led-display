#pragma once

#include <Arduino.h>
#include "config.h"

namespace TextMode {

void render(uint8_t style, const AppConfig& cfg, const TextItem* texts, uint8_t textCount);
const char* getStyleName(uint8_t style);

} // namespace TextMode
