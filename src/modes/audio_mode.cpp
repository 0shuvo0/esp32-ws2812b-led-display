#include "audio_mode.h"
#include "../led_matrix.h"
#include <arduinoFFT.h>

namespace AudioMode {

static const char* STYLE_NAMES[AUDIO_STYLE_COUNT] = {
  "Neon Spectrum",
  "Sonic Plasma",
  "Audio Lava",
  "Pulse Nebula"
};

constexpr uint16_t SAMPLES = 64;
constexpr float SAMPLING_FREQ = 10000.0f; // 100us per sample -> 6.4ms burst

static float vReal[SAMPLES];
static float vImag[SAMPLES];
static ArduinoFFT<float> FFT(vReal, vImag, SAMPLES, SAMPLING_FREQ);

static float bands[DISPLAY_WIDTH];
static float peaks[DISPLAY_WIDTH];
static float noiseFloor[DISPLAY_WIDTH];
static float agcScale = 1.0f;
static float smoothVol = 0.0f;
static float smoothBass = 0.0f;
static float artPhase = 0.0f;

// Map 9 columns across FFT bins 1..30 logarithmically
static const uint8_t BIN_START[DISPLAY_WIDTH] = {1, 2, 3, 4, 6, 9, 13, 18, 24};
static const uint8_t BIN_END[DISPLAY_WIDTH]   = {1, 2, 3, 5, 8, 12, 17, 23, 30};
// Center-peaked layout: strongest bass in middle (x=4), higher freqs fan out
static const uint8_t COL_TO_BAND[DISPLAY_WIDTH] = {7, 5, 3, 1, 0, 2, 4, 6, 8};

const char* getStyleName(uint8_t style) {
  if (style >= AUDIO_STYLE_COUNT) return STYLE_NAMES[0];
  return STYLE_NAMES[style];
}

void init() {
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  for (int i = 0; i < DISPLAY_WIDTH; i++) {
    bands[i] = 0.0f;
    peaks[i] = 0.0f;
    noiseFloor[i] = 250.0f;
  }
}

static void sampleAndAnalyze(uint8_t gain) {
  uint32_t samplePeriodUs = (uint32_t)(1000000.0f / SAMPLING_FREQ);
  for (uint16_t i = 0; i < SAMPLES; i++) {
    uint32_t t0 = micros();
    int raw = analogRead(MIC_PIN);
    vReal[i] = (float)raw;
    vImag[i] = 0.0f;
    while ((micros() - t0) < samplePeriodUs) {}
  }

  FFT.dcRemoval();
  FFT.windowing(FFTWindow::Hamming, FFTDirection::Forward);
  FFT.compute(FFTDirection::Forward);
  FFT.complexToMagnitude();

  float maxFrame = 1.0f;
  float rawBands[DISPLAY_WIDTH];
  for (int b = 0; b < DISPLAY_WIDTH; b++) {
    float sum = 0.0f;
    int cnt = 0;
    for (int k = BIN_START[b]; k <= BIN_END[b]; k++) {
      sum += vReal[k];
      cnt++;
    }
    float avg = (cnt > 0) ? (sum / cnt) : 0.0f;
    // Adaptive noise floor tracking
    if (avg < noiseFloor[b]) {
      noiseFloor[b] = noiseFloor[b] * 0.85f + avg * 0.15f;
    } else {
      noiseFloor[b] = noiseFloor[b] * 0.996f + avg * 0.004f;
    }
    float clean = max(0.0f, avg - noiseFloor[b] * 1.15f - 120.0f);
    rawBands[b] = clean;
    if (clean > maxFrame) maxFrame = clean;
  }

  // Smooth auto-gain control
  float targetAgc = 1.0f / max(600.0f, maxFrame);
  agcScale = agcScale * 0.97f + targetAgc * 0.03f;
  float gainMul = (gain / 100.0f) * agcScale * 1.45f;

  float totalVol = 0.0f;
  for (int b = 0; b < DISPLAY_WIDTH; b++) {
    // Slight high-frequency tilt compensation so outer bands stay lively
    float tilt = 1.0f + b * 0.12f;
    float target = constrain(rawBands[b] * gainMul * tilt, 0.0f, 1.0f);
    // Silky attack & decay smoothing
    if (target > bands[b]) {
      bands[b] = bands[b] * 0.78f + target * 0.22f;
    } else {
      bands[b] = bands[b] * 0.93f + target * 0.07f;
    }
    if (bands[b] >= peaks[b]) {
      peaks[b] = bands[b];
    } else {
      peaks[b] = max(0.0f, peaks[b] - 0.006f);
    }
    totalVol += bands[b];
  }
  totalVol /= DISPLAY_WIDTH;
  float bassVol = (bands[0] + bands[1]) * 0.5f;
  smoothVol = smoothVol * 0.88f + totalVol * 0.12f;
  smoothBass = smoothBass * 0.86f + bassVol * 0.14f;
  artPhase += 0.025f + smoothVol * 0.085f;
}

// 0. Smooth Center-Peaked Neon Spectrum with anti-aliased tips
static void vizSpectrum(uint32_t now) {
  Matrix::clear();
  uint8_t baseHue = (uint8_t)(now / 55);
  for (int x = 0; x < DISPLAY_WIDTH; x++) {
    uint8_t b = COL_TO_BAND[x];
    float exactH = bands[b] * DISPLAY_HEIGHT;
    int fullH = (int)exactH;
    float frac = exactH - fullH;

    for (int i = 0; i < fullH && i < DISPLAY_HEIGHT; i++) {
      int y = DISPLAY_HEIGHT - 1 - i;
      uint8_t hue = baseHue + x * 16 + i * 10;
      Matrix::setPixel(x, y, CHSV(hue, 238, 255));
    }
    // Anti-aliased top pixel eliminates 1-LED snapping jitter
    if (fullH < DISPLAY_HEIGHT && frac > 0.05f) {
      int y = DISPLAY_HEIGHT - 1 - fullH;
      uint8_t hue = baseHue + x * 16 + fullH * 10;
      Matrix::setPixel(x, y, CHSV(hue, 238, (uint8_t)(frac * 255)));
    }
    if (peaks[b] > 0.08f) {
      int py = constrain(DISPLAY_HEIGHT - 1 - (int)roundf(peaks[b] * (DISPLAY_HEIGHT - 1)), 0, DISPLAY_HEIGHT - 1);
      Matrix::setPixel(x, py, CRGB(235, 245, 255));
    }
  }
}

// 1. Sonic Plasma (Full-matrix art that flows & swells with music)
static void vizSonicPlasma() {
  float t = artPhase;
  float boost = 0.45f + smoothVol * 0.55f;
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float v = sinf(x * 0.58f + t * 1.3f)
              + sinf(y * 0.48f - t * 1.0f)
              + sinf(sqrtf((x - 4.0f) * (x - 4.0f) + (y - 5.0f) * (y - 5.0f)) * (0.85f + smoothBass * 0.45f) - t * 1.7f);
      uint8_t hue = (uint8_t)((v + 3.0f) * 38.0f + t * 28.0f + smoothBass * 45.0f);
      uint8_t val = (uint8_t)constrain((int)((135 + 115 * sinf(v * 0.9f)) * boost), 45, 255);
      Matrix::setPixel(x, y, CHSV(hue, 235, val));
    }
  }
}

// 2. Audio Lava (Organic metaballs expanding & glowing with volume)
static void vizAudioLava() {
  float t = artPhase * 0.75f;
  float radiusScale = 1.6f + smoothBass * 1.8f + smoothVol * 1.0f;
  float bx[3] = {
    4.0f + 2.7f * sinf(t * 0.8f),
    4.0f + 2.9f * cosf(t * 0.65f + 1.8f),
    4.0f + 2.4f * sinf(t * 1.05f + 3.4f)
  };
  float by[3] = {
    5.0f + 4.1f * cosf(t * 0.55f),
    5.0f + 3.9f * sinf(t * 0.75f + 1.1f),
    5.0f + 3.7f * cosf(t * 0.90f + 2.5f)
  };
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float field = 0.0f;
      for (int i = 0; i < 3; i++) {
        float dx = x - bx[i];
        float dy = y - by[i];
        field += radiusScale / (dx * dx + dy * dy + 0.7f);
      }
      uint8_t bri = (uint8_t)constrain((int)((field - 0.45f) * 195.0f), 32, 255);
      uint8_t hue = (uint8_t)(195 + field * 28.0f + t * 18.0f + smoothVol * 40.0f);
      Matrix::setPixel(x, y, CHSV(hue, 235, bri));
    }
  }
}

// 3. Pulse Nebula (Swirling cosmic aurora breathing with sound)
static void vizPulseNebula() {
  float t = artPhase;
  for (int y = 0; y < DISPLAY_HEIGHT; y++) {
    for (int x = 0; x < DISPLAY_WIDTH; x++) {
      float dx = x - 4.0f;
      float dy = y - 5.0f;
      float r = sqrtf(dx * dx + dy * dy);
      float ang = atan2f(dy, dx);
      float swirl = 0.5f + 0.5f * sinf(ang * 3.0f + r * 1.25f - t * 2.2f);
      float wave = 0.5f + 0.5f * cosf(r * 1.3f - t * (1.8f + smoothBass * 1.5f));
      float glow = (swirl * 0.55f + wave * 0.45f) * (0.42f + smoothVol * 0.58f + smoothBass * 0.25f);
      uint8_t hue = (uint8_t)(128 + r * 22.0f + swirl * 48.0f - t * 24.0f);
      uint8_t val = (uint8_t)constrain((int)(glow * 255.0f), 38, 255);
      Matrix::setPixel(x, y, CHSV(hue, 225, val));
    }
  }
}

void render(uint8_t style, uint8_t gain) {
  if (style >= AUDIO_STYLE_COUNT) style = 0;
  sampleAndAnalyze(gain);
  uint32_t now = millis();

  switch (style) {
    case 0: vizSpectrum(now); break;
    case 1: vizSonicPlasma(); break;
    case 2: vizAudioLava(); break;
    case 3: vizPulseNebula(); break;
    default: vizSpectrum(now); break;
  }
}

} // namespace AudioMode
