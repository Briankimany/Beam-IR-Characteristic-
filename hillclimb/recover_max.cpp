#include "recover_max.h"
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "telemetry.h"

enum RecoverState {
  REC_ST_IDLE,
  REC_ST_PULSE,
  REC_ST_GAP,
  REC_ST_SAMPLE
};

enum RecoverControlState {
  REC_CTRL_UP = 0,
  REC_CTRL_DOWN = 1,
  REC_CTRL_STABLE = 2
};

static RecoverState st;
static uint16_t recoverSequence;
static uint16_t stepIndex;
static uint16_t maxSteps;
static float targetV;
static float toleranceV;
static float kp;
static float ki;
static float kd;
static float upBaseDutyPct;
static float downBaseDutyPct;
static float commandDutyPct;
static uint32_t pulsePeriodUs;
static uint32_t stepUs;
static uint16_t intervalMs;
static uint8_t stableSteps;
static uint8_t stableCount;
static uint8_t highCount;
static uint8_t lowCount;
static uint8_t filterSamples;
static float filterBuf[RECOVER_NOISE_SAMPLES_MAX];
static uint8_t filterCount;
static uint8_t filterIndex;
static float integralV;
static float prevErrorV;
static float derivativeV;
static float pTerm;
static float iTerm;
static float dTerm;
static float latestFilteredV;
static uint8_t overshootCount;
static uint8_t controlState;
static int currentDir;
static unsigned long startedMs;
static unsigned long lastPulseMs;
static unsigned long pulseStartedUs;
static unsigned long lastControlMs;
static bool stopRequested;

static float clampValue(float value, float low, float high) {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

static float clampDuty(float value) {
  return clampValue(value, 0.0f, RECOVER_DUTY_LIMIT);
}

static float baseDutyForDir(int dir) {
  return dir == SCAN_UP_DIR ? upBaseDutyPct : downBaseDutyPct;
}

static uint32_t periodForDir(int dir) {
  return dir == SCAN_UP_DIR ? RECOVER_UP_PERIOD_US : RECOVER_DOWN_PERIOD_US;
}

static uint32_t dutyToUs(float duty, uint32_t period) {
  if (duty <= 0.0f || period == 0UL) return 0UL;
  float us = (float)period * duty / RECOVER_DUTY_LIMIT;
  if (us < 1.0f) us = 1.0f;
  if (us > (float)period) us = (float)period;
  return (uint32_t)(us + 0.5f);
}

static float medianFilterV(float value) {
  filterBuf[filterIndex] = value;
  filterIndex = (filterIndex + 1) % filterSamples;
  if (filterCount < filterSamples) filterCount++;

  float sorted[RECOVER_NOISE_SAMPLES_MAX];
  for (uint8_t i = 0; i < filterCount; i++) sorted[i] = filterBuf[i];
  for (uint8_t i = 1; i < filterCount; i++) {
    float key = sorted[i];
    int8_t j = (int8_t)i - 1;
    while (j >= 0 && sorted[j] > key) {
      sorted[j + 1] = sorted[j];
      j--;
    }
    sorted[j + 1] = key;
  }
  if (filterCount % 2 == 0) return (sorted[filterCount / 2 - 1] + sorted[filterCount / 2]) * 0.5f;
  return sorted[filterCount / 2];
}

static void pulseMotor() {
  pulsePeriodUs = periodForDir(currentDir);
  stepUs = dutyToUs(commandDutyPct, pulsePeriodUs);
  pulseStartedUs = micros();
  if (stepUs == 0UL) return;
  uint8_t stage = currentDir == SCAN_UP_DIR ? STAGE_RECOVER_UP : STAGE_RECOVER_DOWN;
  motorPulse(currentDir, stepUs);
  telemetryPulse(millis(), currentDir, stepUs, stage);
}

static void finish(uint8_t reason) {
  telemetryRecoverEnd(millis(), recoverSequence, reason, stepIndex, sys.captureId,
                      filterCount ? latestFilteredV : sys.last.diffV, overshootCount);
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
  kp = RECOVER_KP_DEFAULT;
  ki = RECOVER_KI_DEFAULT;
  kd = RECOVER_KD_DEFAULT;
  upBaseDutyPct = 0.0f;
  downBaseDutyPct = 0.0f;
  commandDutyPct = 0.0f;
  pulsePeriodUs = RECOVER_UP_PERIOD_US;
  stepUs = 0UL;
  intervalMs = RECOVER_PID_INTERVAL_MS;
  stableSteps = RECOVER_STABLE_STEPS_N;
  stableCount = 0;
  highCount = 0;
  lowCount = 0;
  filterSamples = RECOVER_NOISE_SAMPLES_N;
  filterCount = 0;
  filterIndex = 0;
  integralV = 0.0f;
  prevErrorV = 0.0f;
  derivativeV = 0.0f;
  pTerm = 0.0f;
  iTerm = 0.0f;
  dTerm = 0.0f;
  latestFilteredV = 0.0f;
  overshootCount = 0;
  controlState = REC_CTRL_UP;
  currentDir = SCAN_UP_DIR;
  startedMs = 0;
  lastPulseMs = 0;
  pulseStartedUs = 0;
  lastControlMs = 0;
  stopRequested = false;
}

bool recoverStart(float targetMv, float kpValue, float upDutyValue, float downDutyValue,
                  float tolMv, uint16_t steps, uint8_t samples, float kiValue, float kdValue,
                  uint16_t intervalValue, uint8_t stableValue) {
  if (st != REC_ST_IDLE || motorBusy() || measurementBusy()) return false;
  if (sys.status != ST_IDLE && sys.status != ST_DONE) return false;
  if (targetMv <= 0.0f || steps == 0) return false;
  if (kpValue < 0.0f || kiValue < 0.0f || kdValue < 0.0f) return false;
  if (upDutyValue < 0.0f || upDutyValue > RECOVER_DUTY_LIMIT) return false;
  if (downDutyValue < 0.0f || downDutyValue > RECOVER_DUTY_LIMIT) return false;
  if (tolMv < 0.0f) return false;
  if (samples < 1 || samples > RECOVER_NOISE_SAMPLES_MAX) return false;
  if (stableValue < 1 || stableValue > RECOVER_NOISE_SAMPLES_MAX) return false;

  measurementSetLedOn(false);
  recoverSequence++;
  targetV = targetMv / 1000.0f;
  toleranceV = tolMv > 0.0f ? tolMv / 1000.0f : 0.005f;
  kp = kpValue;
  ki = kiValue;
  kd = kdValue;
  upBaseDutyPct = upDutyValue;
  downBaseDutyPct = downDutyValue;
  currentDir = SCAN_UP_DIR;
  pulsePeriodUs = periodForDir(currentDir);
  commandDutyPct = baseDutyForDir(currentDir);
  stepUs = dutyToUs(commandDutyPct, pulsePeriodUs);
  intervalMs = intervalValue;
  stableSteps = stableValue;
  maxSteps = steps;
  filterSamples = samples;
  stepIndex = 0;
  stableCount = 0;
  highCount = 0;
  lowCount = 0;
  filterCount = 0;
  filterIndex = 0;
  integralV = 0.0f;
  prevErrorV = 0.0f;
  derivativeV = 0.0f;
  pTerm = 0.0f;
  iTerm = 0.0f;
  dTerm = 0.0f;
  latestFilteredV = 0.0f;
  overshootCount = 0;
  controlState = REC_CTRL_UP;
  startedMs = millis();
  lastPulseMs = startedMs;
  pulseStartedUs = startedMs;
  lastControlMs = startedMs;
  stopRequested = false;
  st = REC_ST_PULSE;
  sys.status = ST_RECOVERING;
  telemetryRecoverStart(startedMs, recoverSequence, targetMv, kp, upBaseDutyPct,
                        downBaseDutyPct, toleranceV * 1000.0f, maxSteps, filterSamples,
                        ki, kd, intervalMs, stableSteps);
  telemetryStatus();
  if (kp == 0.0f && ki == 0.0f && kd == 0.0f) finish(RECOVER_NO_GAINS);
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

static void updateController(float measuredV, unsigned long now) {
  unsigned long elapsed = now - lastControlMs;
  float dt = (float)elapsed / 1000.0f;
  if (dt < 0.001f) dt = (float)intervalMs / 1000.0f;
  if (dt < 0.001f) dt = 0.001f;
  if (dt > 1.0f) dt = 1.0f;
  lastControlMs = now;

  float error = targetV - measuredV;
  if (stepIndex > 1) {
    float rawDerivative = (error - prevErrorV) / dt;
    float alpha = dt / (RECOVER_DERIVATIVE_TAU_S + dt);
    derivativeV += alpha * (rawDerivative - derivativeV);
  } else derivativeV = 0.0f;
  prevErrorV = error;

  pTerm = kp * error;
  dTerm = kd * derivativeV;
  float candidateIntegral = clampValue(integralV + error * dt, -RECOVER_INTEGRAL_LIMIT, RECOVER_INTEGRAL_LIMIT);
  float candidateCorrection = pTerm + ki * candidateIntegral + dTerm;
  bool saturatedHigh = candidateCorrection > RECOVER_DUTY_LIMIT && error > 0.0f;
  bool saturatedLow = candidateCorrection < -RECOVER_DUTY_LIMIT && error < 0.0f;
  if (!saturatedHigh && !saturatedLow) integralV = candidateIntegral;
  iTerm = ki * integralV;

  float control = clampValue(pTerm + iTerm + dTerm, -RECOVER_DUTY_LIMIT, RECOVER_DUTY_LIMIT);
  float directionCorrection = currentDir == SCAN_UP_DIR ? control : -control;
  float targetDuty = clampDuty(baseDutyForDir(currentDir) + directionCorrection);
  float alpha = dt / (RECOVER_DUTY_SMOOTH_S + dt);
  commandDutyPct += alpha * (targetDuty - commandDutyPct);
  commandDutyPct = clampDuty(commandDutyPct);
}

void recoverService() {
  switch (st) {
    case REC_ST_IDLE:
      return;

    case REC_ST_PULSE:
      if (!motorBusy() && (millis() - lastPulseMs) >= intervalMs) {
        pulseMotor();
        lastPulseMs = millis();
        st = REC_ST_GAP;
      }
      break;

    case REC_ST_GAP:
      if (!motorBusy() && (uint32_t)(micros() - pulseStartedUs) >= pulsePeriodUs) {
        measurementStart();
        st = REC_ST_SAMPLE;
      }
      break;

    case REC_ST_SAMPLE:
      if (!measurementBusy()) {
        unsigned long now = millis();
        unsigned long captureId = sys.captureId;
        stepIndex++;

        if (sys.last.valid) {
          latestFilteredV = medianFilterV(sys.last.diffV);
          updateController(latestFilteredV, now);
          float error = targetV - latestFilteredV;
          if (fabs(error) <= toleranceV) {
            stableCount++;
            highCount = 0;
            lowCount = 0;
            controlState = REC_CTRL_STABLE;
          } else {
            stableCount = 0;
            highCount = latestFilteredV > targetV + toleranceV ? highCount + 1 : 0;
            lowCount = latestFilteredV < targetV - toleranceV ? lowCount + 1 : 0;
            controlState = currentDir == SCAN_UP_DIR ? REC_CTRL_UP : REC_CTRL_DOWN;
          }
        } else {
          highCount = 0;
          lowCount = 0;
          stableCount = 0;
          controlState = currentDir == SCAN_UP_DIR ? REC_CTRL_UP : REC_CTRL_DOWN;
        }

        long diffMv = (long)(sys.last.diffV * 1000.0f);
        long filteredMv = (long)(latestFilteredV * 1000.0f);
        long errorMv = (long)((targetV - latestFilteredV) * 1000.0f);
        telemetryRecoverStep(now, recoverSequence, stepIndex, currentDir, pulsePeriodUs,
                             stepUs, captureId, diffMv, errorMv, overshootCount,
                             filteredMv, (long)(pTerm + (pTerm >= 0.0f ? 0.5f : -0.5f)),
                             (long)(iTerm + (iTerm >= 0.0f ? 0.5f : -0.5f)),
                             (long)(dTerm + (dTerm >= 0.0f ? 0.5f : -0.5f)),
                             (long)(commandDutyPct + 0.5f), stableCount, controlState);

        if (stopRequested) finish(RECOVER_STOPPED);
        else if (stableCount >= stableSteps) finish(RECOVER_TARGET);
        else if (stepIndex >= maxSteps) finish(RECOVER_MAX_STEPS);
        else if ((unsigned long)(now - startedMs) >= 120000UL) finish(RECOVER_TIMEOUT);
        else if (highCount >= stableSteps && currentDir == SCAN_UP_DIR) {
          currentDir = SCAN_DOWN_DIR;
          overshootCount++;
          highCount = 0;
          lowCount = 0;
          stableCount = 0;
          integralV = 0.0f;
          derivativeV = 0.0f;
          prevErrorV = targetV - latestFilteredV;
          pTerm = 0.0f;
          iTerm = 0.0f;
          dTerm = 0.0f;
          commandDutyPct = baseDutyForDir(currentDir);
          lastControlMs = now;
          controlState = REC_CTRL_DOWN;
          st = REC_ST_PULSE;
        } else if (lowCount >= stableSteps && currentDir == SCAN_DOWN_DIR) {
          currentDir = SCAN_UP_DIR;
          overshootCount++;
          highCount = 0;
          lowCount = 0;
          stableCount = 0;
          integralV = 0.0f;
          derivativeV = 0.0f;
          prevErrorV = targetV - latestFilteredV;
          pTerm = 0.0f;
          iTerm = 0.0f;
          dTerm = 0.0f;
          commandDutyPct = baseDutyForDir(currentDir);
          lastControlMs = now;
          controlState = REC_CTRL_UP;
          st = REC_ST_PULSE;
        } else st = REC_ST_PULSE;
      }
      break;
  }
}
