package server

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"strings"
	"time"
)

const studioMissing = `Run "npm run setup" to connect a Sanity project, then "npm run studio".`

// page answers every address that is not an API: pages, files made from content, files on disk and the
// Studio.
func (s *server) page(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if err := s.respond(w, r); err != nil {
		slog.Error("Page", "path", r.URL.Path, "error", err)
		language := s.config.languageOf(r.URL.Path)
		view := &View{Language: language, T: s.config.words[language]}
		if err := s.html(w, http.StatusServiceUnavailable, "no-store", "error.html", view); err != nil {
			http.Error(w, "Something went wrong", http.StatusServiceUnavailable)
		}
	}
}

// respond writes nothing before it returns an error.
func (s *server) respond(w http.ResponseWriter, r *http.Request) error {
	ctx, draft := r.Context(), isPreview(s.config, r)
	// The address as the browser sent it.
	path, query, _ := strings.Cut(r.RequestURI, "?")
	switch to := decide(s.config, path, query, r.Header); to.kind {
	case routeInvalid:
		http.Error(w, "Bad request", http.StatusBadRequest)
		return nil
	case routeRedirect:
		w.Header().Set("Location", to.path)
		// The redirect of the homepage depends on the visitor.
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(to.status)
		return nil
	case routeMarkdown:
		return s.markdown(ctx, w, to.path)
	case routeContentFile:
		// kit:blog
		if to.path == "feed.xml" {
			return s.feed(ctx, w, to.language)
		}
		// /kit:blog
		if to.path == "llms.txt" {
			return s.llms(ctx, w, to.language)
		}
	case routePass:
		if done, err := s.file(w, r); done || err != nil {
			return err
		}
	}
	// An old address such as /about.html can have a redirect.
	return s.contentPage(ctx, w, cleanPath(path), draft)
}

// file returns false when no file has the address.
func (s *server) file(w http.ResponseWriter, r *http.Request) (bool, error) {
	path := r.URL.Path
	switch path {
	case "/sitemap.xml":
		return true, s.sitemap(r.Context(), w)
	case "/robots.txt":
		s.robots(w)
		return true, nil
	}
	if s.publicFile(w, r, path) {
		return true, nil
	}
	if path != "/studio" && !strings.HasPrefix(path, "/studio/") {
		return false, nil
	}
	// The Studio is one page that reads the rest of the address itself.
	if !s.publicFile(w, r, "/studio/index.html") {
		_, _ = io.WriteString(w, studioMissing)
	}
	return true, nil
}

func (s *server) publicFile(w http.ResponseWriter, r *http.Request, path string) bool {
	data, err := fs.ReadFile(s.files, "public"+path)
	if err != nil {
		return false
	}
	// The names stay the same after a deploy, so the browser asks each time. Files inside the program have
	// no date, so the answer is "not changed" when the content is the same.
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("ETag", fmt.Sprintf(`W/"%x"`, sha256.Sum256(data)))
	http.ServeContent(w, r, path, time.Time{}, bytes.NewReader(data))
	return true
}

func (s *server) contentPage(ctx context.Context, w http.ResponseWriter, path string, draft bool) error {
	config := s.config
	language := config.languageOf(path)
	page, err := s.getPage(ctx, path, draft)
	if err != nil {
		return err
	}
	if page == nil {
		to, permanent, err := s.getRedirect(ctx, path)
		if err != nil {
			return err
		}
		if to != "" {
			w.Header().Set("Location", to)
			status := http.StatusTemporaryRedirect
			if permanent {
				status = http.StatusPermanentRedirect
			}
			w.WriteHeader(status)
			return nil
		}
	}
	about, err := s.getSite(ctx, language, draft)
	if err != nil {
		return err
	}
	if about == nil {
		about = &site{Name: "Website"}
	}
	view := &View{
		Language:     language,
		T:            config.words[language],
		Home:         config.homePath(language),
		Site:         about,
		Page:         page,
		Preview:      draft,
		TurnstileKey: config.turnstileKey,
		// kit:niwa
		Niwa: config.niwa,
		// /kit:niwa
	}
	// This page in the other languages, or their homepage when there is no translation.
	for _, item := range config.publicLanguages() {
		to := languageLink{item.ID, item.Title, config.homePath(item.ID)}
		if page != nil {
			for _, other := range page.Translations {
				if other.Language == item.ID {
					to.Path = other.Path
				}
			}
		}
		view.Languages = append(view.Languages, to)
	}
	if page == nil {
		return s.html(w, http.StatusNotFound, "no-store", "shell.html", view)
	}
	view.SEO = config.seoOf(page, about)
	view.Structured = config.structuredData(page, about, view.SEO)
	// kit:niwa
	view.Offers = s.getOffers(ctx, page)
	// /kit:niwa
	caching := "public, max-age=0, must-revalidate"
	if draft {
		caching = "private, no-store"
	}
	return s.html(w, http.StatusOK, caching, "shell.html", view)
}

func (s *server) html(w http.ResponseWriter, status int, caching, template string, view *View) error {
	body, err := s.views.render(template, view)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", caching)
	// The same address answers with Markdown.
	w.Header().Add("Vary", "Accept")
	w.WriteHeader(status)
	_, _ = w.Write(body)
	return nil
}
