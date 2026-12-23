package mobile

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/reasonr-lang/reasonr-web/driver/places"
)

// device is a phone's app driven by Appium and its test bridge: one page at
// a time (places.Page), as one person holds one phone.
type device struct {
	a       *appium
	b       *bridge
	base    string // the engine's address from the phone
	timeout time.Duration
	// tours: the app's tours start by themselves (--tours).
	tours bool
	mu    sync.Mutex
}

// open is a page of the device, signed in as s: the app as it starts, a new
// generation of the bridge; the device is the page's until it closes.
func (d *device) open(ctx context.Context, s places.Session) (places.Page, error) {
	d.mu.Lock()
	var gen int
	if err := d.b.call("reset", nil, d.timeout, &gen); err != nil {
		d.mu.Unlock()
		return nil, err
	}
	return &page{d: d, s: s, gen: gen}, nil
}

// page is a sign-in on the device (places.Page).
type page struct {
	d      *device
	s      places.Session
	gen    int // the reset's generation: the page's answers are from it on
	closed bool
}

var _ places.TourPage = (*page)(nil)

// Text is the text the location's element shows (a tour's step).
func (p *page) Text(l places.Loc) (string, error) {
	el, err := p.element(l)
	if err != nil {
		return "", err
	}
	return p.d.a.text(el)
}

// Enabled reports whether the location's button may be pressed.
func (p *page) Enabled(l places.Loc) bool {
	el, err := p.element(l)
	if err != nil {
		return false
	}
	v, err := p.d.a.attr(el, "enabled")
	return err == nil && v != "false"
}

// Signal tells the app a place's command ran (a tour's step whose inputs
// a person fills).
func (p *page) Signal(app, screen string, node int) error {
	return p.d.b.call("command", map[string]any{"app": app, "screen": screen, "node": node}, p.d.timeout, nil)
}

func (p *page) Goto(path string) error {
	if err := p.d.b.call("tours", map[string]any{"on": p.d.tours}, p.d.timeout, nil); err != nil {
		return err
	}
	return p.d.b.call("open", map[string]any{"base": p.d.base, "path": path, "session": p.s}, p.d.timeout, nil)
}

func (p *page) Expect(match func(method, url string) bool, act func() error) (places.Response, error) {
	s := p.d.b.expect(p.gen, match)
	if err := act(); err != nil {
		p.d.b.drop(s)
		return nil, err
	}
	select {
	case e := <-s.got:
		return response{e}, nil
	case <-time.After(p.d.timeout):
		p.d.b.drop(s)
		return nil, errors.New("timeout: no answer of the app API")
	}
}

// elements are the elements of a location now.
func (p *page) elements(l places.Loc) []string {
	// A system dialog hides the app from Appium: it goes first.
	if l.Within == nil {
		p.d.a.dismissSystem()
	}
	in := ""
	if l.Within != nil {
		els := p.elements(*l.Within)
		if len(els) == 0 {
			return nil
		}
		in = els[0]
		if l.Within.Last {
			in = els[len(els)-1]
		}
	}
	if l.Holds != "" {
		// A holder of the label (compiler plan 0067): the app's bridge says
		// which of its controls hold it.
		var ids []string
		if err := p.d.b.call("holders", map[string]any{"label": l.Holds}, p.d.timeout, &ids); err != nil {
			return nil
		}
		var out []string
		for _, id := range ids {
			els, err := p.d.a.byLabel(in, id)
			if err == nil {
				out = append(out, els...)
			}
		}
		return p.shown(l, out)
	}
	label := l.Label
	if l.Values != "" {
		label += "|" + l.Values // a control that calls a command: its values in its testID
	}
	els, err := p.d.a.byLabel(in, label)
	if err != nil {
		return nil
	}
	return p.shown(l, els)
}

// shown keeps the elements on the screen when the location asks for them only.
func (p *page) shown(l places.Loc, els []string) []string {
	if !l.Visible {
		return els
	}
	var out []string
	for _, el := range els {
		if p.d.a.displayed(el) {
			out = append(out, el)
		}
	}
	return out
}

// element is the location's element: the first, or the last.
func (p *page) element(l places.Loc) (string, error) {
	els := p.elements(l)
	if len(els) == 0 {
		return "", fmt.Errorf("no %s on the screen", l.Label)
	}
	if l.Last {
		return els[len(els)-1], nil
	}
	return els[0], nil
}

func (p *page) WaitFor(timeout time.Duration, attached bool, locs ...places.Loc) (int, error) {
	if timeout == 0 {
		timeout = p.d.timeout
	}
	scrolled := 0
	for end := time.Now().Add(timeout); ; {
		below := false
		for i, l := range locs {
			els := p.elements(l)
			if len(els) == 0 {
				continue
			}
			if attached || p.d.a.displayed(els[0]) {
				return i, nil
			}
			below = true
		}
		if time.Now().After(end) {
			return -1, fmt.Errorf("timeout: none of %s on the screen", labels(locs))
		}
		// A long screen: an element there but out of view comes into it as
		// the screen scrolls, as a person's thumb brings it; one not there
		// yet may be further down after a while. A scroll's own time is not
		// the wait's: a slow device (an emulator in CI) scrolls for seconds.
		if scrolled < 4 && (below || time.Until(end) < timeout/2) {
			start := time.Now()
			_ = p.d.a.scroll(true)
			end = end.Add(time.Since(start))
			scrolled++
			continue
		}
		time.Sleep(200 * time.Millisecond)
	}
}

func labels(locs []places.Loc) string {
	s := ""
	for i, l := range locs {
		if i > 0 {
			s += ", "
		}
		s += l.Label
	}
	return s
}

func (p *page) Count(l places.Loc) int { return len(p.elements(l)) }

func (p *page) Visible(l places.Loc) bool {
	el, err := p.element(l)
	return err == nil && p.d.a.displayed(el)
}

// Click presses the location's element once it is there, as a person
// waits for a sheet to come up.
func (p *page) Click(l places.Loc) error {
	if _, err := p.WaitFor(0, false, l); err != nil {
		return fmt.Errorf("no %s on the screen", l.Label)
	}
	el, err := p.element(l)
	if err != nil {
		return err
	}
	for i := 0; i < 3 && !p.d.a.displayed(el); i++ {
		_ = p.d.a.scroll(true)
		if el, err = p.element(l); err != nil {
			return err
		}
	}
	return p.d.a.click(el)
}

func (p *page) Type(l places.Loc, text string) error {
	el, err := p.element(l)
	if err != nil {
		return err
	}
	return p.d.a.typeInto(el, text)
}

// Value waits for the element: the data came, the phone draws it after.
func (p *page) Value(l places.Loc) (string, error) {
	if _, err := p.WaitFor(0, true, l); err != nil {
		return "", fmt.Errorf("no %s on the screen", l.Label)
	}
	var v string
	err := p.d.b.call("value", map[string]any{"label": l.Label}, p.d.timeout, &v)
	return v, err
}

func (p *page) Labels(prefix string) ([]string, error) {
	els, err := p.d.a.byPrefix(prefix)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(els))
	for _, el := range els {
		v, err := p.d.a.attr(el, p.d.a.labelAttr())
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, nil
}

func (p *page) SetIDs(ids []string) error {
	return p.d.b.call("ids", map[string]any{"ids": ids}, p.d.timeout, nil)
}

func (p *page) SetZone(zone string) error {
	return p.d.b.call("zone", map[string]any{"zone": zone}, p.d.timeout, nil)
}

func (p *page) SetTarget(target any) error {
	return p.d.b.call("target", map[string]any{"target": target}, p.d.timeout, nil)
}

func (p *page) HasInput(label string) (bool, error) {
	var ok bool
	err := p.d.b.call("hasInput", map[string]any{"label": label}, p.d.timeout, &ok)
	return ok, err
}

func (p *page) SetInput(label string, v any) error {
	return p.d.b.call("setInput", map[string]any{"label": label, "value": v}, p.d.timeout, nil)
}

func (p *page) Receipts() ([]string, bool, error) {
	var got *[]string
	if err := p.d.b.call("receipts", nil, p.d.timeout, &got); err != nil {
		return nil, false, err
	}
	if got == nil {
		return nil, false, nil
	}
	return *got, true, nil
}

func (p *page) Thrown() []string { return p.d.b.thrownSince(p.gen) }

// Screenshot saves the screen and, beside it, its element tree (.xml):
// what Appium saw of the labels.
func (p *page) Screenshot(file string) error {
	if x, err := p.d.a.source(); err == nil {
		_ = os.WriteFile(strings.TrimSuffix(file, ".png")+".xml", []byte(x), 0o644)
	}
	return p.d.a.screenshot(file)
}

func (p *page) Close() {
	if !p.closed {
		p.closed = true
		p.d.mu.Unlock()
	}
}
