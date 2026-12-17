#pragma once

#include <Arduino.h>
#include "config.h"

namespace AudioMode {

void init();
void render(uint8_t style, uint8_t gain);
const char* getStyleName(uint8_t style);

} // namespace AudioMode
