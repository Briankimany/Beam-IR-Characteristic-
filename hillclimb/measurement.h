#pragma once

#include <Arduino.h>
#include "state.h"

void measurementInit();
void measurementStart();
bool measurementStartManual();
bool measurementBusy();
bool measurementManualBusy();
bool measurementManualCaptureDone();
void measurementService();
void measurementCancel();
Reading measurementLast();
