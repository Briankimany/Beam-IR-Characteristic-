#include "serial_console.h"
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
    telemetryStatus();
    telemetryAck(ackText);
  } else if (strcmp(name, "START") == 0) {
    runActiveMode(1);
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
