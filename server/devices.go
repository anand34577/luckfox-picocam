package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"
)

type Device struct {
	ID       string          `json:"id"`
	Profile  string          `json:"profile"`
	IP       string          `json:"ip"`
	LastSeen int64           `json:"last_seen"`
	Online   bool            `json:"online"`
	Status   json.RawMessage `json:"status"`
	// MediaMTX path names for the browser player (WebRTC/WHEP)
	CleanPath   string `json:"clean_path"`
	OverlayPath string `json:"overlay_path"`
}

type Devices struct {
	mu       sync.Mutex
	store    *Store
	devices  map[string]*Device
	mediamtx string            // MediaMTX API base, e.g. http://127.0.0.1:9997 ("" = disabled)
	logins   map[string]string // camera IP -> user:password for its RTSP streams (flag -cameras)

	relayMu sync.Mutex // one registration round at a time; never held together with mu
	relayed map[string]relayPath
}

type relayPath struct {
	source  string
	checked time.Time
}

// parseCameras reads "192.168.1.64=viewer:secret,192.168.1.65=viewer:other". A login belongs to one address on purpose:
// heartbeats need no key, so a login for "all cameras" could be collected by anything on the network that sends one.
func parseCameras(s string) (map[string]string, error) {
	out := map[string]string{}
	for _, part := range strings.Split(s, ",") {
		if part = strings.TrimSpace(part); part == "" {
			continue
		}
		ip, login, ok := strings.Cut(part, "=")
		if !ok || net.ParseIP(ip) == nil || !strings.Contains(login, ":") {
			return nil, fmt.Errorf("-cameras: expected <ip>=<user>:<password>[,...]")
		}
		out[ip] = login
	}
	return out, nil
}

func NewDevices(s *Store, mediamtxAPI string, logins map[string]string) *Devices {
	d := &Devices{store: s, devices: map[string]*Device{}, mediamtx: strings.TrimRight(mediamtxAPI, "/"),
		logins: logins, relayed: map[string]relayPath{}}
	rows, err := s.db.Query(`SELECT id, COALESCE(profile,''), COALESCE(ip,''), COALESCE(last_seen,0), COALESCE(status,'{}') FROM devices`)
	if err == nil {
		for rows.Next() {
			var dev Device
			var st string
			rows.Scan(&dev.ID, &dev.Profile, &dev.IP, &dev.LastSeen, &st)
			dev.Status = json.RawMessage(st)
			dev.CleanPath, dev.OverlayPath = pathNames(dev.ID)
			d.devices[dev.ID] = &dev
		}
		rows.Close()
	}
	// re-register known streams once MediaMTX is up
	go func() {
		time.Sleep(2 * time.Second)
		for _, dev := range d.List() {
			d.registerStreams(dev)
		}
	}()
	return d
}

func pathNames(id string) (string, string) {
	safe := strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' {
			return r
		}
		return '_'
	}, id)
	return safe + "_clean", safe + "_overlay"
}

// Heartbeat records a device status report and makes sure its streams are available to browsers.
func (d *Devices) Heartbeat(raw []byte, remoteIP string) (*Device, error) {
	var hb struct {
		DeviceID string `json:"device_id"`
		Profile  string `json:"profile"`
		IP       string `json:"ip"`
	}
	if err := json.Unmarshal(raw, &hb); err != nil || hb.DeviceID == "" {
		return nil, fmt.Errorf("bad heartbeat")
	}
	if len(hb.DeviceID) > 64 {
		return nil, fmt.Errorf("device_id is too long")
	}
	if net.ParseIP(hb.IP) == nil { // the address ends up in a stream URL: nothing but an IP is accepted
		hb.IP = remoteIP
	}
	now := time.Now().UnixMilli()
	d.mu.Lock()
	defer d.mu.Unlock()
	dev := d.devices[hb.DeviceID]
	if dev == nil {
		dev = &Device{ID: hb.DeviceID}
		dev.CleanPath, dev.OverlayPath = pathNames(dev.ID)
		d.devices[hb.DeviceID] = dev
	}
	dev.Profile, dev.IP, dev.LastSeen, dev.Online, dev.Status = hb.Profile, hb.IP, now, true, json.RawMessage(raw)
	d.store.db.Exec(`INSERT INTO devices(id, profile, ip, last_seen, status) VALUES(?,?,?,?,?)
		ON CONFLICT(id) DO UPDATE SET profile=excluded.profile, ip=excluded.ip, last_seen=excluded.last_seen,
		status=excluded.status`, dev.ID, dev.Profile, dev.IP, now, string(raw))
	cp := *dev
	go d.registerStreams(cp) // a slow or missing relay must not hold up the cameras
	return &cp, nil
}

func (d *Devices) List() []Device {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := make([]Device, 0, len(d.devices))
	now := time.Now().UnixMilli()
	for _, dev := range d.devices {
		dev.Online = now-dev.LastSeen < 35_000
		out = append(out, *dev)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

// streamSources lists what the relay should pull from a camera. PicoCam offers a full-size and a light stream; the older
// edge program a clean one and one with boxes drawn in. Both pairs use the same two path names.
func (d *Devices) streamSources(dev Device) map[string]string {
	var st struct {
		Port    int               `json:"rtsp_port"`
		Streams map[string]string `json:"streams"`
	}
	json.Unmarshal(dev.Status, &st)
	first, second := "/live/clean", "/live/overlay"
	if st.Streams["main"] != "" {
		first, second = "/live/main", "/live/sub"
	}
	u := url.URL{Scheme: "rtsp", Host: dev.IP}
	if strings.Contains(dev.IP, ":") {
		u.Host = "[" + dev.IP + "]"
	}
	if st.Port > 0 && st.Port < 65536 && st.Port != 554 {
		u.Host += fmt.Sprintf(":%d", st.Port)
	}
	if user, pass, ok := strings.Cut(d.logins[dev.IP], ":"); ok {
		u.User = url.UserPassword(user, pass)
	}
	at := func(p string) string { v := u; v.Path = p; return v.String() }
	return map[string]string{dev.CleanPath: at(first), dev.OverlayPath: at(second)}
}

// registerStreams adds/updates on-demand MediaMTX paths pulling the device's RTSP streams.
func (d *Devices) registerStreams(dev Device) {
	if d.mediamtx == "" || dev.IP == "" || !d.relayMu.TryLock() {
		return // another round is running; the next heartbeat is ten seconds away
	}
	defer d.relayMu.Unlock()
	for path, src := range d.streamSources(dev) {
		if old, ok := d.relayed[path]; ok && old.source == src {
			if time.Since(old.checked) < 30*time.Second {
				continue
			}
			// a restarted relay has forgotten its paths
			code := mediamtxCall("GET", d.mediamtx+"/v3/config/paths/get/"+path, nil)
			if code == 0 {
				return
			}
			if code != http.StatusNotFound {
				d.relayed[path] = relayPath{src, time.Now()}
				continue
			}
		}
		body, _ := json.Marshal(map[string]any{"source": src, "sourceOnDemand": true, "rtspTransport": "tcp",
			"sourceOnDemandCloseAfter": "20s"})
		code := mediamtxCall("POST", d.mediamtx+"/v3/config/paths/add/"+path, body)
		if code == 0 {
			return // the relay does not answer: do not wait for it once per path
		}
		if code/100 != 2 {
			code = mediamtxCall("PATCH", d.mediamtx+"/v3/config/paths/patch/"+path, body)
		}
		if code/100 == 2 {
			d.relayed[path] = relayPath{src, time.Now()}
			log.Printf("relay: stream %s of %s is ready", path, dev.IP) // never the URL: it holds the camera login
		}
	}
}

var relayClient = http.Client{Timeout: 3 * time.Second}

// mediamtxCall returns the HTTP status, or 0 when the relay cannot be reached.
func mediamtxCall(method, url string, body []byte) int {
	req, err := http.NewRequest(method, url, bytes.NewReader(body))
	if err != nil {
		return 0
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := relayClient.Do(req)
	if err != nil {
		return 0
	}
	resp.Body.Close()
	return resp.StatusCode
}
