package server

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"strings"

	"github.com/romshark/cldr/locale"
)

type language struct {
	ID    string
	Title string
	// For link previews, for example "en_US".
	Locale string
	Draft  bool
	// For dates, prices and names of countries.
	tag locale.Tag
}

type mail struct{ key, from, to string }

// Config holds the settings from the environment, the languages and queries from sanity/export.json and
// the words from src/i18n.
type Config struct {
	// Empty while `npm run dev` shows the example content.
	projectID     string
	dataset       string
	apiHost       string
	apiVersion    string
	readToken     string
	writeToken    string
	webhookSecret string
	// Public address of the site, without a slash at the end.
	origin          string
	password        string
	mail            *mail
	turnstileKey    string
	turnstileSecret string
	// `npm run dev` sets it.
	dev bool
	// The first language is the default one.
	languages []language
	queries   queries
	words     map[string]map[string]string
	// kit:niwa
	niwa *niwaStore
	// /kit:niwa
}

type queries struct{ Page, Site, Inventory, Redirects string }

// ReadConfig returns an error with one sentence for the person who starts the server. An empty variable
// counts as not set.
func ReadConfig(get func(string) string, files fs.FS) (*Config, error) {
	projectID, apiHost := get("SANITY_PROJECT_ID"), get("SANITY_API_HOST")
	if apiHost == "" {
		if projectID == "" {
			return nil, errors.New(`no Sanity project yet: connect one with "npm run setup", or see the example content with "npm run dev"`)
		}
		apiHost = "https://" + projectID + ".api.sanity.io"
	}
	site, err := url.Parse(cmp.Or(get("SITE_URL"), "http://localhost:3000"))
	if err != nil || site.Host == "" || site.Scheme != "http" && site.Scheme != "https" {
		return nil, errors.New("SITE_URL is not an address")
	}
	var export struct {
		APIVersion string
		Languages  []language
		Queries    queries
	}
	if err := readJSON(files, "sanity/export.json", &export); err != nil {
		return nil, err
	}
	words := map[string]map[string]string{}
	for i := range export.Languages {
		item := &export.Languages[i]
		if item.tag, err = locale.Parse(item.ID); err != nil {
			return nil, err
		}
		own := map[string]string{}
		if err := readJSON(files, "src/i18n/"+item.ID+".json", &own); err != nil {
			return nil, err
		}
		words[item.ID] = own
	}
	config := &Config{
		projectID:       projectID,
		dataset:         cmp.Or(get("SANITY_DATASET"), "production"),
		apiHost:         apiHost,
		apiVersion:      export.APIVersion,
		readToken:       get("SANITY_READ_TOKEN"),
		writeToken:      get("SANITY_WRITE_TOKEN"),
		webhookSecret:   get("SANITY_WEBHOOK_SECRET"),
		origin:          site.Scheme + "://" + site.Host,
		password:        get("SITE_PASSWORD"),
		turnstileKey:    get("TURNSTILE_SITE_KEY"),
		turnstileSecret: get("TURNSTILE_SECRET_KEY"),
		dev:             get("SITE_DEV") != "",
		languages:       export.Languages,
		queries:         export.Queries,
		words:           words,
	}
	if key, from, to := get("RESEND_API_KEY"), get("CONTACT_FROM"), get("CONTACT_TO"); key != "" && from != "" && to != "" {
		config.mail = &mail{key, from, to}
	}
	// kit:niwa
	if store := get("NIWA_STORE"); store != "" {
		config.niwa = &niwaStore{store, cmp.Or(get("NIWA_BASE"), "https://hub.niwachat.com")}
	}
	// /kit:niwa
	return config, nil
}

func readJSON(files fs.FS, name string, into any) error {
	text, err := fs.ReadFile(files, name)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(text, into); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}

func (c *Config) defaultLanguage() string { return c.languages[0].ID }

// language returns nil for an ID that the site does not have.
func (c *Config) language(id string) *language {
	for i := range c.languages {
		if c.languages[i].ID == id {
			return &c.languages[i]
		}
	}
	return nil
}

// publicLanguages are the ones that visitors and search engines find.
func (c *Config) publicLanguages() []language {
	var public []language
	for _, item := range c.languages {
		if !item.Draft {
			public = append(public, item)
		}
	}
	return public
}

func (c *Config) homePath(language string) string {
	if language == c.defaultLanguage() {
		return "/"
	}
	return "/" + language
}

// languageOf returns the language of a public address.
func (c *Config) languageOf(path string) string {
	first, _, _ := strings.Cut(strings.TrimPrefix(path, "/"), "/")
	if c.language(first) != nil {
		return first
	}
	return c.defaultLanguage()
}

// indexable keeps copies with a password out of search engines.
func (c *Config) indexable() bool { return c.password == "" }
