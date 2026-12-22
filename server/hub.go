package main

import (
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	maxWSClients = 64   // live dashboard tabs; each one costs a socket, a 64-message queue and a goroutine
	maxWSFrame   = 1024 // the dashboard never sends anything, so anything bigger is not a dashboard
)

// Hub pushes live messages ({"kind": "event"|"device", "data": ...}) to every dashboard tab.
type Hub struct {
	mu      sync.Mutex
	clients map[*websocket.Conn]chan []byte
	only    map[*websocket.Conn]string // optional ?type= filter: only events of this type (device messages always pass)
	up      websocket.Upgrader
}

func NewHub(corsOrigin string) *Hub {
	h := &Hub{clients: map[*websocket.Conn]chan []byte{}, only: map[*websocket.Conn]string{}}
	h.up = websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return originAllowed(r, corsOrigin) }}
	return h
}

// originAllowed is the WebSocket half of the CORS decision. A browser always sends Origin, and any
// page it carries can open a socket to this server, so the rule has to be as strict as the HTTP one:
// the dashboard served from this address, or whatever -cors-origin names explicitly. Clients that
// are not browsers (the camera, curl, a script) send no Origin and stay welcome.
func originAllowed(r *http.Request, corsOrigin string) bool {
	if corsOrigin == "*" {
		return true
	}
	o := r.Header.Get("Origin")
	if o == "" {
		return true
	}
	if strings.EqualFold(o, corsOrigin) {
		return true
	}
	u, err := url.Parse(o)
	return err == nil && strings.EqualFold(u.Host, r.Host)
}

func (h *Hub) Broadcast(kind string, data any) {
	b, err := json.Marshal(map[string]any{"kind": kind, "data": data})
	if err != nil {
		return
	}
	evType := ""
	if e, ok := data.(*EventRow); ok && kind == "event" {
		evType = e.Type
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for c, ch := range h.clients {
		if want := h.only[c]; want != "" && evType != "" && want != evType {
			continue
		}
		select {
		case ch <- b:
		default: // slow client: drop rather than block ingest
		}
	}
}

func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request) {
	h.mu.Lock()
	full := len(h.clients) >= maxWSClients
	h.mu.Unlock()
	if full {
		http.Error(w, "too many live connections", http.StatusServiceUnavailable)
		return
	}
	c, err := h.up.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	c.SetReadLimit(maxWSFrame)
	ch := make(chan []byte, 64)
	h.mu.Lock()
	h.clients[c] = ch
	if t := r.URL.Query().Get("type"); t == "face" || t == "vehicle" {
		h.only[c] = t
	}
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		delete(h.clients, c)
		delete(h.only, c)
		h.mu.Unlock()
		c.Close()
	}()
	go func() { // reader: only to notice disconnects
		for {
			if _, _, err := c.ReadMessage(); err != nil {
				c.Close()
				return
			}
		}
	}()
	ping := time.NewTicker(25 * time.Second)
	defer ping.Stop()
	for {
		select {
		case b := <-ch:
			c.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err := c.WriteMessage(websocket.TextMessage, b); err != nil {
				return
			}
		case <-ping.C:
			c.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err := c.WriteMessage(websocket.PingMessage, nil); err != nil {
				log.Printf("ws ping: %v", err)
				return
			}
		}
	}
}
