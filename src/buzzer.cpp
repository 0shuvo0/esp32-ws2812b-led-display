#include "buzzer.h"

namespace Buzzer {

constexpr int BUZZER_LEDC_CH = 2;
constexpr int MAX_NOTES = 10;

struct Note {
  uint16_t freq;
  uint16_t durMs;
};

static Note queue[MAX_NOTES];
static uint8_t qHead = 0;
static uint8_t qTail = 0;
static uint32_t noteEndMs = 0;
static bool playing = false;

static void silencePin() {
  ledcWriteTone(BUZZER_LEDC_CH, 0);
  ledcDetachPin(BUZZER_PIN);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, HIGH); // Low-level trigger module idle HIGH = OFF
}

static void enqueue(uint16_t freq, uint16_t durMs) {
  uint8_t next = (qTail + 1) % MAX_NOTES;
  if (next == qHead) return; // full
  queue[qTail] = {freq, durMs};
  qTail = next;
}

static void clearQueue() {
  qHead = 0;
  qTail = 0;
  playing = false;
  silencePin();
}

void init() {
  ledcSetup(BUZZER_LEDC_CH, 2000, 8);
  silencePin();
}

void update(bool enabled) {
  if (!enabled) {
    if (playing || qHead != qTail) clearQueue();
    return;
  }

  uint32_t now = millis();
  if (playing) {
    if ((int32_t)(now - noteEndMs) < 0) return;
    playing = false;
    silencePin();
  }

  if (qHead != qTail) {
    Note n = queue[qHead];
    qHead = (qHead + 1) % MAX_NOTES;
    if (n.freq > 0) {
      ledcAttachPin(BUZZER_PIN, BUZZER_LEDC_CH);
      ledcWriteTone(BUZZER_LEDC_CH, n.freq);
    } else {
      silencePin();
    }
    noteEndMs = now + n.durMs;
    playing = true;
  }
}

void playTone(uint16_t freq, uint16_t durationMs) {
  clearQueue();
  enqueue(freq, durationMs);
}

void playTouchTick() {
  clearQueue();
  enqueue(1320, 35);
}

void playStyleTick() {
  clearQueue();
  enqueue(988, 30);
  enqueue(1319, 45);
}

void playModeChime(uint8_t mode) {
  clearQueue();
  uint16_t base = 523 + (mode * 90);
  enqueue(base, 50);
  enqueue(base + 220, 70);
}

void playWifiError() {
  clearQueue();
  enqueue(440, 140);
  enqueue(0, 70);
  enqueue(330, 180);
  enqueue(0, 70);
  enqueue(262, 240);
}

void playPomodoroWorkDone() {
  clearQueue();
  enqueue(784, 110);
  enqueue(988, 110);
  enqueue(1175, 110);
  enqueue(1568, 220);
  enqueue(0, 80);
  enqueue(1568, 260);
}

void playPomodoroBreakDone() {
  clearQueue();
  enqueue(1047, 100);
  enqueue(0, 50);
  enqueue(1047, 100);
  enqueue(1319, 220);
}

void playSuccessChime() {
  clearQueue();
  enqueue(659, 60);
  enqueue(880, 90);
}

void stopAll() {
  clearQueue();
}

} // namespace Buzzer
