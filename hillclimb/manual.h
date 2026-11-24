#pragma once

#include <Arduino.h>

void manualInit();
void manualService();
void manualMod(bool on);
void manualPulsePin(int pin, bool on);
void manualSetFreq(unsigned long hz);
void manualSetDuty(uint8_t pct);
void manualStopPulse();
void manualStopAll();
void manualReport();
