package mobile

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/reasonr-lang/reasonr-web/driver/places"
)

// app plays the runtime's side of the bridge: it asks for commands and
// answers each with answer.
func app(t *testing.T, b *bridge, answer func(c command) any) chan struct{} {
	t.Helper()
	stop := make(chan struct{})
	base := fmt.Sprintf("http://127.0.0.1:%d", b.port())
	go func() {
		for {
			select {
			case <-stop:
				return
			default:
			}
			resp, err := http.Get(base + "/next")
			if err != nil {
				return
			}
			var c command
			ok := resp.StatusCode == 200 && json.NewDecoder(resp.Body).Decode(&c) == nil
			resp.Body.Close()
			if !ok {
				continue
			}
			post(base+"/done", map[string]any{"id": c.ID, "result": answer(c)})
		}
	}()
	return stop
}

func post(url string, body any) {
	b, _ := json.Marshal(body)
	if resp, err := http.Post(url, "application/json", bytes.NewReader(b)); err == nil {
		resp.Body.Close()
	}
}

// TestBridge: the driver's commands reach the app and come back with their
// results; an answer of the app API reaches the page that waits for it,
// and not one of an earlier generation; the exceptions are the page's.
func TestBridge(t *testing.T) {
	b, err := startBridge()
	if err != nil {
		t.Fatal(err)
	}
	defer b.close()
	gen := 0
	stop := app(t, b, func(c command) any {
		switch c.Op {
		case "reset":
			gen++
			return gen
		case "hasInput":
			return c.Args["label"] == "input:F.name"
		}
		return nil
	})
	defer close(stop)
	if err := b.waitHello(t.Context(), 5*time.Second); err != nil {
		t.Fatal(err)
	}
	d := &device{b: b, timeout: 5 * time.Second}
	p, err := d.open(t.Context(), places.Session{})
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()
	if ok, err := p.HasInput("input:F.name"); err != nil || !ok {
		t.Errorf("hasInput: %v %v", ok, err)
	}
	if ok, _ := p.HasInput("input:F.other"); ok {
		t.Error("hasInput of another label")
	}

	base := fmt.Sprintf("http://127.0.0.1:%d", b.port())
	resp, err := p.Expect(func(method, url string) bool { return method == "GET" && url == "http://e/app/A/S" }, func() error {
		// An answer of the page before (generation 0) is not this page's.
		post(base+"/event", event{Kind: "response", Gen: 0, Method: "GET", URL: "http://e/app/A/S", Status: 500, Body: "old"})
		post(base+"/event", event{Kind: "response", Gen: 1, Method: "GET", URL: "http://e/app/A/S", Status: 200, Body: `{"nodes":{}}`})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if body, _ := resp.Body(); resp.Status() != 200 || string(body) != `{"nodes":{}}` {
		t.Errorf("the answer: %d %s", resp.Status(), body)
	}
	post(base+"/event", event{Kind: "thrown", Gen: 0, Message: "old"})
	post(base+"/event", event{Kind: "thrown", Gen: 1, Message: "boom"})
	if got := p.Thrown(); len(got) != 1 || got[0] != "boom" {
		t.Errorf("thrown: %v", got)
	}
}
