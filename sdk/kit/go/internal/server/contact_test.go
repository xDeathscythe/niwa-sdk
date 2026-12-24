package server

import (
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func person(changes map[string]string) url.Values {
	form := url.Values{"name": {" Ana\nBell "}, "email": {"ana@example.com"}, "message": {"Hello there"}}
	for name, value := range changes {
		form.Set(name, value)
	}
	return form
}

func TestTheFormAcceptsPeopleAndSlowsDownEverybodyElse(t *testing.T) {
	found, complete := readMessage(person(nil))
	same(t, complete, true)
	same(t, found.name, "Ana Bell")
	for _, wrong := range []map[string]string{
		{"email": "ana"},
		{"email": "a@b.co\nBcc: c@d.co"},
		{"message": "Hi"},
		{"name": ""},
		{"message": strings.Repeat("x", 5001)},
	} {
		if _, complete := readMessage(person(wrong)); complete {
			t.Errorf("accepted %v", wrong)
		}
	}
	same(t, looksAutomatic(person(nil)), false)
	same(t, looksAutomatic(person(map[string]string{"took": "5000"})), false)
	same(t, looksAutomatic(person(map[string]string{"took": "900"})), true)
	same(t, looksAutomatic(person(map[string]string{"website": "x"})), true)

	counter, now := newVisitors(), time.Now()
	for i := range 7 {
		same(t, counter.tooMany("192.0.2.1", now), i >= perWindow)
	}
	same(t, counter.tooMany("192.0.2.1", now.Add(window+time.Minute)), false)
}

func TestAMessage(t *testing.T) {
	ask := func(config *Config, form url.Values, headers map[string]string) *httptest.ResponseRecorder {
		handler, err := New(config, testFiles)
		if err != nil {
			t.Fatal(err)
		}
		request := httptest.NewRequest("POST", "http://example.com:3000/api/contact", strings.NewReader(form.Encode()))
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		request.Header.Set("Origin", "http://example.com:3000")
		for name, value := range headers {
			request.Header.Set(name, value)
		}
		answer := httptest.NewRecorder()
		handler.ServeHTTP(answer, request)
		return answer
	}
	live, dev := testConfig(t), testConfig(t, "SITE_DEV", "1")
	for page, want := range map[string]string{
		"/it/über": "/it/%C3%BCber", "/": "/", "": "/", "//evil.example": "/", "https://evil.example": "/", `/\evil.example`: "/", "/a b": "/",
	} {
		form := person(map[string]string{"page": page})
		// A message that nobody receives does not look sent, except during development.
		same(t, ask(live, form, nil).Header().Get("Location"), want+"#formFailed")
		same(t, ask(dev, form, nil).Header().Get("Location"), want+"#formSent")
	}
	for _, origin := range []string{"https://evil.example", "null", ""} {
		same(t, ask(dev, person(nil), map[string]string{"Origin": origin}).Code, http.StatusForbidden)
	}
	same(t, ask(dev, person(map[string]string{"message": strings.Repeat("x", 70_000)}), nil).Code, http.StatusBadRequest)
	same(t, ask(live, person(nil), map[string]string{"Accept": "application/json"}).Code, http.StatusBadGateway)
}

func TestTheWebhookRefusesAMessageWithoutASignature(t *testing.T) {
	// Made with encodeSignatureHeader("{}", 1700000000000, "secret") of @sanity/webhook.
	const good = "t=1700000000000,v1=g5khbRESh-O7KOJcD08x3_34McaMnuK5bC9nybgdNBs"
	same(t, isSigned("secret", good, []byte("{}")), true)
	same(t, isSigned("secret", good, []byte("{ }")), false)
	same(t, isSigned("other", good, []byte("{}")), false)
	same(t, isSigned("secret", "", []byte("{}")), false)
}

func TestAPreviewNeedsTheReadToken(t *testing.T) {
	visit := func(value string) *http.Request {
		request := httptest.NewRequest("GET", "/", nil)
		request.AddCookie(&http.Cookie{Name: previewCookie, Value: value})
		return request
	}
	editor := testConfig(t, "SANITY_READ_TOKEN", "token")
	same(t, isPreview(editor, visit(proof("token"))), true)
	same(t, isPreview(editor, visit(proof("other"))), false)
	same(t, isPreview(editor, httptest.NewRequest("GET", "/", nil)), false)
	same(t, isPreview(testConfig(t), visit(proof(""))), false)
}

func TestTheCacheKeepsOneAnswerUntilAPublish(t *testing.T) {
	loader, asked := newLoader(testConfig(t)), map[string]int{}
	ask := func(key string, value *string) {
		got, err := loader.remember(key, time.Hour, true, func() (*string, error) {
			asked[key]++
			return value, nil
		})
		if err != nil || got != value {
			t.Errorf("%s: %v %v", key, got, err)
		}
	}
	text := "x"
	for range 2 {
		ask("page", &text)
		// Any visitor can ask for pages that do not exist.
		ask("missing", nil)
	}
	loader.clearContent()
	ask("page", &text)
	if want := map[string]int{"page": 2, "missing": 2}; !maps.Equal(asked, want) {
		t.Errorf("got %v, want %v", asked, want)
	}
	// An answer that was asked for before a publish is old.
	_, _ = loader.remember("old", time.Hour, true, func() (*string, error) {
		loader.clearContent()
		return &text, nil
	})
	same(t, len(loader.answers), 0)
}
