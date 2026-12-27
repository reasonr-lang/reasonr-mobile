// Package mobile is the acceptance test driver through the apps for phones
// (reasonrd test --driver mobile; compiler plan 0044, M2): the same tests,
// their steps on an Android emulator or an iOS simulator. A step's place is
// the web driver's (the places package); the phone shows it: Appium finds
// the runtime's labels (the testID and the accessibility label) and taps
// them, the app's test bridge reaches the core's hooks and gives the app
// API's answers. A caller whose apps are not for phones acts through the
// API, as given steps do.
//
// A separate module: the engine depends on no device. reasonrd links it.
package mobile

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	reasonr "github.com/reasonr-lang/reasonr-compiler"
	"github.com/reasonr-lang/reasonr-engine/kind"
	"github.com/reasonr-lang/reasonr-engine/port/registry"

	"github.com/reasonr-lang/reasonr-web/driver/places"
)

// A binary that links the package has reasonrd test --driver mobile and
// reasonrd mobile install.
func init() {
	kind.RegisterDriver("mobile", &Engine{})
	registry.RegisterCommand("mobile", mobileCommand)
}

// Engine is the --driver mobile driver of the reasonrd test command.
type Engine struct {
	fl       *flag.FlagSet
	platform string
	app      string
	device   string
	appium   string
	scheme   string
	common   map[string]func() string

	d *device
}

var _ kind.TestDriver = (*Engine)(nil)

func (e *Engine) Name() string { return "mobile" }

func (e *Engine) Flags(fl *flag.FlagSet) {
	e.fl = fl
	fl.StringVar(&e.platform, "platform", "android", "--driver mobile: android (an emulator) or ios (a simulator)")
	fl.StringVar(&e.app, "app", "", "--driver mobile: the app's build: an .apk for Android, an .app for the iOS simulator (reasonr-mobile build)")
	fl.StringVar(&e.device, "device", "", "--driver mobile: the emulator's AVD or the simulator's name; by default the running one")
	fl.StringVar(&e.appium, "appium", "http://127.0.0.1:4723", "--driver mobile: the Appium server; started when none answers")
	fl.StringVar(&e.scheme, "scheme", "reasonr", "--driver mobile: the app's deep link scheme (scheme in app.json)")
	// The UI drivers' common flags: the web driver's, when it is linked.
	e.common = map[string]func() string{}
	for _, f := range []struct{ name, def, usage string }{
		{"place", "", "--driver web, mobile: steps go only through this place, for example Admin.AdminOrder:Order.Cancel"},
		{"navigate", "path", "--driver web, mobile: walk to a screen from the app's start (path) or open it by address (url, as --direct)"},
		{"direct", "false", "--driver web, mobile: open a place's screen by its address, not by walking to it from the app's start: quicker, no transition covered (compiler plan 0067)"},
		{"artifacts", "", "--driver web, mobile: the directory of failure screenshots"},
		{"timeout", "10s", "--driver web, mobile: waiting for an element"},
		{"tours", "false", "--driver web, mobile: play every tour of the model's apps instead of the tests: each step's text shows, Next leads on, a step that acts runs its command (compiler plan 0059)"},
	} {
		if fl.Lookup(f.name) == nil {
			if f.def == "false" {
				fl.Bool(f.name, false, f.usage)
			} else {
				fl.String(f.name, f.def, f.usage)
			}
		}
		name := f.name
		e.common[name] = func() string { return fl.Lookup(name).Value.String() }
	}
}

func (e *Engine) Model(ctx context.Context, m *reasonr.Model, model, engineURL string, api kind.TestAPIFactory) (kind.TestRuns, error) {
	ui := m.UI()
	if !slices.ContainsFunc(ui.Apps, func(a reasonr.UIApp) bool { return slices.Contains(a.Platforms, "mobile") }) {
		return kind.TestRuns{}, fmt.Errorf("--driver mobile: the model has no app for phones (@platforms(…, mobile))")
	}
	timeout, err := time.ParseDuration(e.common["timeout"]())
	if err != nil {
		return kind.TestRuns{}, fmt.Errorf("--timeout: %w", err)
	}
	if e.d == nil {
		if e.d, err = e.start(ctx, timeout); err != nil {
			return kind.TestRuns{}, noStand{err}
		}
	}
	if err := e.d.reach(engineURL); err != nil {
		return kind.TestRuns{}, err
	}
	if e.common["tours"]() == "true" {
		e.d.tours = true
		// A tour that acts plays in a training tenant on the phone too
		// (compiler plan 0059, R3): the player checks the app's banner.
		tours := places.Tours{UI: ui, Schema: m.Schema(), API: api, Open: e.d.open, Platform: "mobile", Training: true, Timeout: timeout, Out: os.Stderr,
			Artifacts: e.common["artifacts"]()}
		n, played := tours.Play(ctx)
		if n > 0 {
			return kind.TestRuns{}, fmt.Errorf("%d problems in the tours", n)
		}
		fmt.Fprintf(os.Stderr, "%d tours played on the phone\n", played)
		return kind.TestRuns{
			New: func(context.Context, int) (reasonr.Driver, func(), error) {
				return nil, nil, errors.New("--tours: no tests")
			},
			Pick: func(context.Context, []kind.TestEntry) (int, error) { return -1, nil },
		}, nil
	}
	r := &places.Runner{
		URL: engineURL, API: api, Model: model, Schema: m.Schema(), UI: ui, Platform: "mobile",
		Place: e.common["place"](), Direct: e.common["direct"]() == "true" || e.common["navigate"]() == "url", Artifacts: e.common["artifacts"](),
		Timeout: timeout, Open: e.d.open,
	}
	r.Start()
	return kind.TestRuns{New: r.NewRunDriver, Runs: r.Runs, Uncovered: r.Uncovered, Reruns: r.Reruns}, nil
}

func (e *Engine) Close() {
	if e.d != nil {
		e.d.b.close()
		e.d.a.close()
		e.d = nil
	}
}

// newestIOS is the newest iOS runtime in simctl's list of runtimes (JSON),
// or "" when there is none.
func newestIOS(list []byte) string {
	var l struct {
		Runtimes []struct {
			Platform    string `json:"platform"`
			Version     string `json:"version"`
			IsAvailable bool   `json:"isAvailable"`
		} `json:"runtimes"`
	}
	if json.Unmarshal(list, &l) != nil {
		return ""
	}
	newest := ""
	for _, r := range l.Runtimes {
		if r.Platform == "iOS" && r.IsAvailable && (newest == "" || olderVersion(newest, r.Version)) {
			newest = r.Version
		}
	}
	return newest
}

// olderVersion: a is a version before b (27.2 before 27.10).
func olderVersion(a, b string) bool {
	x, y := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < max(len(x), len(y)); i++ {
		var m, n int
		if i < len(x) {
			m, _ = strconv.Atoi(x[i])
		}
		if i < len(y) {
			n, _ = strconv.Atoi(y[i])
		}
		if m != n {
			return m < n
		}
	}
	return false
}

// start opens the device: the Appium server and its session with the app
// installed, the test bridge, the deep link that hands the app to it.
func (e *Engine) start(ctx context.Context, timeout time.Duration) (*device, error) {
	if e.app == "" {
		return nil, fmt.Errorf("--driver mobile: set --app, the app's build (reasonr-mobile build --platform %s)", e.platform)
	}
	app, err := filepath.Abs(e.app)
	if err != nil {
		return nil, err
	}
	if _, err := os.Stat(app); err != nil {
		return nil, fmt.Errorf("--app: %w", err)
	}
	ios := e.platform == "ios"
	if !ios && e.platform != "android" {
		return nil, fmt.Errorf("--platform: android or ios, not %q", e.platform)
	}
	caps := map[string]any{"appium:app": app, "appium:newCommandTimeout": 600}
	if ios {
		// The app's bundle id, which its deep links name.
		out, err := exec.Command("plutil", "-extract", "CFBundleIdentifier", "raw", filepath.Join(app, "Info.plist")).Output()
		if err != nil {
			return nil, fmt.Errorf("--app: the bundle id of %s: %v", app, err)
		}
		caps["appium:bundleId"] = strings.TrimSpace(string(out))
		caps["platformName"] = "iOS"
		caps["appium:automationName"] = "XCUITest"
		caps["appium:deviceName"] = "iPhone 17"
		// Appium asks for the SDK's version, which a new Xcode has before
		// its simulator's runtime is downloaded: the newest one there is.
		if out, err := exec.Command("xcrun", "simctl", "list", "runtimes", "-j", "available").Output(); err == nil {
			if v := newestIOS(out); v != "" {
				caps["appium:platformVersion"] = v
			}
		}
		// A simulator's first boot on a fresh machine (a CI runner) takes
		// longer than Appium's two minutes.
		caps["appium:simulatorStartupTimeout"] = 600000
		caps["appium:wdaLaunchTimeout"] = 600000
		if e.device != "" {
			caps["appium:deviceName"] = e.device
		}
	} else {
		caps["platformName"] = "Android"
		caps["appium:automationName"] = "UiAutomator2"
		caps["appium:autoGrantPermissions"] = true
		// The build given is the one tested: one of the same version
		// installed before is replaced, not kept.
		caps["appium:enforceAppInstall"] = true
		if e.device != "" {
			caps["appium:avd"] = e.device
		}
	}
	server, err := startAppium(e.appium, os.Stderr)
	if err != nil {
		return nil, err
	}
	a, err := newSession(e.appium, ios, caps)
	if err != nil {
		if server != nil {
			_ = server.Process.Kill()
		}
		return nil, fmt.Errorf("--driver mobile: %w", err)
	}
	a.server = server
	b, err := startBridge()
	if err != nil {
		a.close()
		return nil, err
	}
	d := &device{a: a, b: b, timeout: timeout}
	fail := func(err error) (*device, error) {
		b.close()
		a.close()
		return nil, err
	}
	if err := d.forward(b.port()); err != nil {
		return fail(err)
	}
	// The app starts with the session; a link that comes before its
	// JavaScript listens is lost, so it goes again until the app asks.
	link := e.scheme + "://test?bridge=" + url.QueryEscape(local(b.port()))
	for i := 0; ; i++ {
		if err := a.deepLink(link); err != nil {
			return fail(fmt.Errorf("the deep link %s: %w", link, err))
		}
		err := b.waitHello(ctx, 10*time.Second)
		if err == nil {
			return d, nil
		}
		if i == 8 || ctx.Err() != nil {
			return fail(err)
		}
	}
}

// reach lets the app reach the engine: its port forwarded, its address on
// the phone.
func (d *device) reach(engineURL string) error {
	u, err := url.Parse(engineURL)
	if err != nil {
		return err
	}
	port := u.Port()
	if port == "" {
		port = "80"
	}
	var n int
	fmt.Sscan(port, &n)
	if err := d.forward(n); err != nil {
		return err
	}
	d.base = local(n)
	return nil
}

// forward makes the machine's port the emulator's own (adb reverse); the
// simulator shares the machine's network.
func (d *device) forward(port int) error {
	if d.a.ios {
		return nil
	}
	args := []string{"reverse", fmt.Sprintf("tcp:%d", port), fmt.Sprintf("tcp:%d", port)}
	if udid := d.a.cap("udid"); udid != "" {
		args = append([]string{"-s", udid}, args...)
	} else if udid := d.a.cap("deviceUDID"); udid != "" {
		args = append([]string{"-s", udid}, args...)
	}
	if out, err := exec.Command(adb(), args...).CombinedOutput(); err != nil {
		return fmt.Errorf("adb %s: %v: %s", strings.Join(args, " "), err, strings.TrimSpace(string(out)))
	}
	return nil
}

// adb is the Android SDK's adb.
func adb() string {
	for _, env := range []string{"ANDROID_HOME", "ANDROID_SDK_ROOT"} {
		if home := os.Getenv(env); home != "" {
			if p := filepath.Join(home, "platform-tools", "adb"); exists(p) {
				return p
			}
		}
	}
	return "adb"
}

func exists(p string) bool {
	_, err := os.Stat(p)
	return err == nil
}

// mobileCommand is reasonrd mobile install [--platform android|ios|all]:
// Appium and its drivers (npm), then the emulator's or the simulator's
// check.
func mobileCommand(_ context.Context, args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] != "install" {
		fmt.Fprintln(stderr, "Usage: reasonrd mobile install [--platform android|ios|all]")
		return 2
	}
	fl := flag.NewFlagSet("reasonrd mobile install", flag.ContinueOnError)
	fl.SetOutput(stderr)
	platform := fl.String("platform", "android", "android, ios or all")
	if err := fl.Parse(args[1:]); err != nil {
		return 2
	}
	if err := Install(*platform, stdout); err != nil {
		fmt.Fprintf(stderr, "reasonrd: mobile install: %v\n", err)
		return 1
	}
	return 0
}

// AppiumVersion is the Appium reasonrd mobile install installs.
const AppiumVersion = "4.1.0"

// Install installs Appium and the drivers of the platform (android, ios,
// all) and checks that a device can run.
func Install(platform string, out io.Writer) error {
	run := func(name string, args ...string) error {
		cmd := exec.Command(name, args...)
		cmd.Stdout, cmd.Stderr = out, out
		if err := cmd.Run(); err != nil {
			return fmt.Errorf("%s %s: %w", name, strings.Join(args, " "), err)
		}
		return nil
	}
	if have, _ := exec.Command("appium", "--version").Output(); strings.TrimSpace(string(have)) != AppiumVersion {
		if err := run("npm", "install", "-g", "appium@"+AppiumVersion); err != nil {
			return err
		}
	}
	installed, _ := exec.Command("appium", "driver", "list", "--installed").CombinedOutput()
	var drivers []string
	if platform == "android" || platform == "all" {
		drivers = append(drivers, "uiautomator2")
	}
	if platform == "ios" || platform == "all" {
		drivers = append(drivers, "xcuitest")
	}
	if len(drivers) == 0 {
		return fmt.Errorf("--platform: android, ios or all, not %q", platform)
	}
	for _, d := range drivers {
		if strings.Contains(string(installed), d) {
			continue
		}
		if err := run("appium", "driver", "install", d); err != nil {
			return err
		}
	}
	if slices.Contains(drivers, "uiautomator2") {
		if out, err := exec.Command(adb(), "version").CombinedOutput(); err != nil {
			return fmt.Errorf("adb: %v: %s (set ANDROID_HOME to the Android SDK with platform-tools and emulator)", err, strings.TrimSpace(string(out)))
		}
	}
	if slices.Contains(drivers, "xcuitest") {
		if out, err := exec.Command("xcrun", "simctl", "list", "runtimes").CombinedOutput(); err != nil || !strings.Contains(string(out), "iOS") {
			return fmt.Errorf("xcrun simctl: no iOS runtime (Xcode with a simulator; DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer)")
		}
	}
	fmt.Fprintf(out, "Appium %s with %s\n", AppiumVersion, strings.Join(drivers, ", "))
	return nil
}

// noStand is an error of a device that is not there (no Appium, no
// emulator or simulator, no app build): the engine reports the tests as not
// run on the phone instead of failing the run (compiler plan 0068).
type noStand struct{ err error }

func (e noStand) Error() string { return e.err.Error() }
func (e noStand) Unwrap() error { return e.err }
func (noStand) NoStand() bool   { return true }
