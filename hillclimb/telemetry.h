#pragma once

#include <Arduino.h>
#include "state.h"

void telemetryInit();
void telemetryMode();
void telemetryStatus();
void telemetryCaptureStart(unsigned long id);
void telemetryRaw(unsigned long id, const uint16_t *raw, const uint8_t *tagBytes, uint8_t count);
void telemetryReading(unsigned long id);
void telemetryPulse(unsigned long ms, int dir, unsigned int us, uint8_t stage);
void telemetrySeekDir(unsigned long ms, float d, int dir);
void telemetryManual(unsigned long ms, bool modOn, int pin, unsigned long freqHz, uint8_t dutyPct, uint32_t widthUs);
void telemetryManualSample(unsigned long ms, unsigned long id, const uint16_t *raw);
void telemetryBest(unsigned long ms, float bestV, long bestPosUs, long posUs);
void telemetryMax(unsigned long ms, float v);
void telemetryDone(unsigned long ms, uint8_t reason);
void telemetryAck(const char *cmd);
void telemetryErr(const char *cmd);
void telemetryHelp();
