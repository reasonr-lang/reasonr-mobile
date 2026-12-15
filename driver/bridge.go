package mobile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// bridge is the driver's side of the app's test bridge (the runtime's
// bridge.ts): the app asks it for commands and posts what it sees.
type bridge struct {
	ln    net.Listener
	srv   *http.Server
	cmds  chan command
	hello chan struct{}
	once  sync.Once

	mu      sync.Mutex
	next    int
	replies map[int]chan reply
	subs    map[*sub]bool
	thrown  map[int][]string // by generation
}

type command struct {
	ID   int            `json:"id"`
	Op   string         `json:"op"`
	Args map[string]any `json:"args"`
}

type reply struct {
	ID     int             `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  string          `json:"error"`
}

// event is what the app saw: an answer of the app API, or an exception it
// did not catch.
type event struct {
	Kind    string `json:"kind"`
	Gen     int    `json:"gen"`
	Method  string `json:"method"`
	URL     string `json:"url"`
	Status  int    `json:"status"`
	Body    string `json:"body"`
	Message string `json:"message"`
}

// sub waits for an answer of the app API.
type sub struct {
	min   int // the first generation it takes
	match func(method, url string) bool
	got   chan event
}

func startBridge() (*bridge, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	b := &bridge{ln: ln, cmds: make(chan command), hello: make(chan struct{}),
		replies: map[int]chan reply{}, subs: map[*sub]bool{}, thrown: map[int][]string{}}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /next", b.serveNext)
	mux.HandleFunc("POST /done", b.serveDone)
	mux.HandleFunc("POST /event", b.serveEvent)
	b.srv = &http.Server{Handler: mux}
	go func() { _ = b.srv.Serve(ln) }()
	return b, nil
}

func (b *bridge) port() int { return b.ln.Addr().(*net.TCPAddr).Port }

func (b *bridge) close() { _ = b.srv.Close() }

// serveNext gives the app the next command, or nothing after a while (a
// long poll).
func (b *bridge) serveNext(w http.ResponseWriter, r *http.Request) {
	b.once.Do(func() { close(b.hello) })
	select {
	case c := <-b.cmds:
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(c)
	case <-time.After(20 * time.Second):
		w.WriteHeader(http.StatusNoContent)
	case <-r.Context().Done():
	}
}

func (b *bridge) serveDone(w http.ResponseWriter, r *http.Request) {
	var rp reply
	if err := json.NewDecoder(r.Body).Decode(&rp); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	b.mu.Lock()
	ch := b.replies[rp.ID]
	delete(b.replies, rp.ID)
	b.mu.Unlock()
	if ch != nil {
		ch <- rp
	}
	w.WriteHeader(http.StatusNoContent)
}

func (b *bridge) serveEvent(w http.ResponseWriter, r *http.Request) {
	var e event
	if err := json.NewDecoder(r.Body).Decode(&e); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	b.mu.Lock()
	switch e.Kind {
	case "thrown":
		b.thrown[e.Gen] = append(b.thrown[e.Gen], e.Message)
	case "response":
		for s := range b.subs {
			if e.Gen >= s.min && s.match(e.Method, e.URL) {
				delete(b.subs, s)
				s.got <- e
				break
			}
		}
	}
	b.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
}

// waitHello waits until the app asks for its first command.
func (b *bridge) waitHello(ctx context.Context, timeout time.Duration) error {
	select {
	case <-b.hello:
		return nil
	case <-time.After(timeout):
		return errors.New("the app did not reach the test bridge: is it built with the runtime's Root, and is the engine in test mode?")
	case <-ctx.Done():
		return ctx.Err()
	}
}

// call runs an op in the app and gives its result.
func (b *bridge) call(op string, args map[string]any, timeout time.Duration, out any) error {
	b.mu.Lock()
	b.next++
	id := b.next
	ch := make(chan reply, 1)
	b.replies[id] = ch
	b.mu.Unlock()
	fail := func(err error) error {
		b.mu.Lock()
		delete(b.replies, id)
		b.mu.Unlock()
		return err
	}
	if args == nil {
		args = map[string]any{}
	}
	select {
	case b.cmds <- command{ID: id, Op: op, Args: args}:
	case <-time.After(timeout):
		return fail(fmt.Errorf("the app took no command %s: is it still running?", op))
	}
	select {
	case rp := <-ch:
		if rp.Error != "" {
			return errors.New(rp.Error)
		}
		if out != nil && len(rp.Result) > 0 {
			return json.Unmarshal(rp.Result, out)
		}
		return nil
	case <-time.After(timeout):
		return fail(fmt.Errorf("the app did not answer %s", op))
	}
}

// expect waits for an answer of the app API from the generation min on.
func (b *bridge) expect(min int, match func(method, url string) bool) *sub {
	s := &sub{min: min, match: match, got: make(chan event, 1)}
	b.mu.Lock()
	b.subs[s] = true
	b.mu.Unlock()
	return s
}

func (b *bridge) drop(s *sub) {
	b.mu.Lock()
	delete(b.subs, s)
	b.mu.Unlock()
}

// thrownSince are the exceptions of the generations from min on.
func (b *bridge) thrownSince(min int) []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	var out []string
	for g, msgs := range b.thrown {
		if g >= min {
			out = append(out, msgs...)
		}
	}
	return out
}

// response is an answer of the app API the bridge saw (places.Response).
type response struct{ e event }

func (r response) Status() int           { return r.e.Status }
func (r response) Body() ([]byte, error) { return []byte(r.e.Body), nil }

// local is the address the app reaches the machine's port at: the
// emulator's loopback is forwarded to the machine's (adb reverse), the
// simulator shares it.
func local(port int) string { return fmt.Sprintf("http://localhost:%d", port) }

// portOf is the port of an address.
func portOf(url string) string {
	url = strings.TrimSuffix(url, "/")
	return url[strings.LastIndex(url, ":")+1:]
}
