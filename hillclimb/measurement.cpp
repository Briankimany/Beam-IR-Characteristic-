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
  idx = 0;
}

bool measurementBusy() {
  return capturing;
}

Reading measurementLast() {
  return sys.last;
}

void measurementStart() {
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

void measurementCancel() {
  capturing = false;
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

void measurementService() {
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
