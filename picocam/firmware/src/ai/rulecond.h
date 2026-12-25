#pragma once
// The "only when ..." part of a rule: conditions and the weekly hours. No camera, model or clock in here, so the host
// self-test covers it.
#include <cstdint>
#include <string>
#include <vector>

#include "core/config.h"

// An attribute read from the object, or the current state of a whole-picture model
struct Cond {
    std::string name, op;  // op: exists, missing, in, not_in, contains, starts_with, gt, lt
    std::vector<std::string> values;
    float fuzzy = 0;
};

Cond parse_cond(const json &j);
// have: the value is known; v: the value
bool cond_match(const Cond &c, bool have, const std::string &v);

// 7x24 grid, Sunday first. Anything but a full grid means "always".
std::vector<uint8_t> parse_hours(const json &j);
bool hour_on(const std::vector<uint8_t> &hours, int slot);
