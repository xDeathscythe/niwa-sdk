package server

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
)

const previewCookie = "site-preview"

// proof is a value that nobody can make without the read token. A new token ends every preview.
func proof(token string) string {
	code := hmac.New(sha256.New, []byte(token))
	code.Write([]byte("preview"))
	return hex.EncodeToString(code.Sum(nil))
}

func isPreview(config *Config, r *http.Request) bool {
	cookie, err := r.Cookie(previewCookie)
	return err == nil && config.readToken != "" && hmac.Equal([]byte(cookie.Value), []byte(proof(config.readToken)))
}

// setPreview starts a preview, or ends it with an empty value.
func setPreview(config *Config, w http.ResponseWriter, value string) {
	cookie := &http.Cookie{Name: previewCookie, Value: value, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode}
	if strings.HasPrefix(config.origin, "https:") {
		// The Studio can be on another domain, and it shows the site in a frame.
		cookie.Secure, cookie.SameSite, cookie.Partitioned = true, http.SameSiteNoneMode, true
	}
	if value == "" {
		cookie.MaxAge = -1
	}
	http.SetCookie(w, cookie)
}

// The same check as @sanity/preview-url-secret: a secret that Sanity made for one signed-in editor in the
// last hour, or the one of a shared preview.
const secretQuery = `count(*[_type == "sanity.previewUrlSecret" && secret == $secret
      && dateTime(_updatedAt) > dateTime(now()) - 3600]
    + *[_id == "sanity-preview-url-secret.share-access" && _type == "sanity.previewUrlShareAccess"
      && secret == $secret]) > 0`

func (l *loader) isSecret(ctx context.Context, secret string) (bool, error) {
	if strings.TrimSpace(secret) == "" {
		return false, nil
	}
	valid, err := l.ask[bool](ctx, "2025-02-19", "raw", secretQuery, map[string]any{"secret": secret})
	return valid != nil && *valid, err
}

// enablePreview is what the Studio opens.
func (s *server) enablePreview(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	if s.config.readToken == "" {
		http.Error(w, "SANITY_READ_TOKEN is missing", http.StatusServiceUnavailable)
		return
	}
	valid, err := s.loader.isSecret(r.Context(), query.Get("sanity-preview-secret"))
	if err != nil {
		slog.Error("Preview", "error", err)
		http.Error(w, "Sanity does not answer", http.StatusServiceUnavailable)
		return
	}
	if !valid {
		http.Error(w, "Wrong secret", http.StatusUnauthorized)
		return
	}
	// Only the path is used, so the address cannot lead to another site.
	path := ""
	if page, err := url.Parse(query.Get("sanity-preview-pathname")); err == nil {
		path = strings.TrimLeft(page.Path, `/\`)
	}
	setPreview(s.config, w, proof(s.config.readToken))
	w.Header().Set("Location", "/"+encodeURI(path))
	w.WriteHeader(http.StatusTemporaryRedirect)
}

// disablePreview answers the Studio, which opens the address, and the bar on the page, which sends a form.
func (s *server) disablePreview(w http.ResponseWriter, _ *http.Request) {
	setPreview(s.config, w, "")
	w.Header().Set("Location", "/")
	w.WriteHeader(http.StatusSeeOther)
}
