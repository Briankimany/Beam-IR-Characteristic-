#pragma once

#include <Arduino.h>

void scanInit();
bool scanStart(uint8_t mode, uint16_t passSteps);
bool scanStop();
bool scanActive();
uint16_t scanId();
uint32_t scanPulseUs();
uint32_t scanSampleCount();
uint8_t scanMode();
uint16_t scanPassSteps();
void scanService();
