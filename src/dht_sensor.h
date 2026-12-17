#pragma once

#include <Arduino.h>
#include "config.h"

namespace DhtSensor {

struct DhtData {
  bool valid;
  float tempC;
  float humidity;
  uint32_t lastReadMs;
};

extern DhtData data;

void init();
void update();

} // namespace DhtSensor
