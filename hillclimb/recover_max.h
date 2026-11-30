#pragma once

#include <Arduino.h>

void recoverInit();
bool recoverStart(float targetMv, float kp, float upDutyPct, float downDutyPct, float tolMv,
                  uint16_t maxSteps, uint8_t filterSamples, float ki, float kd,
                  uint16_t intervalMs, uint8_t stableSteps);
bool recoverStop();
void recoverAbort();
bool recoverActive();
uint16_t recoverId();
uint16_t recoverStepCount();
uint32_t recoverPulseUs();
void recoverService();
