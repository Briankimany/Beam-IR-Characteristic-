#include "measurement.h"
#include "config.h"
#include "telemetry.h"

static bool capturing;
static bool modLevel;
static unsigned long lastModUs;
static unsigned long lastSampleUs;
static uint16_t buf[SAMPLE_N];
static uint8_t tagBits[(SAMPLE_N + 7) / 8];
static uint8_t idx;

static bool manualCapturing;
static bool manualCaptureDone;
static uint8_t manualIdx;
static uint8_t manualPhase;
static unsigned long lastManualSampleUs;
static uint16_t manualBuf[MANUAL_SAMPLE_N * 2];
static unsigned long manualId;

static inline bool tagGet(uint8_t i) {
  return (tagBits[i >> 3] >> (i & 7)) & 1;
}

static inline void tagSet(uint8_t i, bool v) {
  if (v) tagBits[i >> 3] |= (uint8_t)(1 << (i & 7));
  else   tagBits[i >> 3] &= (uint8_t)~(1 << (i & 7));
}

static float rawToV(uint16_t r) {
  return (float)r * VREF / 1023.0f;
}

void measurementInit() {
  pinMode(PIN_MOD, OUTPUT);
  digitalWrite(PIN_MOD, LOW);
  sys.last.valid = false;
  capturing = false;
  manualCapturing = false;
  manualCaptureDone = false;
  idx = 0;
}

void measurementStart() {
  if (manualCapturing) return;
  idx = 0;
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
  if (capturing || manualCapturing) return false;
  manualIdx = 0;
  manualPhase = 0;
  manualCapturing = true;
  manualId = ++sys.captureId;
  digitalWrite(PIN_MOD, HIGH);
  lastManualSampleUs = micros();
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
  digitalWrite(PIN_MOD, LOW);
}

static void finish() {
  digitalWrite(PIN_MOD, LOW);
  capturing = false;

  uint32_t sumOn = 0;
  uint32_t sumOff = 0;
  uint16_t nOn = 0;
  uint16_t nOff = 0;
  uint16_t maxJump = 0;
  uint8_t maxIdx = 1;

  for (uint8_t i = 0; i < SAMPLE_N; i++) {
    if (tagGet(i)) { sumOn += buf[i]; nOn++; }
    else { sumOff += buf[i]; nOff++; }
    if (i > 0) {
      int d = (int)buf[i] - (int)buf[i - 1];
      if (d < 0) d = -d;
      if ((uint16_t)d > maxJump) { maxJump = (uint16_t)d; maxIdx = i; }
    }
  }

  telemetryRaw(sys.captureId, buf, tagBits, SAMPLE_N);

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
  telemetryManualSample(millis(), manualId, manualBuf);
  telemetryStatus();
}

static void manualSampleService() {
  unsigned long now = micros();
  if ((unsigned long)(now - lastManualSampleUs) < SAMPLE_US) return;
  lastManualSampleUs = now;

  manualBuf[manualIdx++] = (uint16_t)analogRead(PIN_SENS);
  if (manualPhase == 0 && manualIdx >= MANUAL_SAMPLE_N) {
    manualPhase = 1;
    digitalWrite(PIN_MOD, LOW);
  }
  if (manualIdx >= MANUAL_SAMPLE_N * 2) finishManual();
}

void measurementService() {
  if (manualCapturing) {
    manualSampleService();
    return;
  }
  if (!capturing) return;

  unsigned long now = micros();

  if ((unsigned long)(now - lastModUs) >= MOD_HALF_US) {
    lastModUs += MOD_HALF_US;
    modLevel = !modLevel;
    digitalWrite(PIN_MOD, modLevel ? HIGH : LOW);
  }

  if ((unsigned long)(now - lastSampleUs) >= SAMPLE_US) {
    lastSampleUs += SAMPLE_US;
    buf[idx] = (uint16_t)analogRead(PIN_SENS);
    tagSet(idx, modLevel);
    idx++;
    if (idx >= SAMPLE_N) finish();
  }
}
