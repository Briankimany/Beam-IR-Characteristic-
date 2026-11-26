#pragma once

#include <Arduino.h>
#include "state.h"

void measurementInit();
bool measurementSetLedOn(bool on);
bool measurementLedOn();
void measurementStart();
bool measurementStartManual();
bool measurementBusy();
bool measurementManualBusy();
bool measurementManualCaptureDone();
void measurementService();
void measurementCancel();
void measurementSetRC(float ROhms, float CFarads, float X, float FdemHz, uint16_t Nsamp);
float measurementFsetHz();
float measurementSettleUs();
float measurementSampleUs();
bool measurementSamplingValid();
void measurementSetManualCount(uint8_t count);
uint8_t measurementManualCount();
Reading measurementLast();
