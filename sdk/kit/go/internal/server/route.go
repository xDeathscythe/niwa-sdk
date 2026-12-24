package server

import (
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type routeKind int

const (
	routePage routeKind = iota
	// Go to another address of this site.
	routeRedirect
	routeMarkdown
	// llms.txt or feed.xml of one language.
	routeContentFile
	// A file, the Studio or an API.
	routePass
	// An address that cannot be read. Answer 400.
	routeInvalid
)

type route struct {
	kind routeKind
	// The page, the name of the file or the target of the redirect.
	path     string
	status   int
	language string
}

type weighted struct {
	name    string
	quality float64
}

// readWeighted reads the entries of an Accept header with their quality.
func readWeighted(header string) []weighted {
	var entries []weighted
	for part := range strings.SplitSeq(header, ",") {
		name, options, _ := strings.Cut(part, ";")
		entry := weighted{strings.ToLower(strings.TrimSpace(name)), 1}
		for option := range strings.SplitSeq(options, ";") {
			if value, ok := strings.CutPrefix(strings.TrimSpace(option), "q="); ok {
				// A quality that is not a number counts as 0.
				entry.quality, _ = strconv.ParseFloat(value, 64)
			}
		}
		if entry.name != "" {
			entries = append(entries, entry)
		}
	}
	return entries
}

// wantsMarkdown is true for agents that ask for text/markdown. Browsers never do.
func wantsMarkdown(accept string) bool {
	entries := readWeighted(accept)
	quality := func(name string) float64 {
		at := slices.IndexFunc(entries, func(entry weighted) bool { return entry.name == name })
		if at < 0 {
			return 0
		}
		return entries[at].quality
	}
	markdown := quality("text/markdown")
	return markdown > 0 && markdown >= quality("text/html")
}

// preferredLanguage returns the best language of the site for a visitor, or "" when none matches.
func preferredLanguage(header string, available []string) string {
	wanted := readWeighted(header)
	slices.SortStableFunc(wanted, func(a, b weighted) int {
		if a.quality > b.quality {
			return -1
		}
		if a.quality < b.quality {
			return 1
		}
		return 0
	})
	base := func(tag string) string {
		first, _, _ := strings.Cut(strings.ToLower(tag), "-")
		return first
	}
	for _, entry := range wanted {
		if !(entry.quality > 0) {
			continue
		}
		// sr-Latn-RS finds sr-Latn first. A reader of sr-RS still gets it rather than another language.
		exact, related := "", ""
		for _, id := range available {
			if strings.HasPrefix(entry.name+"-", strings.ToLower(id)+"-") && len(id) > len(exact) {
				exact = id
			}
			if related == "" && base(id) == base(entry.name) {
				related = id
			}
		}
		if exact != "" {
			return exact
		}
		if related != "" {
			return related
		}
	}
	return ""
}

var (
	contentFiles = []string{"llms.txt", "feed.xml"}
	fileEnding   = regexp.MustCompile(`\.[A-Za-z0-9]+$`)
)

func isFile(path string) bool {
	last := path[strings.LastIndex(path, "/")+1:]
	return fileEnding.MatchString(last) && !strings.HasSuffix(last, ".md") && !slices.Contains(contentFiles, last)
}

// decide says what happens to an address before a page is made.
func decide(config *Config, path, query string, header http.Header) route {
	// Browsers read "//example.com" and "/\example.com" as the address of another site.
	_, readable := decodeURI(path)
	if !readable || !strings.HasPrefix(path, "/") || strings.HasPrefix(path, "//") || strings.Contains(path, `\`) {
		return route{kind: routeInvalid}
	}
	move := func(path string, status int) route {
		to := "/" + strings.Trim(path, "/")
		if query != "" {
			to += "?" + query
		}
		return route{kind: routeRedirect, path: to, status: status}
	}
	first, rest, _ := strings.Cut(path[1:], "/")
	if first == "api" || first == "studio" || isFile(path) {
		return route{kind: routePass}
	}
	several := len(config.languages) > 1
	// The default language has no prefix, so the prefixed address would be a second copy.
	if several && first == config.defaultLanguage() {
		return move(rest, http.StatusPermanentRedirect)
	}
	if path != "/" && strings.HasSuffix(path, "/") {
		return move(path, http.StatusPermanentRedirect)
	}
	if page, ok := strings.CutSuffix(path, ".md"); ok {
		if page == "/index" {
			page = "/"
		}
		return route{kind: routeMarkdown, path: page}
	}
	language, file := config.defaultLanguage(), path[1:]
	if first != language && config.language(first) != nil {
		language, file = first, rest
	}
	if slices.Contains(contentFiles, file) {
		return route{kind: routeContentFile, path: file, language: language}
	}
	if wantsMarkdown(header.Get("Accept")) {
		return route{kind: routeMarkdown, path: path}
	}
	// Only the homepage follows the browser language, and only for someone who arrives from outside.
	// Inside the site the visitor has already chosen, so no cookie is needed to remember it.
	if path == "/" && several && header.Get("Sec-Fetch-Site") != "same-origin" {
		var available []string
		for _, item := range config.publicLanguages() {
			available = append(available, item.ID)
		}
		preferred := preferredLanguage(header.Get("Accept-Language"), available)
		if preferred != "" && preferred != config.defaultLanguage() {
			return move(preferred, http.StatusTemporaryRedirect)
		}
	}
	return route{kind: routePage, path: path}
}
