package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"net/http"
	"sync"
	"time"
)

// Articles with a future date appear by themselves: nothing is published at that moment, so no webhook comes.
const longest = time.Hour

// loader reads content. Answers stay in the memory of the process until the webhook clears them. Many
// requests share one answer, so nothing may change it.
type loader struct {
	config *Config
	http   http.Client

	mu      sync.Mutex
	answers map[string]answer
	// How often the webhook cleared the cache.
	cleared int
}

type answer struct {
	value any
	until time.Time
	// Comes from Sanity, so the webhook clears it.
	content bool
}

func newLoader(config *Config) *loader {
	return &loader{config: config, http: http.Client{Timeout: 8 * time.Second}, answers: map[string]answer{}}
}

// load is the one function that reads content. It returns nil when Sanity has nothing. A preview neither
// reads nor fills the cache.
func (l *loader) load[T any](ctx context.Context, query string, params map[string]any, draft bool) (*T, error) {
	version := l.config.apiVersion
	if draft {
		return l.ask[T](ctx, version, "drafts", query, params)
	}
	names, err := json.Marshal(params)
	if err != nil {
		return nil, err
	}
	return l.remember(query+string(names), longest, true, func() (*T, error) {
		return l.ask[T](ctx, version, "published", query, params)
	})
}

func (l *loader) ask[T any](ctx context.Context, version, perspective, query string, params map[string]any) (*T, error) {
	address := fmt.Sprintf("%s/v%s/data/query/%s?perspective=%s", l.config.apiHost, version, l.config.dataset, perspective)
	var found struct{ Result *T }
	body := map[string]any{"query": query, "params": params}
	if err := l.post(ctx, address, l.config.readToken, body, &found); err != nil {
		return nil, err
	}
	return found.Result, nil
}

// remember returns a kept answer or makes a new one.
func (l *loader) remember[T any](key string, keep time.Duration, content bool, fetch func() (*T, error)) (*T, error) {
	l.mu.Lock()
	saved, cleared := l.answers[key], l.cleared
	l.mu.Unlock()
	if value, ok := saved.value.(*T); ok && time.Now().Before(saved.until) {
		return value, nil
	}
	value, err := fetch()
	if err != nil {
		return nil, err
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	// Any visitor can ask for pages that do not exist, so "nothing" is not kept. An answer from before the
	// last publish is not kept either.
	if value != nil && cleared == l.cleared {
		l.answers[key] = answer{value, time.Now().Add(keep), content}
	}
	return value, nil
}

func (l *loader) clearContent() {
	l.mu.Lock()
	defer l.mu.Unlock()
	maps.DeleteFunc(l.answers, func(_ string, saved answer) bool { return saved.content })
	l.cleared++
}

// post sends JSON and reads the JSON of the answer.
func (l *loader) post(ctx context.Context, address, token string, body, into any) error {
	data, err := json.Marshal(body)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, address, bytes.NewReader(data))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	return l.send(request, into)
}

func (l *loader) send(request *http.Request, into any) error {
	answer, err := l.http.Do(request)
	if err != nil {
		return err
	}
	defer answer.Body.Close()
	if answer.StatusCode >= 300 {
		reason, _ := io.ReadAll(io.LimitReader(answer.Body, 500))
		return fmt.Errorf("%s answered %s %s", request.URL.Host, answer.Status, reason)
	}
	return json.NewDecoder(answer.Body).Decode(into)
}
