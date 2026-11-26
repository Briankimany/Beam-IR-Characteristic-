#pragma once

#include <Arduino.h>

struct Reading {
  float onV;
  float offV;
  float diffV;
  float transitionV;
  bool valid;
};

enum Mode { MODE_SAMPLE, MODE_HILL };
enum Status { ST_IDLE, ST_SAMPLING, ST_SEEKING, ST_CLIMBING, ST_DONE, ST_SCANNING, ST_RECOVERING };

struct SystemState {
  Mode mode;
  Status status;
  Reading last;
  float maxDiff;
  bool maxSet;
  unsigned long captureId;
};

extern SystemState sys;

void statePushReading(float v);
