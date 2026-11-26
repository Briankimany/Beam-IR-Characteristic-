#include <Arduino.h>
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "auto_climb.h"
#include "scan.h"
#include "recover_max.h"
#include "serial_console.h"
#include "telemetry.h"
#include "control.h"

SystemState sys;

void statePushReading(float v) {
  if (!sys.maxSet || v > sys.maxDiff) {
    sys.maxDiff = v;
    sys.maxSet = true;
  }
}

void runActiveMode(uint8_t reason) {
  if (scanActive() || recoverActive() || measurementLedOn()) return;
  autoClimbStop(reason);
  motorStop();
  measurementCancel();
  sys.status = ST_IDLE;

  if (sys.mode == MODE_HILL) {
    autoClimbStart();
  } else {
    measurementStart();
  }
}

static bool triggerState = true;
static bool triggerLast = true;
static unsigned long triggerTime = 0;
static bool modeState = true;
static bool modeLast = true;
static unsigned long modeTime = 0;

static bool buttonPressed(bool &state, bool &last, unsigned long &time, uint8_t pin) {
  bool r = digitalRead(pin);
  if (r != last) {
    last = r;
    time = millis();
  }
  if ((unsigned long)(millis() - time) >= DEBOUNCE_MS && r != state) {
    state = r;
    return r == LOW;
  }
  return false;
}

void setup() {
  sys.mode = MODE_SAMPLE;
  sys.status = ST_IDLE;
  sys.last.onV = 0.0f;
  sys.last.offV = 0.0f;
  sys.last.diffV = 0.0f;
  sys.last.transitionV = 0.0f;
  sys.last.valid = false;
  sys.maxDiff = 0.0f;
  sys.maxSet = false;
  sys.captureId = 0;

  pinMode(PIN_TRIG, INPUT_PULLUP);
  pinMode(PIN_MODE_BTN, INPUT_PULLUP);

  analogReference(INTERNAL);
  analogRead(PIN_SENS);

  motorInit();
  measurementInit();
  autoClimbInit();
  scanInit();
  recoverInit();
  telemetryInit();
  consoleInit();
  telemetryMode();
  telemetryStatus();
}

void loop() {
  consoleService();

  if (buttonPressed(modeState, modeLast, modeTime, PIN_MODE_BTN) && !scanActive() && !recoverActive()) {
    bool ledWasOn = measurementLedOn();
    measurementSetLedOn(false);
    if (ledWasOn) telemetryLed(millis(), false);
    autoClimbStop(3);
    motorStop();
    measurementCancel();
    sys.mode = (sys.mode == MODE_HILL) ? MODE_SAMPLE : MODE_HILL;
    sys.status = ST_IDLE;
    telemetryMode();
    telemetryStatus();
  }

  if (buttonPressed(triggerState, triggerLast, triggerTime, PIN_TRIG)) {
    runActiveMode(2);
  }

  motorService();
  measurementService();
  autoClimbService();
  scanService();
  recoverService();
}
