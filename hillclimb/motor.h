#pragma once

#include <Arduino.h>

void motorInit();
void motorPulse(int dir, uint32_t us);
void motorManualPulse(int dir);
bool motorBusy();
bool motorManualBusy();
bool motorManualPulseDone();
int motorActiveDir();
void motorService();
void motorStop();
void motorSetPulseConfig(unsigned long hz, uint8_t dutyPct);
void motorSetPulseWidthUs(uint32_t us);
uint32_t motorPulseWidthUs();
unsigned long motorPulseFreqHz();
uint8_t motorPulseDutyPct();
