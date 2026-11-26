#pragma once

#include <Arduino.h>
#include "state.h"

void telemetryInit();
void telemetryMode();
void telemetryStatus();
void telemetryCaptureStart(unsigned long id);
void telemetryRaw(unsigned long id, const uint16_t *raw, const uint8_t *tagBytes, const uint8_t *validBytes, uint32_t dtUs, uint8_t count);
void telemetrySampling(unsigned long ms, float ROhms, float CFarads, float X, float FdemHz, uint16_t Nsamp, float FsetHz, float settleUs, float sampleUs);
void telemetryReading(unsigned long id);
void telemetryPulse(unsigned long ms, int dir, unsigned int us, uint8_t stage);
void telemetrySeekDir(unsigned long ms, float d, int dir);
void telemetryManual(unsigned long ms, bool modOn, int pin, float freqHz, uint8_t dutyPct, uint32_t widthUs);
void telemetryManualSample(unsigned long ms, unsigned long id, const uint16_t *raw, uint8_t count);
void telemetryAutoConfig(unsigned long ms, uint8_t manualCount, uint8_t seekRuns, uint32_t seekUs);
void telemetryScanStart(unsigned long ms, uint16_t scanId, uint32_t pulseUs);
void telemetryScanSample(unsigned long ms, uint16_t scanId, uint32_t cycle, uint8_t phase, int dir, uint32_t pulseUs, unsigned long captureId);
void telemetryScanEnd(unsigned long ms, uint16_t scanId, uint8_t reason, uint32_t sampleCount);
void telemetryLed(unsigned long ms, bool on);
void telemetryRecoverStart(unsigned long ms, uint16_t recoverId, float targetMv, float gain, uint32_t baseUs, float tolMv, uint16_t maxSteps);
void telemetryRecoverStep(unsigned long ms, uint16_t recoverId, uint16_t step, int dir, uint32_t pulseUs, unsigned long captureId, long diffMv, long errorMv);
void telemetryRecoverEnd(unsigned long ms, uint16_t recoverId, uint8_t reason, uint16_t steps, unsigned long captureId, float diffV);
void telemetryBest(unsigned long ms, float bestV, long bestPosUs, long posUs);
void telemetryMax(unsigned long ms, float v);
void telemetryDone(unsigned long ms, uint8_t reason);
void telemetryAck(const char *cmd);
void telemetryErr(const char *cmd);
void telemetryHelp();
