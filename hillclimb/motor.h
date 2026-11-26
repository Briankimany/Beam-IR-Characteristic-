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
void motorSetPulseConfig(float hz, uint8_t dutyPct);
void motorSetPulseWidthUs(uint32_t us);
uint32_t motorPulseWidthUs();
float motorPulseFreqHz();
uint8_t motorPulseDutyPct();
