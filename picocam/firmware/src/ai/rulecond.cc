#include "rulecond.h"

#include <cstdlib>

#include "core/util.h"
#include "textvote.h"

Cond parse_cond(const json &j) {
    Cond c;
    c.name = jget<std::string>(j, "name", "");
    c.op = jget<std::string>(j, "op", "exists");
    auto it = j.find("values");
    if (it != j.end() && it->is_array()) {
        for (auto &v : *it) {
            if (v.is_string()) c.values.push_back(v.get<std::string>());
            else if (v.is_number()) c.values.push_back(v.dump());
        }
    }
    c.fuzzy = jget<float>(j, "fuzzy", 0.f);
    return c;
}

bool cond_match(const Cond &c, bool have, const std::string &v) {
    if (c.op == "exists") return have;
    if (c.op == "missing") return !have;
    if (!have) return false;
    if (c.op == "gt" || c.op == "lt") {
        char *e1 = nullptr, *e2 = nullptr;
        if (c.values.empty()) return false;
        double a = strtod(v.c_str(), &e1), b = strtod(c.values[0].c_str(), &e2);
        if (e1 == v.c_str() || e2 == c.values[0].c_str()) return false;  // not numbers
        return c.op == "gt" ? a > b : a < b;
    }
    std::string low = to_lower(v);
    bool hit = false;
    for (auto &x : c.values) {
        std::string w = to_lower(x);
        if (c.op == "contains") hit |= low.find(w) != std::string::npos;
        else if (c.op == "starts_with") hit |= starts_with(low, w);
        // fuzzy: tolerate that many misread characters (look-alikes such as 0/O or 8/B count for less)
        else hit |= w == low || (c.fuzzy > 0 && text_distance(x, v) <= c.fuzzy + 0.01f);
    }
    return c.op == "not_in" ? !hit : hit;
}

std::vector<uint8_t> parse_hours(const json &j) {
    std::vector<uint8_t> out;
    if (!j.is_array() || j.size() != 168) return out;
    for (auto &h : j) out.push_back(h.is_number() && h.get<int>() != 0);
    return out;
}

bool hour_on(const std::vector<uint8_t> &hours, int slot) {
    return hours.size() != 168 || slot < 0 || slot >= 168 || hours[slot];
}
