#include "manual.h"
#include "config.h"
#include "measurement.h"
#include "telemetry.h"

static bool modOn = false;
static bool modLevel = false;
static unsigned long lastModUs = 0;

static bool pulseOn = false;
static int pulsePin = 0;
static bool pulseLevel = false;
static unsigned long lastPulseUs = 0;
static unsigned long freqHz = 10;
static uint8_t dutyPct = 50;

static unsigned long periodUs() {
  if (freqHz == 0) return 1000000UL;
  return 1000000UL / freqHz;
}

static unsigned long onTimeUs() {
  unsigned long value = (periodUs() * dutyPct) / 100UL;
  return value < 1 ? 1 : value;
}

static int pinFor(int pin) {
  return pin == 2 ? PIN_B : PIN_A;
}

static int otherPinFor(int pin) {
  return pin == 2 ? PIN_A : PIN_B;
}

void manualInit() {
  modOn = false;
  modLevel = false;
  lastModUs = 0;
  pulseOn = false;
  pulsePin = 0;
  pulseLevel = false;
  lastPulseUs = 0;
  freqHz = 10;
  dutyPct = 50;
}

void manualService() {
  unsigned long now = micros();

  if (modOn && !measurementBusy()) {
    if ((unsigned long)(now - lastModUs) >= MOD_HALF_US) {
      lastModUs = now;
      modLevel = !modLevel;
      digitalWrite(PIN_MOD, modLevel ? HIGH : LOW);
    }
  }

  if (pulseOn) {
    unsigned long interval = pulseLevel ? onTimeUs() : periodUs() - onTimeUs();
    if (interval == 0) interval = 1;
    if ((unsigned long)(now - lastPulseUs) >= interval) {
      lastPulseUs = now;
      pulseLevel = !pulseLevel;
      digitalWrite(pinFor(pulsePin), pulseLevel ? HIGH : LOW);
    }
  }
}

void manualMod(bool on) {
  modOn = on;
  modLevel = on;
  lastModUs = micros();
  digitalWrite(PIN_MOD, on ? HIGH : LOW);
  manualReport();
}

void manualPulsePin(int pin, bool on) {
  if (!on || (pin != 1 && pin != 2)) {
    pulseOn = false;
    pulsePin = 0;
    pulseLevel = false;
    digitalWrite(PIN_A, LOW);
    digitalWrite(PIN_B, LOW);
    manualReport();
    return;
  }

  pulsePin = pin;
  pulseOn = true;
  pulseLevel = true;
  lastPulseUs = micros();
  digitalWrite(otherPinFor(pulsePin), LOW);
  digitalWrite(pinFor(pulsePin), HIGH);
  manualReport();
}

void manualSetFreq(unsigned long hz) {
  if (hz < 1) hz = 1;
  if (hz > 1000) hz = 1000;
  freqHz = hz;
  manualReport();
}

void manualSetDuty(uint8_t pct) {
  if (pct < 1) pct = 1;
  if (pct > 99) pct = 99;
  dutyPct = pct;
  manualReport();
}

void manualStopPulse() {
  if (!pulseOn) return;
  pulseOn = false;
  pulsePin = 0;
  pulseLevel = false;
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  manualReport();
}

void manualStopAll() {
  bool changed = false;
  if (modOn) {
    modOn = false;
    modLevel = false;
    digitalWrite(PIN_MOD, LOW);
    changed = true;
  }
  if (pulseOn) {
    pulseOn = false;
    pulsePin = 0;
    pulseLevel = false;
    digitalWrite(PIN_A, LOW);
    digitalWrite(PIN_B, LOW);
    changed = true;
  }
  if (changed) manualReport();
}

void manualReport() {
  telemetryManual(millis(), modOn, pulsePin, freqHz, dutyPct);
}
