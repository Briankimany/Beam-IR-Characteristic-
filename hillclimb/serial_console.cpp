#include "serial_console.h"
#include <stdlib.h>
#include <string.h>
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "auto_climb.h"
#include "telemetry.h"
#include "control.h"

static char line[32];
static uint8_t len = 0;

static void trim(char *s) {
  char *p = s;
  while (*p == ' ' || *p == '\t') p++;
  if (p != s) memmove(s, p, strlen(p) + 1);
  int n = strlen(s);
  while (n > 0 && (s[n - 1] == ' ' || s[n - 1] == '\t')) {
    s[--n] = '\0';
  }
}

static void reportManual() {
  telemetryManual(millis(), measurementBusy(), motorManualBusy() ? motorActiveDir() : 0,
                  motorPulseFreqHz(), motorPulseDutyPct(), motorPulseWidthUs());
}

static bool manualAllowed() {
  return sys.status == ST_IDLE || sys.status == ST_DONE;
}

static void handle(char *cmd) {
  trim(cmd);
  for (char *p = cmd; *p; p++) {
    if (*p >= 'a' && *p <= 'z') *p -= 32;
  }
  if (cmd[0] == '\0') return;

  char ackText[32];
  strncpy(ackText, cmd, sizeof(ackText) - 1);
  ackText[sizeof(ackText) - 1] = '\0';

  char *name = strtok(cmd, " ");
  if (name == NULL) return;

  if (strcmp(name, "HELP") == 0) {
    telemetryHelp();
    telemetryAck(ackText);
  } else if (strcmp(name, "STATUS") == 0) {
    telemetryStatus();
    telemetryAck(ackText);
  } else if (strcmp(name, "STOP") == 0) {
    autoClimbStop(1);
    motorStop();
    measurementCancel();
    sys.status = ST_IDLE;
    reportManual();
    telemetryStatus();
    telemetryAck(ackText);
  } else if (strcmp(name, "START") == 0) {
    runActiveMode(1);
    telemetryAck(ackText);
  } else if (strcmp(name, "SAMPLE") == 0) {
    if (motorBusy() || !manualAllowed() || !measurementStartManual()) {
      telemetryErr("BUSY");
    } else {
      reportManual();
      telemetryAck(ackText);
    }
  } else if (strcmp(name, "FREQ") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL) {
      motorSetPulseConfig(strtoul(arg, NULL, 10), motorPulseDutyPct());
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "DUTY") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL) {
      motorSetPulseConfig(motorPulseFreqHz(), (uint8_t)atoi(arg));
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "WIDTH") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL) {
      motorSetPulseWidthUs((uint32_t)strtoul(arg, NULL, 10));
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "MOTOR") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL && strcmp(arg, "OFF") == 0) {
      motorStop();
      reportManual();
      telemetryAck(ackText);
    } else if (arg != NULL && (strcmp(arg, "A") == 0 || strcmp(arg, "B") == 0)) {
      if (!manualAllowed() || measurementBusy() || motorBusy()) {
        telemetryErr("BUSY");
      } else {
        motorManualPulse(strcmp(arg, "A") == 0 ? 1 : -1);
        reportManual();
        telemetryAck(ackText);
      }
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "MANUAL") == 0) {
    reportManual();
    telemetryAck(ackText);
  } else if (strcmp(name, "MODE") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg == NULL) {
      Serial.print(F("ACK,MODE,"));
      Serial.println(sys.mode == MODE_HILL ? F("HILL") : F("SAMPLE"));
    } else if (strcmp(arg, "SAMPLE") == 0 || strcmp(arg, "HILL") == 0) {
      autoClimbStop(3);
      motorStop();
      measurementCancel();
      sys.mode = (strcmp(arg, "HILL") == 0) ? MODE_HILL : MODE_SAMPLE;
      sys.status = ST_IDLE;
      telemetryMode();
      reportManual();
      telemetryStatus();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else {
    telemetryErr(ackText);
  }
}

void consoleInit() {
}

void consoleService() {
  if (motorManualPulseDone()) {
    reportManual();
  }
  if (measurementManualCaptureDone()) {
    reportManual();
  }

  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      line[len] = '\0';
      if (len > 0) handle(line);
      len = 0;
    } else if (len < sizeof(line) - 1) {
      line[len++] = c;
    }
  }
}
