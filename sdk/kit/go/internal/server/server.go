// Package server decides what the site does with a request. Start with route.go, then pages.go.
package server

import (
	"io/fs"
	"net/http"
	"strings"

	"github.com/klauspost/compress/gzhttp"
)

type server struct {
	config   *Config
	loader   *loader
	visitors *visitors
	files    fs.FS
	views    *views
}

// New connects the addresses with the functions that answer them. Pages are not listed here, because
// their addresses come from Sanity.
func New(config *Config, files fs.FS) (http.Handler, error) {
	views, err := newViews(config, files)
	if err != nil {
		return nil, err
	}
	s := &server{config, newLoader(config), newVisitors(), files, views}

	api := http.NewServeMux()
	api.HandleFunc("POST /api/contact", s.contact)
	api.HandleFunc("POST /api/revalidate", s.revalidate)
	api.HandleFunc("GET /api/draft/enable", s.enablePreview)
	api.HandleFunc("GET /api/draft/disable", s.disablePreview)
	api.HandleFunc("POST /api/draft/disable", s.disablePreview)

	// ServeMux would send "//about" to "/about" by itself, so it only gets the API.
	all := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			api.ServeHTTP(w, r)
		} else {
			s.page(w, r)
		}
	})
	return gzhttp.GzipHandler(guard(config, all)), nil
}
