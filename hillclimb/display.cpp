#include "display.h"
#include <Wire.h>
#include <U8g2lib.h>
#include <avr/pgmspace.h>
#include <stdlib.h>
#include "config.h"
#include "state.h"
#include "motor.h"
#include "measurement.h"

static U8G2_SSD1306_128X64_NONAME_1_HW_I2C d(U8G2_R0, U8X8_PIN_NONE);
static unsigned long lastDraw = 0;
static char textBuf[16];
static char valueBuf[10];

static const char modeLabel[] PROGMEM = "MODE:";
static const char spaceLabel[] PROGMEM = " ";
static const char diffLabel[] PROGMEM = "DIFF ";
static const char maxLabel[] PROGMEM = "MAX ";
static const char onLabel[] PROGMEM = "ON ";
static const char offLabel[] PROGMEM = " OFF ";
static const char voltLabel[] PROGMEM = "V";
static const char modeHill[] PROGMEM = "HILL";
static const char modeSample[] PROGMEM = "SAMPLE";
static const char statusIdle[] PROGMEM = "IDLE";
static const char statusSampling[] PROGMEM = "SAMP";
static const char statusSeeking[] PROGMEM = "SEEK";
static const char statusClimbing[] PROGMEM = "CLIMB";
static const char statusDone[] PROGMEM = "DONE";
static const char statusScan[] PROGMEM = "SCAN";

void displayInit() {
  d.setI2CAddress(OLED_ADDR << 1);
  d.begin();
  d.setFont(u8g2_font_6x10_tf);
}

void displayRefreshNow() {
  lastDraw = 0;
}

static const char *modeText() {
  return sys.mode == MODE_HILL ? modeHill : modeSample;
}

static const char *statusText() {
  switch (sys.status) {
    case ST_SAMPLING: return statusSampling;
    case ST_SEEKING:  return statusSeeking;
    case ST_CLIMBING: return statusClimbing;
    case ST_DONE:     return statusDone;
    case ST_SCANNING: return statusScan;
    default:          return statusIdle;
  }
}

static void drawText(uint8_t x, uint8_t y, const char *text) {
  strcpy_P(textBuf, text);
  d.drawStr(x, y, textBuf);
}

static void drawValue(uint8_t x, uint8_t y, float value) {
  dtostrf(value, 4, 2, valueBuf);
  d.drawStr(x, y, valueBuf);
}

void displayService() {
  if (measurementBusy() || motorBusy()) return;
  unsigned long now = millis();
  if (now - lastDraw < DISPLAY_MS) return;
  lastDraw = now;

  d.firstPage();
  do {
    d.setFont(u8g2_font_6x10_tf);

    drawText(0, 9, modeLabel);
    drawText(36, 9, modeText());
    drawText(76, 9, spaceLabel);
    drawText(84, 9, statusText());

    drawText(0, 23, diffLabel);
    drawValue(36, 23, sys.last.diffV);
    drawText(64, 23, voltLabel);

    drawText(0, 37, maxLabel);
    drawValue(36, 37, sys.maxDiff);
    drawText(64, 37, voltLabel);

    drawText(0, 51, onLabel);
    drawValue(20, 51, sys.last.onV);
    drawText(50, 51, offLabel);
    drawValue(82, 51, sys.last.offV);
  } while (d.nextPage());
}
