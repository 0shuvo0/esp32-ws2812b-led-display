#pragma once

#include <Arduino.h>
#include "config.h"

namespace WebServerCtrl {

void init();
void update();
void notifyStateChanged();

// Exposed so physical touch pins and HTTP/WS use identical handlers
void handleModeChange();
void handleStyleNext();
void handleTimerTap();
void handleTimerReset();

} // namespace WebServerCtrl
