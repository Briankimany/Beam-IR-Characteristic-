#include "telemetry.h"
#include "config.h"

static long toMv(float v) {
  return (long)(v * 1000.0f);
}

static const __FlashStringHelper *modeName() {
  return sys.mode == MODE_HILL ? F("HILL") : F("SAMPLE");
}

static const __FlashStringHelper *statusName() {
  switch (sys.status) {
    case ST_SAMPLING: return F("SAMPLING");
    case ST_SEEKING:  return F("SEEKING");
    case ST_CLIMBING: return F("CLIMBING");
    case ST_DONE:     return F("DONE");
    case ST_SCANNING:   return F("SCANNING");
    case ST_RECOVERING: return F("RECOVERING");
    default:            return F("IDLE");
  }
}

void telemetryInit() {
  Serial.begin(115200);
  Serial.println(F("EV,BOOT,1"));
}

void telemetryMode() {
  Serial.print(F("EV,MODE,"));
  Serial.print((int)sys.mode);
  Serial.print(F(","));
  Serial.println(modeName());
}

void telemetryStatus() {
  Serial.print(F("EV,STATUS,"));
  Serial.print((int)sys.mode);
  Serial.print(F(","));
  Serial.print((int)sys.status);
  Serial.print(F(","));
  Serial.print(toMv(sys.last.onV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.offV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.diffV));
  Serial.print(F(","));
  Serial.println(toMv(sys.maxDiff));
}

void telemetryCaptureStart(unsigned long id) {
  Serial.print(F("EV,CAPTURE_START,"));
  Serial.print(id);
  Serial.print(F(","));
  Serial.println(millis());
}

void telemetryRaw(unsigned long id, const uint16_t *raw, const uint8_t *tagBytes, const uint8_t *validBytes, uint32_t dtUs, uint8_t count) {
  uint8_t bytes = (count + 7) / 8;

  Serial.print(F("RAW,"));
  Serial.print(id);
  Serial.print(F(","));
  for (uint8_t b = 0; b < bytes; b++) {
    if (tagBytes[b] < 16) Serial.print(F("0"));
    Serial.print(tagBytes[b], HEX);
  }
  Serial.print(F(","));
  for (uint8_t b = 0; b < bytes; b++) {
    if (validBytes[b] < 16) Serial.print(F("0"));
    Serial.print(validBytes[b], HEX);
  }
  Serial.print(F(","));
  Serial.print(dtUs);
  for (uint8_t i = 0; i < count; i++) {
    Serial.print(F(","));
    Serial.print(raw[i]);
  }
  Serial.println();
}

void telemetryReading(unsigned long id) {
  Serial.print(F("EV,READING,"));
  Serial.print(id);
  Serial.print(F(","));
  Serial.print(millis());
  Serial.print(F(","));
  Serial.print(toMv(sys.last.onV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.offV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.diffV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.transitionV));
  Serial.print(F(","));
  Serial.println(sys.last.valid ? 1 : 0);
}

void telemetryPulse(unsigned long ms, int dir, unsigned int us, uint8_t stage) {
  Serial.print(F("EV,PULSE,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(dir);
  Serial.print(F(","));
  Serial.print(us);
  Serial.print(F(","));
  Serial.println(stage);
}

void telemetrySeekDir(unsigned long ms, float d, int dir) {
  Serial.print(F("EV,SEEKDIR,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(toMv(d));
  Serial.print(F(","));
  Serial.println(dir);
}

void telemetryManual(unsigned long ms, bool modOn, int pin, float freqHz, uint8_t dutyPct, uint32_t widthUs) {
  Serial.print(F("MANUAL,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(modOn ? F("MOD_ON") : F("MOD_OFF"));
  Serial.print(F(",PIN_"));
  Serial.print(pin);
  Serial.print(F(","));
  Serial.print(freqHz, 2);
  Serial.print(F(","));
  Serial.print((unsigned int)dutyPct);
  Serial.print(F(","));
  Serial.println(widthUs);
}

void telemetryManualSample(unsigned long ms, unsigned long id, const uint16_t *raw, uint8_t count) {
  Serial.print(F("EV,MSAMPLE,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(id);
  Serial.print(F(","));
  Serial.print((unsigned int)count);
  for (uint8_t i = 0; i < count * 2; i++) {
    Serial.print(F(","));
    Serial.print(raw[i]);
  }
  for (uint8_t i = 0; i < count * 2; i++) {
    Serial.print(F(","));
    Serial.print((long)(((float)raw[i] * VREF / 1023.0f) * 1000.0f));
  }
  Serial.println();
}

void telemetryAutoConfig(unsigned long ms, uint8_t manualCount, uint8_t seekRuns, uint32_t seekUs) {
  Serial.print(F("EV,ACFG,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print((unsigned int)manualCount);
  Serial.print(F(","));
  Serial.print((unsigned int)seekRuns);
  Serial.print(F(","));
  Serial.println(seekUs);
}

void telemetryScanStart(unsigned long ms, uint16_t scanId, uint32_t pulseUs, uint8_t mode, uint16_t passSteps) {
  Serial.print(F("EV,SCAN_START,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(scanId);
  Serial.print(F(","));
  Serial.print(pulseUs);
  Serial.print(F(","));
  Serial.print(mode);
  Serial.print(F(","));
  Serial.println(passSteps);
}

void telemetryScanSample(unsigned long ms, uint16_t scanId, uint32_t cycle, uint8_t phase, int dir, uint32_t pulseUs, unsigned long captureId, uint8_t passId) {
  Serial.print(F("EV,SCAN_SAMPLE,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(scanId);
  Serial.print(F(","));
  Serial.print(cycle);
  Serial.print(F(","));
  Serial.print(phase);
  Serial.print(F(","));
  Serial.print(dir);
  Serial.print(F(","));
  Serial.print(pulseUs);
  Serial.print(F(","));
  Serial.print(captureId);
  Serial.print(F(","));
  Serial.print(toMv(sys.last.onV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.offV));
  Serial.print(F(","));
  Serial.print(toMv(sys.last.diffV));
  Serial.print(F(","));
  Serial.println(passId);
}

void telemetryScanEnd(unsigned long ms, uint16_t scanId, uint8_t reason, uint32_t sampleCount) {
  Serial.print(F("EV,SCAN_END,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(scanId);
  Serial.print(F(","));
  Serial.print(reason);
  Serial.print(F(","));
  Serial.println(sampleCount);
}

void telemetryLed(unsigned long ms, bool on) {
  Serial.print(F("EV,LED,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.println(on ? 1 : 0);
}

void telemetryRecoverStart(unsigned long ms, uint16_t recoverId, float targetMv, float kp, float upDutyPct, float downDutyPct, float tolMv, uint16_t maxSteps, uint8_t filterSamples, float ki, float kd, uint16_t intervalMs, uint8_t stableSteps) {
  Serial.print(F("EV,RECOVER_START,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(recoverId);
  Serial.print(F(","));
  Serial.print((long)(targetMv + 0.5f));
  Serial.print(F(","));
  Serial.print(kp, 2);
  Serial.print(F(","));
  Serial.print(upDutyPct, 2);
  Serial.print(F(","));
  Serial.print(downDutyPct, 2);
  Serial.print(F(","));
  Serial.print((long)(tolMv + 0.5f));
  Serial.print(F(","));
  Serial.print(maxSteps);
  Serial.print(F(","));
  Serial.print(filterSamples);
  Serial.print(F(","));
  Serial.print(ki, 3);
  Serial.print(F(","));
  Serial.print(kd, 3);
  Serial.print(F(","));
  Serial.print(intervalMs);
  Serial.print(F(","));
  Serial.println(stableSteps);
}

void telemetryRecoverStep(unsigned long ms, uint16_t recoverId, uint16_t step, int dir, uint32_t periodUs, uint32_t pulseUs, unsigned long captureId, long diffMv, long errorMv, uint16_t overshootCount, long filteredMv, long pTermPct, long iTermPct, long dTermPct, uint8_t outputDutyPct, uint8_t stableCount, uint8_t state) {
  Serial.print(F("EV,RECOVER_STEP,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(recoverId);
  Serial.print(F(","));
  Serial.print(step);
  Serial.print(F(","));
  Serial.print(dir);
  Serial.print(F(","));
  Serial.print(periodUs);
  Serial.print(F(","));
  Serial.print(pulseUs);
  Serial.print(F(","));
  Serial.print(captureId);
  Serial.print(F(","));
  Serial.print(diffMv);
  Serial.print(F(","));
  Serial.print(errorMv);
  Serial.print(F(","));
  Serial.print(overshootCount);
  Serial.print(F(","));
  Serial.print(filteredMv);
  Serial.print(F(","));
  Serial.print(pTermPct);
  Serial.print(F(","));
  Serial.print(iTermPct);
  Serial.print(F(","));
  Serial.print(dTermPct);
  Serial.print(F(","));
  Serial.print(outputDutyPct);
  Serial.print(F(","));
  Serial.print(stableCount);
  Serial.print(F(","));
  Serial.println(state);
}

void telemetryRecoverEnd(unsigned long ms, uint16_t recoverId, uint8_t reason, uint16_t steps, unsigned long captureId, float diffV, uint16_t overshootCount) {
  Serial.print(F("EV,RECOVER_END,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(recoverId);
  Serial.print(F(","));
  Serial.print((unsigned int)reason);
  Serial.print(F(","));
  Serial.print(steps);
  Serial.print(F(","));
  Serial.print(captureId);
  Serial.print(F(","));
  Serial.print(toMv(diffV));
  Serial.print(F(","));
  Serial.println(overshootCount);
}

void telemetryBest(unsigned long ms, float bestV, long bestPosUs, long posUs) {
  Serial.print(F("EV,BEST,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(toMv(bestV));
  Serial.print(F(","));
  Serial.print(bestPosUs);
  Serial.print(F(","));
  Serial.println(posUs);
}

void telemetryMax(unsigned long ms, float v) {
  Serial.print(F("EV,MAX,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.println(toMv(v));
}

void telemetryDone(unsigned long ms, uint8_t reason) {
  Serial.print(F("EV,DONE,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.println(reason);
}

void telemetrySampling(unsigned long ms, float ROhms, float CFarads, float X, float FdemHz, uint16_t Nsamp, float FsetHz, float settleUs, float sampleUs) {
  Serial.print(F("SAMPLING,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(ROhms, 0);
  Serial.print(F(","));
  Serial.print(CFarads, 10);
  Serial.print(F(","));
  Serial.print(X, 2);
  Serial.print(F(","));
  Serial.print(FdemHz, 2);
  Serial.print(F(","));
  Serial.print(Nsamp);
  Serial.print(F(","));
  Serial.print(FsetHz, 2);
  Serial.print(F(","));
  Serial.print(settleUs, 1);
  Serial.print(F(","));
  Serial.println(sampleUs, 2);
}

void telemetryAck(const char *cmd) {
  Serial.print(F("ACK,"));
  Serial.println(cmd);
}

void telemetryErr(const char *cmd) {
  Serial.print(F("ERR,"));
  Serial.println(cmd);
}

void telemetryHelp() {
  Serial.println(F("EV,HELP,HELP;START;STOP;STATUS;MODE;MODE SAMPLE;MODE HILL;SAMPLE;FREQ <hz>;DUTY <pct>;WIDTH <us>;SCFG <R> <C> <X> <Fdem> <Nsamp>;ACFG <samples> <seekRuns> <seekUs>;SCAN START [1|2|3] [steps];SCAN STOP;SCAN;LED ON;LED OFF;LED;RECOVER START <targetMv> <kp> <upDutyPct> <downDutyPct> [tolMv] [maxSteps] [filterN] [ki] [kd] [intervalMs] [stableSteps];RECOVER STOP;RECOVER;MOTOR A;MOTOR B;MOTOR OFF;MANUAL"));
}
