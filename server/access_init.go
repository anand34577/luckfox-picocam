package main

import "time"

// initAccess prepares the signing secret and the small in-memory helpers of the access layer.
func (a *App) initAccess() {
	a.alerts = newAlerts(a)
	a.janitor = &Janitor{a: a}
	a.secret = a.store.secret()
	a.touched = map[int64]time.Time{}
	a.limiter = &loginLimiter{max: 8, fail: map[string][]time.Time{}}
	a.keyLimiter = &loginLimiter{max: 60, fail: map[string][]time.Time{}} // more room: several programs may share one address
	if a.imageTTL <= 0 {
		a.imageTTL = 24 * time.Hour
	}
}
