package server

import (
	"bytes"
	"cmp"
	"context"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
	"uuid"
)

// Without JavaScript a browser sends up to nine bytes for one letter, and a message has 5,000.
const maxBytes = 60_000

// The outcome of a message is the key in src/i18n and the ID on the page.
var formStatus = map[string]int{
	"formSent":    http.StatusOK,
	"formInvalid": http.StatusBadRequest,
	"formTooMany": http.StatusTooManyRequests,
	"formFailed":  http.StatusBadGateway,
}

const (
	window      = 10 * time.Minute
	perWindow   = 5
	maxVisitors = 5000
)

// visitors counts the messages of each address.
// ponytail: it counts inside one server process. With many instances add a rule in the firewall of the host.
type visitors struct {
	mu   sync.Mutex
	seen map[string][]time.Time
}

func newVisitors() *visitors { return &visitors{seen: map[string][]time.Time{}} }

func (v *visitors) tooMany(address string, now time.Time) bool {
	v.mu.Lock()
	defer v.mu.Unlock()
	if len(v.seen) > maxVisitors {
		clear(v.seen)
	}
	recent := []time.Time{now}
	for _, at := range v.seen[address] {
		if now.Sub(at) < window {
			recent = append(recent, at)
		}
	}
	v.seen[address] = recent
	return len(recent) > perWindow
}

type message struct{ name, email, text, page, language string }

var emailForm = regexp.MustCompile(`^[^\s\p{Z}@<>"]+@[^\s\p{Z}@<>"]+\.[^\s\p{Z}@<>"]+$`)

func readMessage(form url.Values) (message, bool) {
	field := func(name string, longest int) string {
		if value := form.Get(name); utf8.RuneCountInString(value) <= longest {
			return strings.TrimSpace(value)
		}
		return ""
	}
	found := message{name: oneLine(field("name", 120)), email: field("email", 254), text: field("message", 5000)}
	return found, found.name != "" && emailForm.MatchString(found.email) && utf8.RuneCountInString(found.text) >= 5
}

// looksAutomatic: people leave the hidden field empty and need longer than two seconds.
func looksAutomatic(form url.Values) bool {
	if form.Get("website") != "" {
		return true
	}
	took, err := strconv.ParseFloat(cmp.Or(strings.TrimSpace(form.Get("took")), "0"), 64)
	return form.Has("took") && err == nil && took < 2000
}

func (s *server) isHuman(ctx context.Context, form url.Values, address string) bool {
	if s.config.turnstileSecret == "" {
		return true
	}
	var answer struct{ Success bool }
	err := s.loader.post(ctx, "https://challenges.cloudflare.com/turnstile/v0/siteverify", "", map[string]any{
		"secret":   s.config.turnstileSecret,
		"response": form.Get("cf-turnstile-response"),
		"remoteip": address,
	}, &answer)
	return err == nil && answer.Success
}

// save returns false when the site has no key for it.
func (s *server) save(ctx context.Context, message message) (bool, error) {
	if s.config.writeToken == "" || s.config.projectID == "" {
		return false, nil
	}
	document := map[string]any{
		// The dot in the ID keeps the message private, also in a public dataset.
		"_id":      "submission." + uuid.New().String(),
		"_type":    "submission",
		"name":     message.name,
		"email":    message.email,
		"message":  message.text,
		"page":     message.page,
		"language": message.language,
	}
	address := fmt.Sprintf("%s/v%s/data/mutate/%s", s.config.apiHost, s.config.apiVersion, s.config.dataset)
	body := map[string]any{"mutations": []any{map[string]any{"create": document}}}
	return true, s.loader.post(ctx, address, s.config.writeToken, body, &struct{}{})
}

// send returns false when the site has no key for it.
func (s *server) send(ctx context.Context, message message) (bool, error) {
	mail := s.config.mail
	if mail == nil {
		return false, nil
	}
	return true, s.loader.post(ctx, "https://api.resend.com/emails", mail.key, map[string]any{
		"from":     mail.from,
		"to":       []string{mail.to},
		"reply_to": message.email,
		"subject":  fmt.Sprintf("%s (%s)", message.name, message.page),
		"text":     fmt.Sprintf("%s\n\n%s\n%s", message.text, message.name, message.email),
	}, &struct{}{})
}

func (s *server) deliver(ctx context.Context, message message) string {
	var saved, sent bool
	var saveError, sendError error
	var both sync.WaitGroup
	both.Go(func() { saved, saveError = s.save(ctx, message) })
	both.Go(func() { sent, sendError = s.send(ctx, message) })
	both.Wait()
	for _, err := range []error{saveError, sendError} {
		if err != nil {
			slog.Error("Contact form", "error", err)
		}
	}
	if saved && saveError == nil || sent && sendError == nil {
		return "formSent"
	}
	if !saved && !sent {
		if s.config.dev {
			slog.Info("Contact form works. Connect Sanity or Resend to receive messages (see .env.example).")
			return "formSent"
		}
		slog.Error("Contact form: set SANITY_WRITE_TOKEN, or RESEND_API_KEY with CONTACT_FROM and CONTACT_TO.")
	}
	// A message nobody receives must not look sent.
	return "formFailed"
}

func sameSite(r *http.Request) bool {
	origin, err := url.Parse(r.Header.Get("Origin"))
	return err == nil && origin.Host != "" && origin.Host == cmp.Or(r.Header.Get("X-Forwarded-Host"), r.Host)
}

var pageForm = regexp.MustCompile(`^/(?:[^/\s\p{Z}?#\\][^\s\p{Z}?#\\]{0,299})?$`)

// readForm returns nil when the form is too large or not a form. The size counts while the body arrives,
// because the header can be missing.
func readForm(r *http.Request) url.Values {
	body, err := io.ReadAll(io.LimitReader(r.Body, maxBytes+1))
	if err != nil || len(body) > maxBytes {
		return nil
	}
	r.Body = io.NopCloser(bytes.NewReader(body))
	if strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/") {
		err = r.ParseMultipartForm(maxBytes)
	} else {
		err = r.ParseForm()
	}
	if err != nil {
		return nil
	}
	return r.PostForm
}

// contact checks a message, then saves it in Sanity and sends an email.
func (s *server) contact(w http.ResponseWriter, r *http.Request) {
	// Read before any refusal: a connection with an unread body breaks, and the browser never sees the answer.
	form := readForm(r)
	if !sameSite(r) {
		http.Error(w, "Not allowed", http.StatusForbidden)
		return
	}
	if form == nil {
		http.Error(w, "Not allowed", http.StatusBadRequest)
		return
	}
	message, complete := readMessage(form)
	message.language, message.page = form.Get("language"), form.Get("page")
	if s.config.language(message.language) == nil {
		message.language = s.config.defaultLanguage()
	}
	if !pageForm.MatchString(message.page) {
		message.page = "/"
	}
	// Behind a proxy the first address is the visitor.
	address, _, _ := strings.Cut(r.Header.Get("X-Forwarded-For"), ",")
	if address = strings.TrimSpace(address); address == "" {
		address, _, _ = net.SplitHostPort(r.RemoteAddr)
	}
	// A message arrives also when the visitor leaves at once.
	ctx := context.WithoutCancel(r.Context())

	outcome := "formFailed"
	switch {
	case !complete:
		outcome = "formInvalid"
	case looksAutomatic(form):
		// A bot learns nothing from the answer.
		outcome = "formSent"
	case s.visitors.tooMany(address, time.Now()):
		outcome = "formTooMany"
	case s.isHuman(ctx, form, address):
		outcome = s.deliver(ctx, message)
	}

	w.Header().Set("Cache-Control", "no-store")
	if strings.Contains(r.Header.Get("Accept"), "application/json") {
		words := s.config.words[message.language]
		writeJSON(w, formStatus[outcome], object{"sent": outcome == "formSent", "message": words[outcome]})
		return
	}
	// Without JavaScript the browser goes back to the page, which shows the matching sentence.
	w.Header().Set("Location", encodeURI(message.page)+"#"+outcome)
	w.WriteHeader(http.StatusSeeOther)
}
