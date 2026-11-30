#include "serial_console.h"
#include <stdlib.h>
#include <string.h>
#include "config.h"
#include "state.h"
#include "measurement.h"
#include "motor.h"
#include "auto_climb.h"
#include "scan.h"
#include "recover_max.h"
#include "telemetry.h"
#include "control.h"

static char line[80];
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
  telemetryManual(millis(), measurementLedOn() || measurementBusy(),
                  motorManualBusy() ? motorActiveDir() : 0,
                  motorPulseFreqHz(), motorPulseDutyPct(), motorPulseWidthUs());
}

static bool manualAllowed() {
  return sys.status == ST_IDLE || sys.status == ST_DONE;
}

static bool motionBusy() {
  return scanActive() || recoverActive();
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
    if (scanActive()) {
      scanStop();
    } else if (recoverActive()) {
      recoverStop();
    } else {
      autoClimbStop(1);
      motorStop();
      measurementCancel();
      sys.status = ST_IDLE;
    }
    if (measurementLedOn()) {
      measurementSetLedOn(false);
      telemetryLed(millis(), false);
    }
    reportManual();
    telemetryStatus();
    telemetryAck(ackText);
  } else if (strcmp(name, "START") == 0) {
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else {
      runActiveMode(1);
      telemetryAck(ackText);
    }
  } else if (strcmp(name, "SAMPLE") == 0) {
    if (motionBusy() || measurementLedOn() || motorBusy() || !manualAllowed() || !measurementStartManual()) {
      telemetryErr("BUSY");
    } else {
      reportManual();
      telemetryAck(ackText);
    }
  } else if (strcmp(name, "FREQ") == 0) {
    char *arg = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (arg != NULL) {
      motorSetPulseConfig((float)atof(arg), motorPulseDutyPct());
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "SCFG") == 0) {
    char *a1 = strtok(NULL, " ");
    char *a2 = strtok(NULL, " ");
    char *a3 = strtok(NULL, " ");
    char *a4 = strtok(NULL, " ");
    char *a5 = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (a1 == NULL || a2 == NULL || a3 == NULL || a4 == NULL || a5 == NULL) {
      telemetryErr(ackText);
    } else {
      float R = (float)atof(a1);
      float C = (float)atof(a2);
      float X = (float)atof(a3);
      float Fdem = (float)atof(a4);
      uint16_t Nsamp = (uint16_t)strtoul(a5, NULL, 10);
      if (R <= 0.0f || C <= 0.0f || X <= 0.0f || Fdem <= 0.0f || Nsamp == 0) {
        telemetryErr(ackText);
      } else {
        float fset = 1.0f / (R * C * X);
        float settle = 1000000.0f / fset;
        float half = 1000000.0f / (2.0f * Fdem);
        if (fset <= 2.0f * Fdem || settle >= half) {
          telemetryErr("SAMPLE");
        } else {
          measurementSetRC(R, C, X, Fdem, Nsamp);
          telemetryAck(ackText);
        }
      }
    }
  } else if (strcmp(name, "ACFG") == 0) {
    char *a1 = strtok(NULL, " ");
    char *a2 = strtok(NULL, " ");
    char *a3 = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (a1 == NULL || a2 == NULL || a3 == NULL) {
      telemetryErr(ackText);
    } else {
      uint8_t manualN = (uint8_t)strtoul(a1, NULL, 10);
      uint8_t seekN = (uint8_t)strtoul(a2, NULL, 10);
      uint32_t seekUs = strtoul(a3, NULL, 10);
      if (manualN < 1 || manualN > MANUAL_SAMPLE_MAX || seekN < 1 || seekN > SEEK_RUNS_MAX ||
          seekUs < CLIMB_MIN_US || seekUs > SEEK_MAX_US) {
        telemetryErr(ackText);
      } else {
        measurementSetManualCount(manualN);
        autoClimbSetSeekConfig(seekN, seekUs);
        telemetryAutoConfig(millis(), manualN, seekN, seekUs);
        telemetryAck(ackText);
      }
    }
  } else if (strcmp(name, "DUTY") == 0) {
    char *arg = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (arg != NULL) {
      motorSetPulseConfig(motorPulseFreqHz(), (uint8_t)atoi(arg));
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "WIDTH") == 0) {
    char *arg = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (arg != NULL) {
      motorSetPulseWidthUs((uint32_t)strtoul(arg, NULL, 10));
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "SCAN") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL && strcmp(arg, "START") == 0) {
      char *modeArg = strtok(NULL, " ");
      char *stepsArg = strtok(NULL, " ");
      unsigned long modeValue = modeArg != NULL ? strtoul(modeArg, NULL, 10) : SCAN_MODE_BOTH;
      unsigned long stepsValue = stepsArg != NULL ? strtoul(stepsArg, NULL, 10) : SCAN_PASS_STEPS_N;
      if (modeValue < SCAN_MODE_UP_DOWN || modeValue > SCAN_MODE_BOTH ||
          stepsValue < 1 || stepsValue > SCAN_PASS_STEPS_MAX) {
        telemetryErr("ARGS");
      } else if (!scanStart((uint8_t)modeValue, (uint16_t)stepsValue)) {
        telemetryErr("BUSY");
      } else {
        telemetryAck(ackText);
      }
    } else if (arg != NULL && strcmp(arg, "STOP") == 0) {
      if (!scanStop()) {
        telemetryErr("OFF");
      } else {
        telemetryAck(ackText);
      }
    } else if (arg == NULL) {
      Serial.print(F("ACK,SCAN,"));
      Serial.print(scanActive() ? F("ACTIVE") : F("IDLE"));
      Serial.print(F(","));
      Serial.print(scanId());
      Serial.print(F(","));
      Serial.print(scanSampleCount());
      Serial.print(F(","));
      Serial.print(scanMode());
      Serial.print(F(","));
      Serial.println(scanPassSteps());
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "LED") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg == NULL) {
      Serial.print(F("ACK,LED,"));
      Serial.println(measurementLedOn() ? F("ON") : F("OFF"));
    } else if (strcmp(arg, "ON") == 0) {
      if (motionBusy() || !manualAllowed() || measurementBusy() || motorBusy() ||
          !measurementSetLedOn(true)) {
        telemetryErr("BUSY");
      } else {
        telemetryLed(millis(), true);
        reportManual();
        telemetryAck(ackText);
      }
    } else if (strcmp(arg, "OFF") == 0) {
      bool ledWasOn = measurementLedOn();
      measurementSetLedOn(false);
      if (ledWasOn) telemetryLed(millis(), false);
      reportManual();
      telemetryAck(ackText);
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "RECOVER") == 0) {
    char *arg = strtok(NULL, " ");
    if (arg != NULL && strcmp(arg, "START") == 0) {
      char *a1 = strtok(NULL, " ");
      char *a2 = strtok(NULL, " ");
      char *a3 = strtok(NULL, " ");
      char *a4 = strtok(NULL, " ");
      char *a5 = strtok(NULL, " ");
      char *a6 = strtok(NULL, " ");
      char *a7 = strtok(NULL, " ");
      char *a8 = strtok(NULL, " ");
      char *a9 = strtok(NULL, " ");
      char *a10 = strtok(NULL, " ");
      char *a11 = strtok(NULL, " ");
      if (a1 == NULL || a2 == NULL || a3 == NULL || a4 == NULL) {
        telemetryErr(ackText);
      } else {
        char *end = NULL;
        double targetValue = strtod(a1, &end);
        bool argsValid = a1 != end && *end == '\0';
        end = NULL;
        double kpValue = strtod(a2, &end);
        argsValid = argsValid && a2 != end && *end == '\0';
        end = NULL;
        double upDutyValue = strtod(a3, &end);
        argsValid = argsValid && a3 != end && *end == '\0';
        end = NULL;
        double downDutyValue = strtod(a4, &end);
        argsValid = argsValid && a4 != end && *end == '\0';
        double toleranceValue = 5.0;
        if (a5 != NULL) {
          end = NULL;
          toleranceValue = strtod(a5, &end);
          argsValid = argsValid && a5 != end && *end == '\0';
        }
        char *stepsEnd = NULL;
        unsigned long maxStepsValue = a6 != NULL ? strtoul(a6, &stepsEnd, 10) : 120;
        if (a6 != NULL) argsValid = argsValid && a6 != stepsEnd && *stepsEnd == '\0';
        char *filterEnd = NULL;
        unsigned long filterSamplesValue = a7 != NULL ? strtoul(a7, &filterEnd, 10) : RECOVER_NOISE_SAMPLES_N;
        if (a7 != NULL) argsValid = argsValid && a7 != filterEnd && *filterEnd == '\0';
        end = NULL;
        double kiValue = a8 != NULL ? strtod(a8, &end) : RECOVER_KI_DEFAULT;
        if (a8 != NULL) argsValid = argsValid && a8 != end && *end == '\0';
        end = NULL;
        double kdValue = a9 != NULL ? strtod(a9, &end) : RECOVER_KD_DEFAULT;
        if (a9 != NULL) argsValid = argsValid && a9 != end && *end == '\0';
        char *intervalEnd = NULL;
        unsigned long intervalValue = a10 != NULL ? strtoul(a10, &intervalEnd, 10) : RECOVER_PID_INTERVAL_MS;
        if (a10 != NULL) argsValid = argsValid && a10 != intervalEnd && *intervalEnd == '\0';
        char *stableEnd = NULL;
        unsigned long stableValue = a11 != NULL ? strtoul(a11, &stableEnd, 10) : RECOVER_STABLE_STEPS_N;
        if (a11 != NULL) argsValid = argsValid && a11 != stableEnd && *stableEnd == '\0';
        if (!argsValid || targetValue <= 0.0 || kpValue < 0.0 || kiValue < 0.0 || kdValue < 0.0 ||
            upDutyValue < 0.0 || upDutyValue > RECOVER_DUTY_LIMIT ||
            downDutyValue < 0.0 || downDutyValue > RECOVER_DUTY_LIMIT ||
            toleranceValue < 0.0 || maxStepsValue < 1 || maxStepsValue > 65535 ||
            filterSamplesValue < 1 || filterSamplesValue > RECOVER_NOISE_SAMPLES_MAX ||
            intervalValue > 1000 || stableValue < 1 || stableValue > RECOVER_NOISE_SAMPLES_MAX) {
          telemetryErr("ARGS");
        } else {
          bool ledWasOn = measurementLedOn();
          if (!recoverStart((float)targetValue, (float)kpValue, (float)upDutyValue,
                            (float)downDutyValue, (float)toleranceValue, (uint16_t)maxStepsValue,
                            (uint8_t)filterSamplesValue, (float)kiValue, (float)kdValue,
                            (uint16_t)intervalValue, (uint8_t)stableValue)) {
            telemetryErr("BUSY");
          } else {
            if (ledWasOn) telemetryLed(millis(), false);
            reportManual();
            telemetryAck(ackText);
          }
        }
      }
    } else if (arg != NULL && strcmp(arg, "STOP") == 0) {
      if (!recoverStop()) {
        telemetryErr("OFF");
      } else {
        telemetryAck(ackText);
      }
    } else if (arg == NULL) {
      Serial.print(F("ACK,RECOVER,"));
      Serial.print(recoverActive() ? F("ACTIVE") : F("IDLE"));
      Serial.print(F(","));
      Serial.print(recoverId());
      Serial.print(F(","));
      Serial.print(recoverStepCount());
      Serial.print(F(","));
      Serial.println(recoverPulseUs());
    } else {
      telemetryErr(ackText);
    }
  } else if (strcmp(name, "MOTOR") == 0) {
    char *arg = strtok(NULL, " ");
    if (motionBusy() || measurementLedOn()) {
      telemetryErr("BUSY");
    } else if (arg != NULL && strcmp(arg, "OFF") == 0) {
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
    if (motionBusy()) {
      telemetryErr("BUSY");
    } else if (arg == NULL) {
      Serial.print(F("ACK,MODE,"));
      Serial.println(sys.mode == MODE_HILL ? F("HILL") : F("SAMPLE"));
    } else if (strcmp(arg, "SAMPLE") == 0 || strcmp(arg, "HILL") == 0) {
      bool ledWasOn = measurementLedOn();
      measurementSetLedOn(false);
      if (ledWasOn) telemetryLed(millis(), false);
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
