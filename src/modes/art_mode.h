#pragma once

#include <Arduino.h>
#include "config.h"

namespace ArtMode {

void reset();
void render(uint8_t style, uint8_t speed);
const char* getStyleName(uint8_t style);

} // namespace ArtMode
