#pragma once

#include <Arduino.h>

void recoverInit();
bool recoverStart(float targetMv, float gain, uint32_t baseUs, float tolMv, uint16_t maxSteps, uint8_t noiseSamples);
bool recoverStop();
void recoverAbort();
bool recoverActive();
uint16_t recoverId();
uint16_t recoverStepCount();
uint32_t recoverPulseUs();
void recoverService();
