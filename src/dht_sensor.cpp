#include "dht_sensor.h"
#include <DHT.h>

namespace DhtSensor {

DhtData data = {false, 0.0f, 0.0f, 0};

static DHT dht(DHT_PIN, DHT22);
static uint32_t lastAttemptMs = 0;
static bool firstReadDone = false;

constexpr uint32_t DHT_INITIAL_DELAY_MS = 2500;
constexpr uint32_t DHT_READ_INTERVAL_MS = 120000; // Read once every 2 minutes

void init() {
  dht.begin();
}

void update() {
  uint32_t now = millis();
  if (!firstReadDone) {
    if (now < DHT_INITIAL_DELAY_MS) return;
    firstReadDone = true;
  } else if ((now - lastAttemptMs) < DHT_READ_INTERVAL_MS) {
    return;
  }
  lastAttemptMs = now;

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    data.valid = true;
    data.tempC = t;
    data.humidity = h;
    data.lastReadMs = now;
  }
}

} // namespace DhtSensor
