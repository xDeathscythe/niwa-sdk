package server

import (
	"crypto/sha256"
	"crypto/subtle"
	"net/http"
)

// allowed is false when SITE_PASSWORD="user:password" is set and the visitor did not send it.
func allowed(config *Config, r *http.Request) bool {
	// Sanity signs its request to the webhook itself.
	if config.password == "" || r.URL.Path == "/api/revalidate" {
		return true
	}
	user, password, _ := r.BasicAuth()
	given, wanted := sha256.Sum256([]byte(user+":"+password)), sha256.Sum256([]byte(config.password))
	return subtle.ConstantTimeCompare(given[:], wanted[:]) == 1
}

// guard asks for the password of the whole site and adds the headers of every answer.
func guard(config *Config, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		header.Set("X-Content-Type-Options", "nosniff")
		header.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		// The Studio shows the site in a frame on the same origin.
		header.Set("X-Frame-Options", "SAMEORIGIN")
		header.Set("Permissions-Policy", "camera=(), geolocation=()")
		if !allowed(config, r) {
			header.Set("WWW-Authenticate", `Basic realm="Preview", charset="UTF-8"`)
			header.Set("Cache-Control", "no-store")
			http.Error(w, "Password required", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}
