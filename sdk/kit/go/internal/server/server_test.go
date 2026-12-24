package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
)

var testFiles = os.DirFS("../..")

// testConfig has the real languages of the site. Settings are pairs: testConfig(t, "SITE_PASSWORD", "a:b").
func testConfig(t *testing.T, settings ...string) *Config {
	t.Helper()
	values := map[string]string{"SANITY_PROJECT_ID": "testproj"}
	for i := 0; i < len(settings); i += 2 {
		values[settings[i]] = settings[i+1]
	}
	config, err := ReadConfig(func(name string) string { return values[name] }, testFiles)
	if err != nil {
		t.Fatal(err)
	}
	return config
}

func same[T comparable](t *testing.T, got, want T) {
	t.Helper()
	if got != want {
		t.Errorf("got  %v\nwant %v", got, want)
	}
}

func TestWithoutAProjectTheServerNamesTheNextStep(t *testing.T) {
	if _, err := ReadConfig(func(string) string { return "" }, testFiles); err == nil {
		t.Error("the server starts without a project")
	}
}

func TestEnvFile(t *testing.T) {
	values := parseEnv("# A comment\nA=one # two\nexport B=\"x # y\"\r\nC='$HOME'\nD=\nE=a=b\n")
	for name, want := range map[string]string{"A": "one", "B": "x # y", "C": "$HOME", "D": "", "E": "a=b"} {
		same(t, values[name], want)
	}
	same(t, len(values), 5)
}

func TestAnswersWithoutSanity(t *testing.T) {
	// Nothing listens on this port.
	config := testConfig(t, "SANITY_API_HOST", "http://127.0.0.1:1", "SITE_PASSWORD", "client:p:ä")
	handler, err := New(config, testFiles)
	if err != nil {
		t.Fatal(err)
	}
	ask := func(method, path, user, password string) *httptest.ResponseRecorder {
		request := httptest.NewRequest(method, path, nil)
		if user != "" {
			request.SetBasicAuth(user, password)
		}
		answer := httptest.NewRecorder()
		handler.ServeHTTP(answer, request)
		return answer
	}
	same(t, ask("GET", "/icon.svg", "", "").Code, http.StatusUnauthorized)
	same(t, ask("GET", "/icon.svg", "client", "").Code, http.StatusUnauthorized)
	same(t, ask("GET", "/icon.svg", "client", "p:ä").Code, http.StatusOK)
	same(t, ask("GET", "/api/none", "client", "p:ä").Code, http.StatusNotFound)
	same(t, ask("POST", "/", "client", "p:ä").Code, http.StatusMethodNotAllowed)
	// Sanity signs this request instead of sending the password.
	same(t, ask("POST", "/api/revalidate", "", "").Code, http.StatusServiceUnavailable)
	// A broken connection to Sanity shows a plain page and is not kept.
	broken := ask("GET", "/about", "client", "p:ä")
	same(t, broken.Code, http.StatusServiceUnavailable)
	same(t, broken.Header().Get("Cache-Control"), "no-store")
}
