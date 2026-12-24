package server

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
)

var signatureForm = regexp.MustCompile(`^t=(\d+)[, ]+v1=([^, ]+)$`)

// isSigned checks the header "t=TIME,v1=SIGNATURE", where the signature covers "TIME.BODY".
func isSigned(secret, signature string, body []byte) bool {
	header := signatureForm.FindStringSubmatch(strings.TrimSpace(signature))
	if header == nil {
		return false
	}
	code := hmac.New(sha256.New, []byte(secret))
	code.Write([]byte(header[1] + "."))
	code.Write(body)
	return hmac.Equal([]byte(base64.RawURLEncoding.EncodeToString(code.Sum(nil))), []byte(header[2]))
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	// An error here means that the visitor has left.
	_ = json.NewEncoder(w).Encode(value)
}

// revalidate clears the cache when Sanity says that something was published, changed or deleted. The
// filter in scripts/setup.mjs leaves out drafts and messages from the contact form.
func (s *server) revalidate(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	switch {
	case err != nil:
		writeJSON(w, http.StatusBadRequest, object{"error": "The body cannot be read"})
	case s.config.webhookSecret == "":
		writeJSON(w, http.StatusServiceUnavailable, object{"error": "SANITY_WEBHOOK_SECRET is missing"})
	case !isSigned(s.config.webhookSecret, r.Header.Get("Sanity-Webhook-Signature"), body):
		writeJSON(w, http.StatusUnauthorized, object{"error": "Wrong signature"})
	default:
		s.loader.clearContent()
		writeJSON(w, http.StatusOK, object{"cleared": true})
	}
}
