#include "display.h"
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "config.h"
#include "state.h"

static Adafruit_SSD1306 d(OLED_W, OLED_H, &Wire, -1);
static unsigned long lastDraw = 0;

void displayInit() {
  Wire.begin();
  d.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR);
  d.clearDisplay();
  d.setTextColor(SSD1306_WHITE);
  d.setTextSize(1);
  d.display();
}

void displayRefreshNow() {
  lastDraw = 0;
}

static const __FlashStringHelper *modeText() {
  return sys.mode == MODE_HILL ? F("HILL") : F("SAMPLE");
}

static const __FlashStringHelper *statusText() {
  switch (sys.status) {
    case ST_SAMPLING: return F("SAMP");
    case ST_SEEKING:  return F("SEEK");
    case ST_CLIMBING: return F("CLIMB");
    case ST_DONE:     return F("DONE");
    default:          return F("IDLE");
  }
}

void displayService() {
  unsigned long now = millis();
  if (now - lastDraw < DISPLAY_MS) return;
  lastDraw = now;

  d.clearDisplay();
  d.setTextSize(1);
  d.setTextColor(SSD1306_WHITE);

  d.setCursor(0, 0);
  d.print(F("MODE:"));
  d.print(modeText());
  d.print(F(" "));
  d.print(statusText());

  d.setCursor(0, 14);
  d.print(F("DIFF "));
  d.print(sys.last.diffV, 2);
  d.print(F("V"));

  d.setCursor(0, 28);
  d.print(F("MAX "));
  d.print(sys.maxDiff, 2);
  d.print(F("V"));

  d.setCursor(0, 42);
  d.print(F("ON "));
  d.print(sys.last.onV, 2);
  d.print(F(" OFF "));
  d.print(sys.last.offV, 2);

  d.display();
}
