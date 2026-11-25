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
    default:          return F("IDLE");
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

void telemetryRaw(unsigned long id, const uint16_t *raw, const uint8_t *tagBytes, uint8_t count) {
  uint8_t bytes = (count + 7) / 8;

  Serial.print(F("RAW,"));
  Serial.print(id);
  Serial.print(F(","));
  for (uint8_t b = 0; b < bytes; b++) {
    if (tagBytes[b] < 16) Serial.print(F("0"));
    Serial.print(tagBytes[b], HEX);
  }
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

void telemetryManual(unsigned long ms, bool modOn, int pin, unsigned long freqHz, uint8_t dutyPct, uint32_t widthUs) {
  Serial.print(F("EV,MANUAL,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(modOn ? 1 : 0);
  Serial.print(F(","));
  Serial.print(pin);
  Serial.print(F(","));
  Serial.print(freqHz);
  Serial.print(F(","));
  Serial.print(dutyPct);
  Serial.print(F(","));
  Serial.println(widthUs);
}

void telemetryManualSample(unsigned long ms, unsigned long id, const uint16_t *raw) {
  Serial.print(F("EV,MSAMPLE,"));
  Serial.print(ms);
  Serial.print(F(","));
  Serial.print(id);
  for (uint8_t i = 0; i < MANUAL_SAMPLE_N * 2; i++) {
    Serial.print(F(","));
    Serial.print(raw[i]);
  }
  for (uint8_t i = 0; i < MANUAL_SAMPLE_N * 2; i++) {
    Serial.print(F(","));
    Serial.print((long)(((float)raw[i] * VREF / 1023.0f) * 1000.0f));
  }
  Serial.println();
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

void telemetryAck(const char *cmd) {
  Serial.print(F("ACK,"));
  Serial.println(cmd);
}

void telemetryErr(const char *cmd) {
  Serial.print(F("ERR,"));
  Serial.println(cmd);
}

void telemetryHelp() {
  Serial.println(F("EV,HELP,HELP;START;STOP;STATUS;MODE;MODE SAMPLE;MODE HILL;SAMPLE;FREQ <hz>;DUTY <pct>;WIDTH <us>;MOTOR A;MOTOR B;MOTOR OFF;MANUAL"));
}
