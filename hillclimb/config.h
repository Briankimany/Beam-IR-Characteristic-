#pragma once

#define PIN_TRIG     2
#define PIN_MODE_BTN 3
#define PIN_MOD      9
#define PIN_SENS     A0
#define PIN_A        5
#define PIN_B        6
#define PIN_POT      A1

#define DEFAULT_FDEM_HZ      10.0f
#define DEFAULT_SETTLE_X     1.0f
#define DEFAULT_NSAMP         16

#define MOD_HALF_US          50000UL
#define SAMPLE_US            5000UL
#define SAMPLE_N             40
#define MANUAL_SAMPLE_N      5
#define MANUAL_SAMPLE_MAX    10
#define SEEK_RUNS_N          3
#define SEEK_RUNS_MAX        5

#define VREF                 1.1f

#define DIR_PULSE_US         150UL
#define SEEK_MAX_US          50000UL
#define CLIMB_MIN_US         10UL
#define CLIMB_SMOOTH_N   3
#define NOISE_V          0.05f
#define NO_CHANGE_LIMIT  1
#define DESCENT_CONFIRM  1
#define RECOVER_NOISE_SAMPLES_N   3
#define RECOVER_NOISE_SAMPLES_MAX 20
#define RECOVER_DESCENT_DIVISOR   2.5f
#define RECOVER_KP_DEFAULT        0.50f
#define RECOVER_KI_DEFAULT        0.02f
#define RECOVER_KD_DEFAULT        0.00f
#define RECOVER_DUTY_LIMIT        100.0f
#define RECOVER_INTEGRAL_LIMIT    1.00f
#define RECOVER_DERIVATIVE_TAU_S  0.20f
#define RECOVER_DUTY_SMOOTH_S     0.15f
#define RECOVER_PID_INTERVAL_MS   20
#define RECOVER_STABLE_STEPS_N    3
#define RECOVER_UP_PERIOD_US      100000UL
#define RECOVER_DOWN_PERIOD_US    40000UL

#define STAGE_RETURN_BEST  3
#define STAGE_SCAN_UP      4
#define STAGE_SCAN_DOWN    5
#define STAGE_RECOVER_UP   6
#define STAGE_RECOVER_DOWN 7
#define REASON_BEST_REACHED 4
#define RECOVER_TARGET     0
#define RECOVER_STOPPED    1
#define RECOVER_STALL      2
#define RECOVER_MAX_STEPS  3
#define RECOVER_TIMEOUT    4
#define RECOVER_NO_GAINS   5
#define SCAN_COMPLETE      5

#define SCAN_MODE_UP_DOWN  1
#define SCAN_MODE_DOWN_UP  2
#define SCAN_MODE_BOTH     3
#define SCAN_PASS_UP_DOWN  1
#define SCAN_PASS_DOWN_UP  2
#define SCAN_PASS_STEPS_N  10
#define SCAN_PASS_STEPS_MAX 200

#define SCAN_UP_DIR   -1
#define SCAN_DOWN_DIR  1
#define SCAN_PHASE_UP  0
#define SCAN_PHASE_DOWN 1

#define DEBOUNCE_MS 30
