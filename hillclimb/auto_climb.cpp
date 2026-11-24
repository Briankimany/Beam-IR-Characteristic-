#include "auto_climb.h"
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "telemetry.h"

enum ACState {
  AC_IDLE,
  AC_ORIGIN_SAMPLE,
  AC_FWD_PULSE,
  AC_FWD_WAIT,
  AC_FWD_SAMPLE,
  AC_RETURN,
  AC_REV_PULSE,
  AC_REV_WAIT,
  AC_REV_SAMPLE,
  AC_DECIDE,
  AC_CLIMB_PULSE,
  AC_CLIMB_WAIT,
  AC_CLIMB_SAMPLE,
  AC_RETURN_BEST,
  AC_RETURN_BEST_WAIT,
  AC_DONE
};

static ACState st;
static int seekDir;
static float fwd[3];
static float rev[3];
static int seekIdx;
static int returnCount;
static float prevDiff;
static int stall;
static int descentCount;
static unsigned int pulse;
static int climbDir;
static int32_t positionUs;
static int32_t bestPositionUs;
static float bestRunDiff;
static float smoothBuf[CLIMB_SMOOTH_N];
static uint8_t smoothCount;

static void finishAuto(uint8_t reason) {
  sys.status = ST_DONE;
  telemetryDone(millis(), reason);
  telemetryStatus();
  st = AC_DONE;
}

static void resetSmoothing() {
  for (uint8_t i = 0; i < CLIMB_SMOOTH_N; i++) smoothBuf[i] = 0.0f;
  smoothCount = 0;
}

static float currentSmooth() {
  if (smoothCount == 0) return 0.0f;
  if (smoothCount < CLIMB_SMOOTH_N) {
    float sum = 0.0f;
    uint8_t start = CLIMB_SMOOTH_N - smoothCount;
    for (uint8_t i = start; i < CLIMB_SMOOTH_N; i++) sum += smoothBuf[i];
    return sum / smoothCount;
  }
  float a = smoothBuf[0];
  float b = smoothBuf[1];
  float c = smoothBuf[2];
  if (a > b) { float t = a; a = b; b = t; }
  if (b > c) { float t = b; b = c; c = t; }
  if (a > b) { float t = a; a = b; b = t; }
  return b;
}

static float recordReading() {
  for (uint8_t i = 0; i + 1 < CLIMB_SMOOTH_N; i++) smoothBuf[i] = smoothBuf[i + 1];
  smoothBuf[CLIMB_SMOOTH_N - 1] = sys.last.diffV;
  if (smoothCount < CLIMB_SMOOTH_N) smoothCount++;
  return currentSmooth();
}

static void updateBest(float v) {
  if (v > bestRunDiff) {
    bestRunDiff = v;
    bestPositionUs = positionUs;
    telemetryBest(millis(), bestRunDiff, bestPositionUs, positionUs);
  }
}

static void pulseMotor(int dir, unsigned int us, uint8_t stage) {
  motorPulse(dir, us);
  positionUs += (int32_t)dir * (int32_t)us;
  telemetryPulse(millis(), dir, us, stage);
}

void autoClimbInit() {
  st = AC_IDLE;
  seekDir = 1;
  pulse = CLIMB_START_US;
  climbDir = 1;
  positionUs = 0;
  bestPositionUs = 0;
  bestRunDiff = -1000000.0f;
  resetSmoothing();
}

void autoClimbStart() {
  seekIdx = 0;
  seekDir = 1;
  returnCount = 0;
  stall = 0;
  descentCount = 0;
  pulse = CLIMB_START_US;
  climbDir = 1;
  prevDiff = 0.0f;
  positionUs = 0;
  bestPositionUs = 0;
  bestRunDiff = -1000000.0f;
  resetSmoothing();
  sys.status = ST_SEEKING;
  telemetryStatus();
  st = AC_ORIGIN_SAMPLE;
  measurementStart();
}

void autoClimbStop(uint8_t reason) {
  if (st != AC_IDLE && st != AC_DONE) finishAuto(reason);
  st = AC_IDLE;
  motorStop();
  sys.status = ST_IDLE;
  telemetryStatus();
}

void autoClimbService() {
  switch (st) {
    case AC_IDLE:
    case AC_DONE:
      return;

    case AC_ORIGIN_SAMPLE:
      if (!measurementBusy()) {
        updateBest(recordReading());
        seekIdx = 0;
        st = AC_FWD_PULSE;
      }
      break;

    case AC_FWD_PULSE:
      if (!motorBusy()) {
        pulseMotor(seekDir, DIR_PULSE_US, 0);
        st = AC_FWD_WAIT;
      }
      break;

    case AC_FWD_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = AC_FWD_SAMPLE;
      }
      break;

    case AC_FWD_SAMPLE:
      if (!measurementBusy()) {
        fwd[seekIdx] = sys.last.diffV;
        updateBest(recordReading());
        seekIdx++;
        if (seekIdx < 3) {
          st = AC_FWD_PULSE;
        } else {
          returnCount = 3;
          st = AC_RETURN;
        }
      }
      break;

    case AC_RETURN:
      if (!motorBusy()) {
        if (returnCount > 0) {
          pulseMotor(-seekDir, DIR_PULSE_US, 1);
          returnCount--;
        } else {
          seekIdx = 0;
          st = AC_REV_PULSE;
        }
      }
      break;

    case AC_REV_PULSE:
      if (!motorBusy()) {
        pulseMotor(-seekDir, DIR_PULSE_US, 0);
        st = AC_REV_WAIT;
      }
      break;

    case AC_REV_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = AC_REV_SAMPLE;
      }
      break;

    case AC_REV_SAMPLE:
      if (!measurementBusy()) {
        rev[seekIdx] = sys.last.diffV;
        updateBest(recordReading());
        seekIdx++;
        if (seekIdx < 3) {
          st = AC_REV_PULSE;
        } else {
          st = AC_DECIDE;
        }
      }
      break;

    case AC_DECIDE: {
      float D = (fwd[0] - rev[0]) + (fwd[1] - rev[1]) + (fwd[2] - rev[2]);
      D /= 3.0f;
      climbDir = (D > 0.0f) ? seekDir : -seekDir;
      prevDiff = currentSmooth();
      descentCount = 0;
      stall = 0;
      pulse = CLIMB_START_US;
      telemetrySeekDir(millis(), D, climbDir);
      telemetryBest(millis(), bestRunDiff, bestPositionUs, positionUs);
      sys.status = ST_CLIMBING;
      telemetryStatus();
      st = AC_CLIMB_PULSE;
      break;
    }

    case AC_CLIMB_PULSE:
      if (!motorBusy()) {
        pulseMotor(climbDir, pulse, 2);
        st = AC_CLIMB_WAIT;
      }
      break;

    case AC_CLIMB_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = AC_CLIMB_SAMPLE;
      }
      break;

    case AC_CLIMB_SAMPLE:
      if (!measurementBusy()) {
        float v = recordReading();
        updateBest(v);
        float d = v - prevDiff;

        if (d > NOISE_V) {
          prevDiff = v;
          descentCount = 0;
          stall = 0;
          st = AC_CLIMB_PULSE;
        } else if (d < -NOISE_V) {
          prevDiff = v;
          stall = 0;
          descentCount++;
          if (descentCount < DESCENT_CONFIRM) {
            st = AC_CLIMB_PULSE;
          } else {
            descentCount = 0;
            if (pulse <= CLIMB_MIN_US) {
              st = AC_RETURN_BEST;
            } else {
              climbDir = -climbDir;
              pulse /= 2;
              if (pulse < CLIMB_MIN_US) pulse = CLIMB_MIN_US;
              st = AC_CLIMB_PULSE;
            }
          }
        } else {
          prevDiff = v;
          descentCount = 0;
          stall++;
          if (stall >= NO_CHANGE_LIMIT) {
            climbDir = -climbDir;
            stall = 0;
          }
          st = AC_CLIMB_PULSE;
        }
      }
      break;

    case AC_RETURN_BEST:
      if (!motorBusy()) {
        int32_t remaining = bestPositionUs - positionUs;
        int32_t magnitude = remaining >= 0 ? remaining : -remaining;
        if (magnitude <= (int32_t)CLIMB_MIN_US) {
          telemetryBest(millis(), bestRunDiff, bestPositionUs, positionUs);
          finishAuto(REASON_BEST_REACHED);
        } else {
          int dir = remaining > 0 ? 1 : -1;
          unsigned int step = magnitude > (int32_t)DIR_PULSE_US ? DIR_PULSE_US : (unsigned int)magnitude;
          pulseMotor(dir, step, STAGE_RETURN_BEST);
          st = AC_RETURN_BEST_WAIT;
        }
      }
      break;

    case AC_RETURN_BEST_WAIT:
      if (!motorBusy()) st = AC_RETURN_BEST;
      break;
  }
}
