package server

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
)

type articleCard struct {
	ID          string `json:"_id"`
	Title       string
	Path        string
	Excerpt     string
	PublishedAt string
	Cover       *Picture
	Category    string
}

func (c *Config) articleListMarkdown(articles []articleCard) string {
	var rows []string
	for _, item := range articles {
		about := before(": ", line(item.Excerpt))
		rows = append(rows, fmt.Sprintf("- [%s](%s)%s", line(item.Title), c.absolute(item.Path), about))
	}
	return strings.Join(rows, "\n")
}

type articleListView struct {
	*View
	Articles []articleCard
}

// Latest are as many articles as the editor asked for.
func (s *section) Latest() []articleCard { return s.Articles[:min(s.Count, len(s.Articles))] }

// feed is /feed.xml: the newest articles for feed readers, one feed for each language.
func (s *server) feed(ctx context.Context, w http.ResponseWriter, language string) error {
	site, err := s.getSite(ctx, language, false)
	if err != nil {
		return err
	}
	items, err := s.getInventory(ctx)
	if err != nil {
		return err
	}
	if site == nil {
		missing(w, "Not found")
		return nil
	}
	items = slices.DeleteFunc(items, func(item inventoryItem) bool {
		return item.Type != "article" || item.Language != language
	})
	// Sanity writes every date in the same form, so the text sorts by time.
	slices.SortStableFunc(items, func(a, b inventoryItem) int { return strings.Compare(b.PublishedAt, a.PublishedAt) })
	var out strings.Builder
	fmt.Fprintf(&out, "%s\n<rss version=\"2.0\"><channel><title>%s</title><link>%s</link><description>%s</description><language>%s</language>",
		`<?xml version="1.0" encoding="UTF-8"?>`, xml(site.Name), xml(s.config.absolute(s.config.homePath(language))),
		xml(site.MetaDescription), language)
	for _, item := range items[:min(50, len(items))] {
		published, err := moment(item.PublishedAt)
		if err != nil {
			return err
		}
		address := xml(s.config.absolute(item.Path))
		fmt.Fprintf(&out, "<item><title>%s</title><link>%s</link><guid>%s</guid><pubDate>%s</pubDate><description>%s</description></item>",
			xml(item.Title), address, address, published.Format(http.TimeFormat), xml(item.Excerpt))
	}
	writeFile(w, "application/rss+xml", out.String()+"</channel></rss>\n")
	return nil
}
