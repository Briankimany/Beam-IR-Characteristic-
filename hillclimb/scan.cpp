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
  SCAN_ST_PULSE,
  SCAN_ST_PULSE_WAIT,
  SCAN_ST_SAMPLE_WAIT
};

static ScanState st;
static uint16_t scanSequence;
static uint32_t pulseUs;
static unsigned long startedMs;
static uint32_t sampleCount;
static bool stopRequested;
static uint8_t scanModeId;
static uint16_t passSteps;
static uint8_t passIndex;
static uint16_t passStep;
static uint8_t currentPass;
static uint8_t currentPhase;
static int currentDir;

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

static void beginPass(uint8_t index) {
  passIndex = index;
  passStep = 0;
  if (scanModeId == SCAN_MODE_UP_DOWN || (scanModeId == SCAN_MODE_BOTH && index == 0)) {
    currentPass = SCAN_PASS_UP_DOWN;
    currentPhase = SCAN_PHASE_DOWN;
    currentDir = SCAN_DOWN_DIR;
  } else {
    currentPass = SCAN_PASS_DOWN_UP;
    currentPhase = SCAN_PHASE_UP;
    currentDir = SCAN_UP_DIR;
  }
}

static void completeSample() {
  telemetryScanSample(millis(), scanSequence, passStep, currentPhase, currentDir,
                      pulseUs, sys.captureId, currentPass);
  sampleCount++;
  passStep++;
  if (stopRequested) {
    finishScan(1);
    return;
  }
  if (passStep >= passSteps) {
    if (scanModeId == SCAN_MODE_BOTH && passIndex == 0) {
      beginPass(1);
      st = SCAN_ST_PULSE;
      return;
    }
    finishScan(SCAN_COMPLETE);
    return;
  }
  st = SCAN_ST_PULSE;
}

void scanInit() {
  st = SCAN_ST_IDLE;
  scanSequence = 0;
  pulseUs = 0;
  startedMs = 0;
  sampleCount = 0;
  stopRequested = false;
  scanModeId = SCAN_MODE_BOTH;
  passSteps = SCAN_PASS_STEPS_N;
  passIndex = 0;
  passStep = 0;
  currentPass = SCAN_PASS_UP_DOWN;
  currentPhase = SCAN_PHASE_DOWN;
  currentDir = SCAN_DOWN_DIR;
}

bool scanStart(uint8_t mode, uint16_t steps) {
  if (st != SCAN_ST_IDLE || motorBusy() || measurementBusy()) return false;
  if (recoverActive()) return false;
  if (mode < SCAN_MODE_UP_DOWN || mode > SCAN_MODE_BOTH) return false;
  if (steps < 1 || steps > SCAN_PASS_STEPS_MAX) return false;

  bool ledWasOn = measurementLedOn();
  autoClimbStop(3);
  recoverAbort();
  motorStop();
  measurementCancel();
  measurementSetLedOn(false);

  pulseUs = autoClimbSeekUs();
  if (pulseUs < CLIMB_MIN_US) pulseUs = CLIMB_MIN_US;
  if (pulseUs > SEEK_MAX_US) pulseUs = SEEK_MAX_US;

  scanSequence++;
  startedMs = millis();
  sampleCount = 0;
  stopRequested = false;
  scanModeId = mode;
  passSteps = steps;
  beginPass(0);
  st = SCAN_ST_PULSE;
  sys.status = ST_SCANNING;
  if (ledWasOn) telemetryLed(startedMs, false);
  telemetryScanStart(startedMs, scanSequence, pulseUs, scanModeId, passSteps);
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

uint8_t scanMode() {
  return scanModeId;
}

uint16_t scanPassSteps() {
  return passSteps;
}

void scanService() {
  switch (st) {
    case SCAN_ST_IDLE:
      return;

    case SCAN_ST_PULSE:
      if (!motorBusy()) {
        uint8_t stage = currentPass == SCAN_PASS_UP_DOWN ? STAGE_SCAN_DOWN : STAGE_SCAN_UP;
        pulseMotor(currentDir, stage);
        st = SCAN_ST_PULSE_WAIT;
      }
      break;

    case SCAN_ST_PULSE_WAIT:
      if (!motorBusy()) {
        measurementStart();
        st = SCAN_ST_SAMPLE_WAIT;
      }
      break;

    case SCAN_ST_SAMPLE_WAIT:
      if (!measurementBusy()) {
        completeSample();
      }
      break;
  }
}
