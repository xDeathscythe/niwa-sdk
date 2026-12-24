package server

import (
	"net/http"
	"testing"
)

func TestOnlyAClientThatPrefersMarkdownGetsIt(t *testing.T) {
	for accept, want := range map[string]bool{
		"text/markdown":                             true,
		"text/markdown, text/html;q=0.9":            true,
		"text/html, text/markdown;q=0.5":            false,
		"text/markdown;q=0":                         false,
		"text/html,application/xhtml+xml,*/*;q=0.8": false,
		"": false,
		"text/markdown;q=unknown, text/html;q=0.1, */*;q=": false,
	} {
		if wantsMarkdown(accept) != want {
			t.Errorf("%q: want %v", accept, want)
		}
	}
}

func TestAddressesGoToTheRightPlace(t *testing.T) {
	config := testConfig(t)
	for path, want := range map[string]route{
		"/about.md":         {kind: routeMarkdown, path: "/about"},
		"/index.md":         {kind: routeMarkdown, path: "/"},
		"/api/contact":      {kind: routePass},
		"/studio/structure": {kind: routePass},
		"/logo.svg":         {kind: routePass},
		"/%E0%A4%A":         {kind: routeInvalid},
		"/llms.txt":         {kind: routeContentFile, path: "llms.txt", language: config.defaultLanguage()},
		"/none/llms.txt":    {kind: routePage, path: "/none/llms.txt"},
		"/about":            {kind: routePage, path: "/about"},
		"/about/":           {kind: routeRedirect, path: "/about", status: 308},
		// A redirect stays on this site.
		"//evil.example/":   {kind: routeInvalid},
		`/\evil.example/x`:  {kind: routeInvalid},
		"http://a.example/": {kind: routeInvalid},
	} {
		if got := decide(config, path, "", http.Header{}); got != want {
			t.Errorf("%s: got %+v, want %+v", path, got, want)
		}
	}
}

func TestTheHomepageFollowsTheBrowserLanguageOnlyOnArrival(t *testing.T) {
	config := testConfig(t)
	first := config.defaultLanguage()
	if len(config.languages) > 1 {
		same(t, decide(config, "/"+first+"/about", "a=1", nil), route{kind: routeRedirect, path: "/about?a=1", status: 308})
		same(t, decide(config, "/"+first+"//evil.example/x", "", nil).path, "/evil.example/x")
	}
	public := config.publicLanguages()
	if len(public) == 1 {
		t.Skip("one language")
	}
	other := public[1].ID
	header := http.Header{"Accept-Language": {other + "-XX," + first + ";q=0.5"}}
	same(t, decide(config, "/", "a=1", header), route{kind: routeRedirect, path: "/" + other + "?a=1", status: 307})
	same(t, decide(config, "/about", "", header).kind, routePage)
	header.Set("Sec-Fetch-Site", "same-origin")
	same(t, decide(config, "/", "", header).kind, routePage)
}

func TestTheBestLanguageWinsNotTheFirst(t *testing.T) {
	for _, item := range []struct {
		header    string
		available []string
		want      string
	}{
		{"fr;q=0.9, it;q=0.8, en;q=0.2", []string{"en", "it"}, "it"},
		{"sr-Latn-RS", []string{"en", "sr", "sr-Latn"}, "sr-Latn"},
		{"sr-RS", []string{"en", "sr-Latn"}, "sr-Latn"},
		{"de", []string{"en", "it"}, ""},
		{"*", []string{"en", "it"}, ""},
		{"", []string{"en", "it"}, ""},
	} {
		if got := preferredLanguage(item.header, item.available); got != item.want {
			t.Errorf("%q: got %q, want %q", item.header, got, item.want)
		}
	}
}

func TestAnAddressIsDecodedLikeInABrowser(t *testing.T) {
	for path, want := range map[string]string{"/%C3%BCber-uns/": "/über-uns", "/a%2Fb": "/a%2Fb", "/": "/", "/%": "/%"} {
		same(t, cleanPath(path), want)
	}
	for _, path := range []string{"/%E0%A4%A", "/%", "/%ü", "/%FF"} {
		if _, ok := decodeURI(path); ok {
			t.Errorf("%s is readable", path)
		}
	}
}

func TestARedirectWorksWithAndWithoutASlashAtTheEnd(t *testing.T) {
	soon := false
	all := []redirect{
		{From: "/blog/", To: "/über"},
		{From: "/away", To: "//evil.example"},
		{From: "/back", To: `/\evil.example`},
		{From: "/soon", To: "https://example.com/a%20b", Permanent: &soon},
	}
	for path, want := range map[string]string{
		"/blog": "/%C3%BCber", "/away": "", "/back": "", "/soon": "https://example.com/a%20b", "/nothing": "",
	} {
		to, permanent := findRedirect(all, path)
		same(t, to, want)
		same(t, permanent, path == "/blog")
	}
}
