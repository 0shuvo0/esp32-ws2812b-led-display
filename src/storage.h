#pragma once

#include <Arduino.h>
#include "config.h"

namespace Storage {

extern AppConfig liveConfig;
extern AppConfig savedConfig;

extern TextItem liveTexts[MAX_TEXT_ITEMS];
extern uint8_t liveTextCount;
extern TextItem savedTexts[MAX_TEXT_ITEMS];
extern uint8_t savedTextCount;

void init();
bool saveToFlash();
void revertFromSaved();
bool clearAllMemory();
bool isDirty();

} // namespace Storage
