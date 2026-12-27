package mobile

import "testing"

func TestNewestIOS(t *testing.T) {
	list := []byte(`{"runtimes": [
		{"platform": "iOS", "version": "27.2", "isAvailable": true},
		{"platform": "iOS", "version": "27.10", "isAvailable": true},
		{"platform": "iOS", "version": "28.0", "isAvailable": false},
		{"platform": "watchOS", "version": "30.0", "isAvailable": true}
	]}`)
	if v := newestIOS(list); v != "27.10" {
		t.Fatalf("newestIOS = %q, want 27.10", v)
	}
	if v := newestIOS([]byte(`{"runtimes": []}`)); v != "" {
		t.Fatalf("no runtime: %q", v)
	}
	if v := newestIOS([]byte(`not json`)); v != "" {
		t.Fatalf("not json: %q", v)
	}
}
