#pragma once

#include <Arduino.h>

void motorInit();
void motorPulse(int dir, unsigned int us);
bool motorBusy();
void motorService();
void motorStop();
