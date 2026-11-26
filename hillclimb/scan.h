#pragma once

#include <Arduino.h>

void scanInit();
bool scanStart();
bool scanStop();
bool scanActive();
uint16_t scanId();
uint32_t scanPulseUs();
uint32_t scanSampleCount();
void scanService();
