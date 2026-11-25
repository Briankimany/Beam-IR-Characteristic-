#pragma once

#define PIN_TRIG     2
#define PIN_MODE_BTN 3
#define PIN_MOD      9
#define PIN_SENS     A0
#define PIN_A        5
#define PIN_B        6
#define PIN_POT      A1

#define MOD_HALF_US 50000UL
#define SAMPLE_US   5000UL
#define SAMPLE_N    40
#define MANUAL_SAMPLE_N 5

#define VREF 1.1f

#define DIR_PULSE_US     5000
#define CLIMB_START_US   2500
#define CLIMB_MIN_US     100
#define CLIMB_SMOOTH_N   3
#define NOISE_V          0.05f
#define NO_CHANGE_LIMIT  3
#define DESCENT_CONFIRM  2

#define STAGE_RETURN_BEST  3
#define REASON_BEST_REACHED 4

#define DISPLAY_MS  100
#define DEBOUNCE_MS 30

#define OLED_W 128
#define OLED_H 64
#define OLED_ADDR 0x3C
