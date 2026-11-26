#include "measurement.h"
#include "config.h"
#include "telemetry.h"

static float rcROhms = 1000000.0f;
static float rcCFarads = 10e-9f;
static float rcSettleX = DEFAULT_SETTLE_X;
static float rcFdemHz = DEFAULT_FDEM_HZ;
static uint16_t rcNsamp = DEFAULT_NSAMP;

static bool capturing;
static bool ledOn;
static bool modLevel;
static unsigned long lastModUs;
static unsigned long lastSampleUs;
static uint16_t buf[SAMPLE_N];
static uint8_t tagBits[(SAMPLE_N + 7) / 8];
static uint8_t validBits[(SAMPLE_N + 7) / 8];
static uint8_t idx;

static bool manualCapturing;
static bool manualCaptureDone;
static uint8_t manualIdx;
static uint8_t manualPhase;
static uint8_t manualCount = MANUAL_SAMPLE_N;
static unsigned long manualModeStartUs;
static unsigned long lastManualSampleUs;
static uint16_t manualBuf[MANUAL_SAMPLE_MAX * 2];
static unsigned long manualId;

static inline bool bitGet(const uint8_t *bits, uint8_t i) {
  return (bits[i >> 3] >> (i & 7)) & 1;
}

static inline void maskSet(uint8_t *bits, uint8_t i, bool v) {
  if (v) bits[i >> 3] |= (uint8_t)(1 << (i & 7));
  else   bits[i >> 3] &= (uint8_t)~(1 << (i & 7));
}

static inline bool tagGet(uint8_t i) {
  return bitGet(tagBits, i);
}

static inline void tagSet(uint8_t i, bool v) {
  maskSet(tagBits, i, v);
}

static inline bool validGet(uint8_t i) {
  return bitGet(validBits, i);
}

static inline void validSet(uint8_t i, bool v) {
  maskSet(validBits, i, v);
}

static inline float currentFsetHz() {
  if (rcROhms <= 0.0f || rcCFarads <= 0.0f || rcSettleX <= 0.0f) return 0.0f;
  return 1.0f / (rcROhms * rcCFarads * rcSettleX);
}

static inline uint32_t currentSettleUs() {
  float f = currentFsetHz();
  if (f <= 0.0f) return 0;
  float us = 1000000.0f / f;
  return us > 4294967295.0f ? 4294967295UL : (uint32_t)(us + 0.5f);
}

static inline uint32_t currentSampleUs() {
  float f = currentFsetHz();
  if (f <= 0.0f || rcFdemHz <= 0.0f || rcNsamp == 0) return SAMPLE_US;
  if (f <= 2.0f * rcFdemHz) return SAMPLE_US;
  float t = (f - 2.0f * rcFdemHz) / ((float)rcNsamp * rcFdemHz * f);
  float us = t * 1000000.0f;
  if (us < 1.0f) us = 1.0f;
  return us > 4294967295.0f ? 4294967295UL : (uint32_t)(us + 0.5f);
}

static inline uint32_t currentModHalfUs() {
  if (rcFdemHz <= 0.0f) return MOD_HALF_US;
  float us = 1000000.0f / (2.0f * rcFdemHz);
  return us > 4294967295.0f ? 4294967295UL : (uint32_t)(us + 0.5f);
}

static float rawToV(uint16_t r) {
  return (float)r * VREF / 1023.0f;
}

void measurementInit() {
  pinMode(PIN_MOD, OUTPUT);
  digitalWrite(PIN_MOD, LOW);
  sys.last.valid = false;
  capturing = false;
  ledOn = false;
  manualCapturing = false;
  manualCaptureDone = false;
  idx = 0;
}

bool measurementSetLedOn(bool on) {
  if (on && measurementBusy()) return false;
  ledOn = on;
  digitalWrite(PIN_MOD, on ? HIGH : LOW);
  return true;
}

bool measurementLedOn() {
  return ledOn;
}

void measurementSetRC(float ROhms, float CFarads, float X, float FdemHz, uint16_t Nsamp) {
  rcROhms = ROhms;
  rcCFarads = CFarads;
  rcSettleX = X;
  rcFdemHz = FdemHz;
  rcNsamp = Nsamp;
  telemetrySampling(millis(), rcROhms, rcCFarads, rcSettleX, rcFdemHz, rcNsamp,
                    currentFsetHz(), (float)currentSettleUs(), (float)currentSampleUs());
}

float measurementFsetHz() {
  return currentFsetHz();
}

float measurementSettleUs() {
  return (float)currentSettleUs();
}

float measurementSampleUs() {
  return (float)currentSampleUs();
}

bool measurementSamplingValid() {
  float f = currentFsetHz();
  return f > 0.0f && f > 2.0f * rcFdemHz && rcNsamp > 0 && currentSettleUs() < currentModHalfUs();
}

void measurementSetManualCount(uint8_t count) {
  if (count < 1) count = 1;
  if (count > MANUAL_SAMPLE_MAX) count = MANUAL_SAMPLE_MAX;
  manualCount = count;
}

uint8_t measurementManualCount() {
  return manualCount;
}

void measurementStart() {
  if (manualCapturing || ledOn) return;
  idx = 0;
  for (uint8_t i = 0; i < (SAMPLE_N + 7) / 8; i++) {
    tagBits[i] = 0;
    validBits[i] = 0;
  }
  capturing = true;
  modLevel = false;
  digitalWrite(PIN_MOD, LOW);
  unsigned long now = micros();
  lastModUs = now;
  lastSampleUs = now;
  sys.captureId++;
  sys.status = ST_SAMPLING;
  telemetryCaptureStart(sys.captureId);
}

bool measurementStartManual() {
  if (capturing || manualCapturing || ledOn) return false;
  manualIdx = 0;
  manualPhase = 0;
  manualCapturing = true;
  manualId = ++sys.captureId;
  digitalWrite(PIN_MOD, HIGH);
  manualModeStartUs = micros();
  lastManualSampleUs = manualModeStartUs;
  sys.status = ST_SAMPLING;
  telemetryCaptureStart(manualId);
  return true;
}

bool measurementBusy() {
  return capturing || manualCapturing;
}

bool measurementManualBusy() {
  return manualCapturing;
}

bool measurementManualCaptureDone() {
  if (!manualCaptureDone) return false;
  manualCaptureDone = false;
  return true;
}

Reading measurementLast() {
  return sys.last;
}

void measurementCancel() {
  capturing = false;
  manualCapturing = false;
  if (!ledOn) digitalWrite(PIN_MOD, LOW);
}

static void finish() {
  if (!ledOn) digitalWrite(PIN_MOD, LOW);
  capturing = false;

  uint32_t sumOn = 0;
  uint32_t sumOff = 0;
  uint16_t nOn = 0;
  uint16_t nOff = 0;
  uint16_t maxJump = 0;
  uint8_t maxIdx = 1;

  for (uint8_t i = 0; i < SAMPLE_N; i++) {
    if (!validGet(i)) continue;
    if (tagGet(i)) { sumOn += buf[i]; nOn++; }
    else { sumOff += buf[i]; nOff++; }
    if (i > 0 && validGet(i - 1)) {
      int d = (int)buf[i] - (int)buf[i - 1];
      if (d < 0) d = -d;
      if ((uint16_t)d > maxJump) { maxJump = (uint16_t)d; maxIdx = i; }
    }
  }

  telemetryRaw(sys.captureId, buf, tagBits, validBits, currentSampleUs(), SAMPLE_N);

  if (nOn == 0 || nOff == 0) {
    sys.last.valid = false;
    sys.status = ST_IDLE;
    telemetryReading(sys.captureId);
    return;
  }

  float onV = rawToV((uint16_t)(sumOn / nOn));
  float offV = rawToV((uint16_t)(sumOff / nOff));

  sys.last.onV = onV;
  sys.last.offV = offV;
  sys.last.diffV = onV - offV;
  sys.last.transitionV = rawToV(buf[maxIdx]);
  sys.last.valid = true;
  sys.status = ST_IDLE;

  float oldMax = sys.maxDiff;
  bool hadMax = sys.maxSet;
  statePushReading(sys.last.diffV);
  if (!hadMax || sys.last.diffV > oldMax) {
    telemetryMax(millis(), sys.maxDiff);
  }

  telemetryReading(sys.captureId);
}

static void finishManual() {
  digitalWrite(PIN_MOD, LOW);
  manualCapturing = false;
  manualCaptureDone = true;
  sys.status = ST_IDLE;
  telemetryManualSample(millis(), manualId, manualBuf, manualCount);
  telemetryStatus();
}

static void manualSampleService() {
  unsigned long now = micros();
  uint32_t settle = currentSettleUs();
  uint32_t sample = currentSampleUs();

  if (manualPhase == 0 || manualPhase == 2) {
    if ((unsigned long)(now - manualModeStartUs) < settle) return;
    manualPhase++;
    lastManualSampleUs = manualModeStartUs + settle;
  }

  if ((unsigned long)(now - lastManualSampleUs) < sample) return;
  lastManualSampleUs += sample;

  manualBuf[manualIdx++] = (uint16_t)analogRead(PIN_SENS);
  if (manualPhase == 1 && manualIdx >= manualCount) {
    manualPhase = 2;
    digitalWrite(PIN_MOD, LOW);
    manualModeStartUs = now;
  }
  if (manualIdx >= manualCount * 2) finishManual();
}

void measurementService() {
  if (manualCapturing) {
    manualSampleService();
    return;
  }
  if (!capturing) return;

  unsigned long now = micros();
  uint32_t modHalf = currentModHalfUs();

  if ((unsigned long)(now - lastModUs) >= modHalf) {
    lastModUs += modHalf;
    modLevel = !modLevel;
    digitalWrite(PIN_MOD, modLevel ? HIGH : LOW);
  }

  if ((unsigned long)(now - lastSampleUs) >= currentSampleUs()) {
    lastSampleUs += currentSampleUs();
    buf[idx] = (uint16_t)analogRead(PIN_SENS);
    tagSet(idx, modLevel);
    validSet(idx, (unsigned long)(now - lastModUs) >= currentSettleUs());
    idx++;
    if (idx >= SAMPLE_N) finish();
  }
}
