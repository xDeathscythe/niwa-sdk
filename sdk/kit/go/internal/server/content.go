package server

import (
	"context"
	"slices"
	"strings"
)

// The types hold what the queries return. The full description is in sanity/types.ts. The names of the
// fields are the ones of the query, and encoding/json does not mind the capital letter.
type link struct {
	ID     string `json:"_key"`
	Label  string
	Kind   string
	Path   string
	Anchor string
	URL    string
	Email  string
	Phone  string
	File   string
	NewTab bool
}

// Picture is an image with the cut that the editor chose.
type Picture struct {
	Alt     string
	Crop    struct{ Top, Bottom, Left, Right float64 }
	Hotspot *struct{ X, Y float64 }
	Asset   *asset
}

type asset struct {
	ID            string `json:"_id"`
	URL           string
	Width, Height float64
	// A tiny version of the image as a data address.
	Preview string
}

type media struct {
	Kind          string
	Loop          bool
	Width, Height float64
	Image         *Picture
	File          string
	// kit:mux
	Video struct{ PlaybackID, Ratio string }
	// /kit:mux
}

// block is one part of a rich text: a paragraph, a heading, a line of a list, or an image or video.
type block struct {
	Type     string `json:"_type"`
	Style    string
	ListItem string
	Level    int
	Children []span
	MarkDefs []link
	media
}

type span struct {
	Text  string
	Marks []string
}

// section has the fields of every section and of every item in a section, because most of them share the
// same names. A field with a new name gets a line here.
type section struct {
	ID       string `json:"_key"`
	Type     string `json:"_type"`
	Anchor   string
	Heading  string
	Text     string
	Body     []block
	Links    []link
	Link     *link
	Media    *media
	Image    *Picture
	Items    []section
	Layout   string
	Side     string
	Width    string
	Caption  string
	Quote    string
	Person   string
	Position string
	Value    string
	Label    string
	Question string
	Count    int
	// An item of a gallery is a picture itself.
	Picture
	// kit:blog
	Articles []articleCard
	// /kit:blog
}

type translation struct{ Language, Path string }

type page struct {
	ID            string `json:"_id"`
	Type          string `json:"_type"`
	UpdatedAt     string `json:"_updatedAt"`
	Title         string
	Path          string
	Language      string
	ServeMarkdown *bool
	SEO           struct {
		MetaTitle, MetaDescription string
		NoIndex                    bool
		ShareImage                 *Picture
	}
	Translations []translation
	Sections     []section
	ValidFrom    string
	Body         []block
	Text         string
	// kit:blog
	Excerpt     string
	PublishedAt string
	Cover       *Picture
	Author      *struct {
		Name, URL, Bio string
		Image          *Picture
	}
	// The page that lists the articles.
	Index    *struct{ Title, Path string }
	Articles []articleCard
	// /kit:blog
}

type site struct {
	Name            string
	MetaDescription string
	Email           string
	Phone           string
	Address         struct{ Street, PostalCode, City, Country string }
	Profiles        []string
	FooterText      string
	ServeLlms       *bool
	Llms            string
	Logo            *Picture
	ShareImage      *Picture
	HeaderLinks     []link
	FooterLinks     []link
}

type inventoryItem struct {
	Type         string `json:"_type"`
	UpdatedAt    string `json:"_updatedAt"`
	Title        string
	Path         string
	Language     string
	PublishedAt  string
	NoIndex      bool
	Excerpt      string
	Description  string
	Translations []translation
}

type redirect struct {
	From, To  string
	Permanent *bool
}

// about is the text that describes the page when an editor wrote no description for search engines.
func (p *page) about() string {
	// kit:blog
	if p.Excerpt != "" {
		return p.Excerpt
	}
	// /kit:blog
	return p.Text
}

// OpensWithHero is true when the first section has the main heading of the page.
func (p *page) OpensWithHero() bool { return len(p.Sections) > 0 && p.Sections[0].Type == "hero" }

// A switch in the Studio that nobody has touched counts as on.
func on(value *bool) bool { return value == nil || *value }

// getPage returns nil when there is no page at the address.
func (s *server) getPage(ctx context.Context, path string, draft bool) (*page, error) {
	params := map[string]any{"path": path, "language": s.config.languageOf(path), "preview": draft}
	return s.loader.load[page](ctx, s.config.queries.Page, params, draft)
}

// getSite returns nil when the site document is not published yet.
func (s *server) getSite(ctx context.Context, language string, draft bool) (*site, error) {
	return s.loader.load[site](ctx, s.config.queries.Site, map[string]any{"language": language}, draft)
}

// getInventory returns every public page that search engines may list.
func (s *server) getInventory(ctx context.Context) ([]inventoryItem, error) {
	languages := []string{}
	for _, language := range s.config.publicLanguages() {
		languages = append(languages, language.ID)
	}
	params := map[string]any{"languages": languages, "language": s.config.defaultLanguage()}
	all, err := s.loader.load[[]inventoryItem](ctx, s.config.queries.Inventory, params, false)
	if err != nil || all == nil {
		return nil, err
	}
	var listed []inventoryItem
	for _, item := range *all {
		if !item.NoIndex {
			listed = append(listed, item)
		}
	}
	return listed, nil
}

// getRedirect says where an old address leads. The address is empty when nobody made a redirect.
func (s *server) getRedirect(ctx context.Context, path string) (to string, permanent bool, err error) {
	all, err := s.loader.load[[]redirect](ctx, s.config.queries.Redirects, map[string]any{}, false)
	if err != nil || all == nil {
		return "", false, err
	}
	to, permanent = findRedirect(*all, path)
	return to, permanent, nil
}

func findRedirect(all []redirect, path string) (to string, permanent bool) {
	at := slices.IndexFunc(all, func(item redirect) bool { return cleanPath(item.From) == path })
	if at < 0 {
		return "", false
	}
	to = all[at].To
	// The Studio checks this too. Never send a visitor to an address with an unexpected form.
	inside := strings.HasPrefix(to, "/") && !strings.HasPrefix(to, "//") && !strings.Contains(to, `\`)
	if !inside && !strings.HasPrefix(to, "https://") {
		return "", false
	}
	if decoded, ok := decodeURI(to); ok {
		to = decoded
	}
	return encodeURI(to), on(all[at].Permanent)
}
