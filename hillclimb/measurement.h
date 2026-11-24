#pragma once

#include <Arduino.h>
#include "state.h"

void measurementInit();
void measurementStart();
bool measurementBusy();
void measurementService();
void measurementCancel();
Reading measurementLast();
