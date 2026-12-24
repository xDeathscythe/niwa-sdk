package server

import (
	"context"
	"fmt"
	"net/http"
	"strings"
)

// Files made from content: sitemap.xml, robots.txt, llms.txt and the Markdown pages.

var xmlSigns = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")

func xml(text string) string {
	return xmlSigns.Replace(strings.Map(func(sign rune) rune {
		// Control characters are not allowed in XML, escaped or not.
		if sign < ' ' && sign != '\t' && sign != '\n' && sign != '\r' {
			return -1
		}
		return sign
	}, text))
}

func writeFile(w http.ResponseWriter, mediaType, text string) {
	w.Header().Set("Content-Type", mediaType+"; charset=utf-8")
	// No shared cache may keep these files: the webhook could not clear it.
	w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
	// An error here means that the visitor has left.
	_, _ = w.Write([]byte(text))
}

func missing(w http.ResponseWriter, text string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNotFound)
	_, _ = w.Write([]byte(text))
}

func (s *server) sitemap(ctx context.Context, w http.ResponseWriter) error {
	items, err := s.getInventory(ctx)
	if err != nil {
		return err
	}
	var out strings.Builder
	out.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n" +
		`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">` + "\n")
	for _, item := range items {
		fmt.Fprintf(&out, "<url><loc>%s</loc><lastmod>%s</lastmod>", xml(s.config.absolute(item.Path)), xml(item.UpdatedAt))
		for _, other := range s.config.alternates(item.Translations) {
			fmt.Fprintf(&out, `<xhtml:link rel="alternate" hreflang="%s" href="%s"/>`, other.Language, xml(other.URL))
		}
		out.WriteString("</url>\n")
	}
	writeFile(w, "application/xml", out.String()+"</urlset>\n")
	return nil
}

func (s *server) robots(w http.ResponseWriter) {
	rules := "Disallow: /"
	if s.config.indexable() {
		rules = "Allow: /\nDisallow: /api/\nDisallow: /studio"
	}
	writeFile(w, "text/plain", fmt.Sprintf("User-agent: *\n%s\n\nSitemap: %s/sitemap.xml\n", rules, s.config.origin))
}

// llms is the list of pages for AI agents, in the language of the address: /llms.txt and /it/llms.txt.
func (s *server) llms(ctx context.Context, w http.ResponseWriter, language string) error {
	site, err := s.getSite(ctx, language, false)
	if err != nil {
		return err
	}
	if site == nil || !on(site.ServeLlms) {
		missing(w, "Not found")
		return nil
	}
	if site.Llms != "" {
		writeFile(w, "text/plain", strings.ReplaceAll(site.Llms, "{origin}", s.config.origin))
		return nil
	}
	items, err := s.getInventory(ctx)
	if err != nil {
		return err
	}
	var pages, articles, others []string
	for _, item := range items {
		if item.Language != language {
			continue
		}
		row := fmt.Sprintf("- [%s](%s)%s", item.Title, s.config.absolute(item.Path), before(": ", oneLine(item.Description)))
		if item.Type == "article" {
			articles = append(articles, row)
		} else {
			pages = append(pages, row)
		}
	}
	for _, other := range s.config.publicLanguages() {
		if other.ID != language {
			home := strings.TrimSuffix(s.config.homePath(other.ID), "/")
			others = append(others, fmt.Sprintf("- [%s](%s%s/llms.txt)", other.Title, s.config.origin, home))
		}
	}
	writeFile(w, "text/plain", joinFilled("\n\n",
		"# "+site.Name,
		"> "+site.MetaDescription,
		"Add .md to the address of a page, or ask for text/markdown, to read it as Markdown.",
		before("## Pages\n\n", strings.Join(pages, "\n")),
		before("## Articles\n\n", strings.Join(articles, "\n")),
		before("## Other languages\n\n", strings.Join(others, "\n")),
	)+"\n")
	return nil
}

// markdown is one page as Markdown, for /about.md and for requests that accept text/markdown.
func (s *server) markdown(ctx context.Context, w http.ResponseWriter, address string) error {
	path := cleanPath(address)
	page, err := s.getPage(ctx, path, false)
	if err != nil {
		return err
	}
	site, err := s.getSite(ctx, s.config.languageOf(path), false)
	if err != nil {
		return err
	}
	if page == nil || site == nil {
		missing(w, "Not found")
		return nil
	}
	if !on(page.ServeMarkdown) {
		missing(w, "This page has no Markdown version")
		return nil
	}
	w.Header().Add("Vary", "Accept")
	// The HTML page is the one to show in search results.
	w.Header().Set("Link", fmt.Sprintf(`<%s>; rel="canonical"`, s.config.absolute(page.Path)))
	w.Header().Set("Content-Language", page.Language)
	writeFile(w, "text/markdown", s.config.pageMarkdown(page, site))
	return nil
}
