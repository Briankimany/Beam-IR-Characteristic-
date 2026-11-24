#include "motor.h"
#include "config.h"

static bool active;
static unsigned long pulseStartUs;
static unsigned int pulseWidthUs;

void motorInit() {
  pinMode(PIN_A, OUTPUT);
  pinMode(PIN_B, OUTPUT);
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  active = false;
}

void motorPulse(int dir, unsigned int us) {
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
}

bool motorBusy() {
  return active;
}

void motorService() {
  if (!active) return;
  if ((unsigned long)(micros() - pulseStartUs) >= pulseWidthUs) {
    digitalWrite(PIN_A, LOW);
    digitalWrite(PIN_B, LOW);
    active = false;
  }
}

void motorStop() {
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  active = false;
}
