#include "recover_max.h"
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "telemetry.h"

enum RecoverState {
  REC_ST_IDLE,
  REC_ST_PULSE,
  REC_ST_WAIT,
  REC_ST_SAMPLE
};

static RecoverState st;
static uint16_t recoverSequence;
static uint16_t stepIndex;
static uint16_t maxSteps;
static float targetV;
static float toleranceV;
static float gain;
static uint32_t baseUs;
static uint32_t stepUs;
static float bestV;
static float prevDiffV;
static bool hasSample;
static uint8_t downTrendCount;
static uint8_t noiseSamples;
static uint16_t overshootCount;
static int currentDir;
static uint32_t climbUs;
static uint32_t descentUs;
static unsigned long startedMs;
static bool stopRequested;

static uint32_t clampUs(float value) {
  if (value < (float)CLIMB_MIN_US) return CLIMB_MIN_US;
  if (value > (float)SEEK_MAX_US) return SEEK_MAX_US;
  return (uint32_t)(value + 0.5f);
}

static void pulseMotor() {
  uint8_t stage = currentDir == SCAN_UP_DIR ? STAGE_RECOVER_UP : STAGE_RECOVER_DOWN;
  motorPulse(currentDir, stepUs);
  telemetryPulse(millis(), currentDir, stepUs, stage);
}

static void finish(uint8_t reason) {
  telemetryRecoverEnd(millis(), recoverSequence, reason, stepIndex, sys.captureId, sys.last.diffV, overshootCount);
  motorStop();
  measurementCancel();
  st = REC_ST_IDLE;
  sys.status = ST_IDLE;
  telemetryStatus();
}

void recoverInit() {
  st = REC_ST_IDLE;
  recoverSequence = 0;
  stepIndex = 0;
  maxSteps = 0;
  targetV = 0.0f;
  toleranceV = 0.0f;
  gain = 1.0f;
  baseUs = 0;
  stepUs = 0;
  bestV = -1.0f;
  prevDiffV = 0.0f;
  hasSample = false;
  downTrendCount = 0;
  noiseSamples = RECOVER_NOISE_SAMPLES_N;
  overshootCount = 0;
  currentDir = SCAN_UP_DIR;
  climbUs = 0;
  descentUs = 0;
  startedMs = 0;
  stopRequested = false;
}

bool recoverStart(float targetMv, float gainValue, uint32_t pulseUs, float tolMv, uint16_t steps, uint8_t samples) {
  if (st != REC_ST_IDLE || motorBusy() || measurementBusy() || measurementLedOn()) return false;
  if (sys.status != ST_IDLE && sys.status != ST_DONE) return false;
  if (targetMv <= 0.0f || gainValue <= 0.0f || steps == 0) return false;
  if (samples < 1 || samples > RECOVER_NOISE_SAMPLES_MAX) return false;

  measurementSetLedOn(false);
  recoverSequence++;
  targetV = targetMv / 1000.0f;
  toleranceV = tolMv > 0.0f ? tolMv / 1000.0f : 0.005f;
  gain = gainValue;
  baseUs = clampUs((float)pulseUs);
  climbUs = clampUs((float)baseUs * gain);
  descentUs = clampUs((float)climbUs / RECOVER_DESCENT_DIVISOR);
  stepUs = climbUs;
  stepIndex = 0;
  maxSteps = steps;
  noiseSamples = samples;
  bestV = -1.0f;
  prevDiffV = 0.0f;
  hasSample = false;
  downTrendCount = 0;
  overshootCount = 0;
  currentDir = SCAN_UP_DIR;
  startedMs = millis();
  stopRequested = false;
  st = REC_ST_PULSE;
  sys.status = ST_RECOVERING;
  telemetryRecoverStart(startedMs, recoverSequence, targetMv, gain, baseUs, toleranceV * 1000.0f, maxSteps, noiseSamples);
  telemetryStatus();
  return true;
}

bool recoverStop() {
  if (st == REC_ST_IDLE) return false;
  stopRequested = true;
  return true;
}

void recoverAbort() {
  if (st == REC_ST_IDLE) return;
  finish(RECOVER_STOPPED);
}

bool recoverActive() {
  return st != REC_ST_IDLE;
}

uint16_t recoverId() {
  return recoverSequence;
}

uint16_t recoverStepCount() {
  return stepIndex;
}

uint32_t recoverPulseUs() {
  return stepUs;
}

void recoverService() {
  switch (st) {
    case REC_ST_IDLE:
      return;

    case REC_ST_PULSE:
      if (!motorBusy()) {
        if (currentDir == SCAN_UP_DIR) {
          climbUs = clampUs((float)baseUs * gain);
          stepUs = climbUs;
        } else {
          descentUs = climbUs > 0 ? clampUs((float)climbUs / RECOVER_DESCENT_DIVISOR) : descentUs;
          stepUs = descentUs;
        }
        pulseMotor();
        st = REC_ST_WAIT;
      }
      break;

    case REC_ST_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = REC_ST_SAMPLE;
      }
      break;

    case REC_ST_SAMPLE:
      if (!measurementBusy()) {
        unsigned long captureId = sys.captureId;
        long diffMv = (long)(sys.last.diffV * 1000.0f);
        long errorMv = (long)((targetV - sys.last.diffV) * 1000.0f);
        stepIndex++;
        telemetryRecoverStep(millis(), recoverSequence, stepIndex, currentDir, stepUs,
                             captureId, diffMv, errorMv, overshootCount);

        if (sys.last.valid) {
          if (sys.last.diffV > bestV) bestV = sys.last.diffV;
          if (hasSample && sys.last.diffV < prevDiffV) downTrendCount++;
          else downTrendCount = 0;
          prevDiffV = sys.last.diffV;
          hasSample = true;
        } else {
          downTrendCount = 0;
          hasSample = false;
        }

        if (stopRequested) finish(RECOVER_STOPPED);
        else if (sys.last.valid && sys.last.diffV >= targetV - toleranceV) finish(RECOVER_TARGET);
        else if (stepIndex >= maxSteps) finish(RECOVER_MAX_STEPS);
        else if ((unsigned long)(millis() - startedMs) >= 120000UL) finish(RECOVER_TIMEOUT);
        else if (downTrendCount >= noiseSamples) {
          bool wasUp = currentDir == SCAN_UP_DIR;
          currentDir = wasUp ? SCAN_DOWN_DIR : SCAN_UP_DIR;
          if (wasUp) overshootCount++;
          downTrendCount = 0;
          hasSample = false;
          if (currentDir == SCAN_DOWN_DIR) {
            descentUs = climbUs > 0 ? clampUs((float)climbUs / RECOVER_DESCENT_DIVISOR) : descentUs;
            stepUs = descentUs;
          } else {
            stepUs = climbUs;
          }
          st = REC_ST_PULSE;
        } else st = REC_ST_PULSE;
      }
      break;
  }
}
