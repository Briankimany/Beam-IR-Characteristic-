#include "motor.h"
#include <avr/interrupt.h>
#include <avr/io.h>
#include "config.h"

static volatile bool active;
static volatile bool manualPulse;
static volatile bool manualPulseDone;
static volatile int activeDir = 0;
static unsigned long pulseStartUs;
static uint32_t pulseWidthUs;
static float pulseFreqHz = 60.0f;
static uint8_t pulseDutyPct = 50;
static uint32_t configuredWidthUs = 50000;
static bool directWidth = false;

static void finishPulse() {
  if (manualPulse) manualPulseDone = true;
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  active = false;
  activeDir = 0;
  manualPulse = false;
}

static void stopPulseTimer() {
  TIMSK1 &= ~_BV(OCIE1A);
  TCCR1B = 0;
  TIFR1 |= _BV(OCF1A);
}

static void startPulseTimer(uint32_t us) {
  uint8_t prescaler;
  uint32_t ticks;

  noInterrupts();
  stopPulseTimer();
  TCCR1A = 0;
  TCNT1 = 0;

  if (us <= 32767UL) {
    prescaler = _BV(CS11);
    ticks = us * 2UL;
  } else if (us <= 262143UL) {
    prescaler = _BV(CS12) | _BV(CS11);
    ticks = (us + 3UL) / 4UL;
  } else {
    if (us > 1048575UL) us = 1048575UL;
    prescaler = _BV(CS12);
    ticks = (us + 15UL) / 16UL;
  }

  if (ticks < 1) ticks = 1;
  if (ticks > 65535UL) ticks = 65535UL;
  OCR1A = (uint16_t)(ticks - 1UL);
  TIMSK1 |= _BV(OCIE1A);
  TCCR1B = _BV(WGM12) | prescaler;
  interrupts();
}

ISR(TIMER1_COMPA_vect) {
  stopPulseTimer();
  finishPulse();
}

void motorInit() {
  pinMode(PIN_A, OUTPUT);
  pinMode(PIN_B, OUTPUT);
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  active = false;
  activeDir = 0;
  manualPulse = false;
  manualPulseDone = false;
  stopPulseTimer();
}

void motorPulse(int dir, uint32_t us) {
  if (us < 1) us = 1;
  if (dir > 0) {
    digitalWrite(PIN_A, HIGH);
    digitalWrite(PIN_B, LOW);
  } else {
    digitalWrite(PIN_A, LOW);
    digitalWrite(PIN_B, HIGH);
  }
  pulseStartUs = micros();
  pulseWidthUs = us;
  active = true;
  activeDir = dir > 0 ? 1 : 2;
  startPulseTimer(us);
}

void motorManualPulse(int dir) {
  manualPulse = true;
  motorPulse(dir, motorPulseWidthUs());
}

bool motorBusy() {
  return active;
}

bool motorManualBusy() {
  return manualPulse;
}

bool motorManualPulseDone() {
  if (!manualPulseDone) return false;
  manualPulseDone = false;
  return true;
}

int motorActiveDir() {
  return activeDir;
}

void motorService() {
  if (!active) return;
  if ((uint32_t)(micros() - pulseStartUs) >= pulseWidthUs) finishPulse();
}

void motorStop() {
  stopPulseTimer();
  finishPulse();
}

void motorSetPulseConfig(float hz, uint8_t dutyPct) {
  if (hz < 1.0f) hz = 1.0f;
  if (hz > 60.0f) hz = 60.0f;
  if (dutyPct < 10) dutyPct = 10;
  if (dutyPct > 90) dutyPct = 90;
  pulseFreqHz = hz;
  pulseDutyPct = dutyPct;
  directWidth = false;
}

void motorSetPulseWidthUs(uint32_t us) {
  if (us < 1) us = 1;
  if (us > 1000000UL) us = 1000000UL;
  configuredWidthUs = us;
  directWidth = true;
}

uint32_t motorPulseWidthUs() {
  if (directWidth) return configuredWidthUs;
  float period = 1000000.0f / pulseFreqHz;
  float width = period * (float)pulseDutyPct / 100.0f;
  uint32_t value = (uint32_t)(width + 0.5f);
  return value < 1 ? 1 : value;
}

float motorPulseFreqHz() {
  return pulseFreqHz;
}

uint8_t motorPulseDutyPct() {
  return pulseDutyPct;
}
