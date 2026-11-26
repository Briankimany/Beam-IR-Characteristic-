#include "scan.h"
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "auto_climb.h"
#include "recover_max.h"
#include "telemetry.h"

enum ScanState {
  SCAN_ST_IDLE,
  SCAN_ST_UP_PULSE,
  SCAN_ST_UP_WAIT,
  SCAN_ST_UP_SAMPLE,
  SCAN_ST_DOWN_PULSE,
  SCAN_ST_DOWN_WAIT,
  SCAN_ST_DOWN_SAMPLE
};

static ScanState st;
static uint16_t scanSequence;
static uint32_t pulseUs;
static unsigned long startedMs;
static uint32_t cycleIndex;
static uint32_t sampleCount;
static bool stopRequested;

static void pulseMotor(int dir, uint8_t stage) {
  motorPulse(dir, pulseUs);
  telemetryPulse(millis(), dir, pulseUs, stage);
}

static void finishScan(uint8_t reason) {
  telemetryScanEnd(millis(), scanSequence, reason, sampleCount);
  motorStop();
  measurementCancel();
  st = SCAN_ST_IDLE;
  sys.status = ST_IDLE;
  telemetryStatus();
}

void scanInit() {
  st = SCAN_ST_IDLE;
  scanSequence = 0;
  pulseUs = 0;
  startedMs = 0;
  cycleIndex = 0;
  sampleCount = 0;
  stopRequested = false;
}

bool scanStart() {
  if (st != SCAN_ST_IDLE || motorBusy() || measurementBusy() || measurementLedOn()) return false;
  if (recoverActive()) return false;

  autoClimbStop(3);
  recoverAbort();
  motorStop();
  measurementCancel();

  pulseUs = autoClimbSeekUs();
  if (pulseUs < CLIMB_MIN_US) pulseUs = CLIMB_MIN_US;
  if (pulseUs > SEEK_MAX_US) pulseUs = SEEK_MAX_US;

  scanSequence++;
  startedMs = millis();
  cycleIndex = 0;
  sampleCount = 0;
  stopRequested = false;
  st = SCAN_ST_UP_PULSE;
  sys.status = ST_SCANNING;
  telemetryScanStart(startedMs, scanSequence, pulseUs);
  telemetryStatus();
  return true;
}

bool scanStop() {
  if (st == SCAN_ST_IDLE) return false;
  stopRequested = true;
  return true;
}

bool scanActive() {
  return st != SCAN_ST_IDLE;
}

uint16_t scanId() {
  return scanSequence;
}

uint32_t scanPulseUs() {
  return pulseUs;
}

uint32_t scanSampleCount() {
  return sampleCount;
}

void scanService() {
  switch (st) {
    case SCAN_ST_IDLE:
      return;

    case SCAN_ST_UP_PULSE:
      if (!motorBusy()) {
        pulseMotor(SCAN_UP_DIR, STAGE_SCAN_UP);
        st = SCAN_ST_UP_WAIT;
      }
      break;

    case SCAN_ST_UP_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = SCAN_ST_UP_SAMPLE;
      }
      break;

    case SCAN_ST_UP_SAMPLE:
      if (!measurementBusy()) {
        telemetryScanSample(millis(), scanSequence, cycleIndex, SCAN_PHASE_UP, SCAN_UP_DIR,
                            pulseUs, sys.captureId);
        sampleCount++;
        if (stopRequested) {
          finishScan(1);
        } else {
          st = SCAN_ST_DOWN_PULSE;
        }
      }
      break;

    case SCAN_ST_DOWN_PULSE:
      if (!motorBusy()) {
        pulseMotor(SCAN_DOWN_DIR, STAGE_SCAN_DOWN);
        st = SCAN_ST_DOWN_WAIT;
      }
      break;

    case SCAN_ST_DOWN_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = SCAN_ST_DOWN_SAMPLE;
      }
      break;

    case SCAN_ST_DOWN_SAMPLE:
      if (!measurementBusy()) {
        telemetryScanSample(millis(), scanSequence, cycleIndex, SCAN_PHASE_DOWN, SCAN_DOWN_DIR,
                            pulseUs, sys.captureId);
        sampleCount++;
        cycleIndex++;
        if (stopRequested) {
          finishScan(1);
        } else {
          st = SCAN_ST_UP_PULSE;
        }
      }
      break;
  }
}
