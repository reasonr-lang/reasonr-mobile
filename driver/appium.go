package mobile

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

// elementKey is the W3C WebDriver's key of an element reference.
const elementKey = "element-6066-11e4-a52e-4f735466cecf"

// appium is a WebDriver session with an Appium server: UiAutomator2 on
// Android, XCUITest on iOS. Only what the places need: elements by their
// accessibility id, nested ones, clicks, keys, screenshots, scripts.
type appium struct {
	url     string // the server
	session string
	ios     bool
	caps    map[string]any // the session's capabilities, as the server gave them
	client  *http.Client
	server  *exec.Cmd // the Appium server this driver started, or nil
}

type wdError struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}

func (a *appium) do(method, path string, body any) (json.RawMessage, error) {
	var r io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		r = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, a.url+path, r)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var out struct {
		Value json.RawMessage `json:"value"`
	}
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(b, &out); err != nil {
		return nil, fmt.Errorf("appium %s %s: %s", method, path, strings.TrimSpace(string(b)))
	}
	if resp.StatusCode >= 300 {
		var e wdError
		_ = json.Unmarshal(out.Value, &e)
		return nil, fmt.Errorf("appium %s: %s", e.Error, firstLine(e.Message))
	}
	return out.Value, nil
}

func firstLine(s string) string {
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		return s[:i]
	}
	return s
}

// reachable reports whether an Appium server answers at url.
func reachable(url string) bool {
	c := http.Client{Timeout: 2 * time.Second}
	resp, err := c.Get(url + "/status")
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == 200
}

// startAppium starts an Appium server at url's port unless one answers.
func startAppium(url string, log io.Writer) (*exec.Cmd, error) {
	if reachable(url) {
		return nil, nil
	}
	port := url[strings.LastIndex(url, ":")+1:]
	cmd := exec.Command("appium", "--port", port, "--log-level", "error")
	cmd.Stdout, cmd.Stderr = log, log
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("appium: %w (reasonrd mobile install)", err)
	}
	for end := time.Now().Add(60 * time.Second); time.Now().Before(end); time.Sleep(500 * time.Millisecond) {
		if reachable(url) {
			return cmd, nil
		}
	}
	_ = cmd.Process.Kill()
	return nil, fmt.Errorf("appium did not answer at %s", url)
}

// newSession opens a session with the capabilities.
func newSession(url string, ios bool, caps map[string]any) (*appium, error) {
	a := &appium{url: url, ios: ios, client: &http.Client{Timeout: 10 * time.Minute}}
	v, err := a.do("POST", "/session", map[string]any{"capabilities": map[string]any{"alwaysMatch": caps, "firstMatch": []any{map[string]any{}}}})
	if err != nil {
		return nil, err
	}
	var s struct {
		SessionID    string         `json:"sessionId"`
		Capabilities map[string]any `json:"capabilities"`
	}
	if err := json.Unmarshal(v, &s); err != nil {
		return nil, err
	}
	a.session, a.caps = s.SessionID, s.Capabilities
	// What was asked and the server did not echo (the bundle id).
	for k, v := range caps {
		if _, ok := a.caps[k]; !ok {
			a.caps[k] = v
		}
	}
	a.client.Timeout = 2 * time.Minute
	return a, nil
}

func (a *appium) close() {
	if a.session != "" {
		_, _ = a.do("DELETE", "/session/"+a.session, nil)
	}
	if a.server != nil {
		_ = a.server.Process.Kill()
		_, _ = a.server.Process.Wait()
	}
}

func (a *appium) cap(name string) string {
	for _, k := range []string{name, "appium:" + name} {
		if v, ok := a.caps[k].(string); ok {
			return v
		}
	}
	return ""
}

func (a *appium) path(p string) string { return "/session/" + a.session + p }

// find gives the elements of a locator, inside the element in ("" — the
// whole screen).
func (a *appium) find(in, using, value string) ([]string, error) {
	p := "/elements"
	if in != "" {
		p = "/element/" + in + "/elements"
	}
	v, err := a.do("POST", a.path(p), map[string]string{"using": using, "value": value})
	if err != nil {
		return nil, err
	}
	var els []map[string]string
	if err := json.Unmarshal(v, &els); err != nil {
		return nil, err
	}
	out := make([]string, 0, len(els))
	for _, e := range els {
		out = append(out, e[elementKey])
	}
	return out, nil
}

// byLabel gives the elements whose label is label: the testID, which is
// the resource-id on Android (its content description has the value too)
// and the identifier on iOS.
func (a *appium) byLabel(in, label string) ([]string, error) {
	if a.ios {
		return a.find(in, "accessibility id", label)
	}
	q, _ := json.Marshal(label)
	return a.find(in, "-android uiautomator", "new UiSelector().resourceId("+string(q)+")")
}

// dismissSystem declines a dialog of the system over the app — Google's
// "Location Accuracy", which a map's location request brings up on an
// emulator — as a person taps No thanks; it reports whether there was one.
func (a *appium) dismissSystem() bool {
	if a.ios {
		return false
	}
	els, err := a.find("", "-android uiautomator", `new UiSelector().packageName("com.google.android.gms").textMatches("(?i)no thanks|not now")`)
	if err != nil || len(els) == 0 {
		return false
	}
	return a.click(els[0]) == nil
}

// labelAttr is the attribute of an element's label.
func (a *appium) labelAttr() string {
	if a.ios {
		return "name"
	}
	return "resource-id"
}

// byPrefix gives the elements whose label starts with prefix.
func (a *appium) byPrefix(prefix string) ([]string, error) {
	if a.ios {
		q, _ := json.Marshal(prefix)
		return a.find("", "-ios predicate string", "name BEGINSWITH "+string(q))
	}
	q, _ := json.Marshal("^" + regexp.QuoteMeta(prefix) + ".*")
	return a.find("", "-android uiautomator", "new UiSelector().resourceIdMatches("+string(q)+")")
}

func (a *appium) attr(el, name string) (string, error) {
	v, err := a.do("GET", a.path("/element/"+el+"/attribute/"+name), nil)
	if err != nil {
		return "", err
	}
	var s *string
	_ = json.Unmarshal(v, &s)
	if s == nil {
		return "", nil
	}
	return *s, nil
}

// text is the text the element shows.
func (a *appium) text(el string) (string, error) {
	v, err := a.do("GET", a.path("/element/"+el+"/text"), nil)
	if err != nil {
		return "", err
	}
	var s string
	_ = json.Unmarshal(v, &s)
	return s, nil
}

type rect struct{ X, Y, Width, Height float64 }

func (a *appium) rect(path string) (rect, error) {
	var r rect
	v, err := a.do("GET", a.path(path), nil)
	if err == nil {
		err = json.Unmarshal(v, &r)
	}
	return r, err
}

// displayed reports whether an element is in view. XCUITest calls a plain
// container that is no accessibility element (a place's box) not visible
// wherever it is: on iOS its frame in the window tells.
func (a *appium) displayed(el string) bool {
	if !a.ios {
		v, err := a.do("GET", a.path("/element/"+el+"/displayed"), nil)
		return err == nil && string(v) == "true"
	}
	r, err := a.rect("/element/" + el + "/rect")
	if err != nil || r.Width <= 0 || r.Height <= 0 {
		return false
	}
	w, err := a.rect("/window/rect")
	if err != nil {
		return false
	}
	return r.Y < w.Height && r.Y+r.Height > 0 && r.X < w.Width && r.X+r.Width > 0
}

func (a *appium) click(el string) error {
	_, err := a.do("POST", a.path("/element/"+el+"/click"), map[string]any{})
	return err
}

// typeInto types text into the text input el is or has inside.
func (a *appium) typeInto(el, text string) error {
	input := ".//android.widget.EditText"
	if a.ios {
		input = ".//XCUIElementTypeTextField"
	}
	if inner, err := a.find(el, "xpath", input); err == nil && len(inner) > 0 {
		el = inner[0]
	}
	if _, err := a.do("POST", a.path("/element/"+el+"/clear"), map[string]any{}); err != nil {
		return err
	}
	_, err := a.do("POST", a.path("/element/"+el+"/value"), map[string]any{"text": text})
	return err
}

// execute runs an Appium script (mobile: …).
func (a *appium) execute(script string, args map[string]any) error {
	_, err := a.do("POST", a.path("/execute/sync"), map[string]any{"script": script, "args": []any{args}})
	return err
}

// scroll scrolls the screen's content once: down, or up.
func (a *appium) scroll(down bool) error {
	if a.ios {
		dir := "up" // the finger's way: content moves down the list
		if !down {
			dir = "down"
		}
		return a.execute("mobile: swipe", map[string]any{"direction": dir})
	}
	dir := "down"
	if !down {
		dir = "up"
	}
	r, err := a.rect("/window/rect")
	if err != nil {
		return err
	}
	return a.execute("mobile: scrollGesture", map[string]any{
		"left": r.Width * 0.1, "top": r.Height * 0.2, "width": r.Width * 0.8, "height": r.Height * 0.6,
		"direction": dir, "percent": 0.6,
	})
}

// deepLink opens url in the app.
func (a *appium) deepLink(url string) error {
	if a.ios {
		return a.execute("mobile: deepLink", map[string]any{"url": url, "bundleId": a.cap("bundleId")})
	}
	return a.execute("mobile: deepLink", map[string]any{"url": url, "package": a.cap("appPackage")})
}

// source is the screen's element tree (XML).
func (a *appium) source() (string, error) {
	v, err := a.do("GET", a.path("/source"), nil)
	if err != nil {
		return "", err
	}
	var x string
	err = json.Unmarshal(v, &x)
	return x, err
}

func (a *appium) screenshot(file string) error {
	v, err := a.do("GET", a.path("/screenshot"), nil)
	if err != nil {
		return err
	}
	var b64 string
	if err := json.Unmarshal(v, &b64); err != nil {
		return err
	}
	png, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		return err
	}
	return os.WriteFile(file, png, 0o644)
}
