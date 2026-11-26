#pragma once

#include <Arduino.h>

void autoClimbInit();
void autoClimbStart();
void autoClimbStop(uint8_t reason);
void autoClimbService();
void autoClimbSetSeekConfig(uint8_t runs, uint32_t pulseUs);
uint8_t autoClimbSeekRuns();
uint32_t autoClimbSeekUs();
