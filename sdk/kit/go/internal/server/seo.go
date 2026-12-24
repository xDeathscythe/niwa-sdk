package server

import "cmp"

type alternate struct{ Language, URL string }

// alternates are the addresses of a page in every language. A site with one language has none.
func (c *Config) alternates(translations []translation) []alternate {
	var found []alternate
	original := ""
	for _, item := range translations {
		if language := c.language(item.Language); language != nil && !language.Draft {
			found = append(found, alternate{item.Language, c.absolute(item.Path)})
		}
		if item.Language == c.defaultLanguage() {
			original = c.absolute(item.Path)
		}
	}
	if len(found) < 2 {
		return nil
	}
	if original != "" {
		found = append(found, alternate{"x-default", original})
	}
	return found
}

// pageSEO is what templates/head.html prints.
type pageSEO struct {
	Title       string
	Description string
	Canonical   string
	Index       bool
	Alternates  []alternate
	Locale      string
	Type        string
	Image       *sharedImage
	Markdown    string
}

func (c *Config) seoOf(page *page, site *site) *pageSEO {
	own := page.SEO
	seo := &pageSEO{
		Title:       cmp.Or(own.MetaTitle, page.Title+" | "+site.Name),
		Description: cmp.Or(own.MetaDescription, page.about(), site.MetaDescription),
		Canonical:   c.absolute(page.Path),
		Index:       c.indexable() && !own.NoIndex,
		Alternates:  c.alternates(page.Translations),
		Locale:      c.language(page.Language).Locale,
		Type:        "website",
	}
	if on(page.ServeMarkdown) {
		seo.Markdown = c.absolute(page.Path + ".md")
		if page.Path == "/" {
			seo.Markdown = c.absolute("/index.md")
		}
	}
	seo.Image = c.shareImage(own.ShareImage)
	// kit:blog
	seo.Image = cmp.Or(seo.Image, c.shareImage(page.Cover))
	if page.Type == "article" {
		seo.Type = "article"
	}
	// /kit:blog
	seo.Image = cmp.Or(seo.Image, c.shareImage(site.ShareImage))
	return seo
}

type object map[string]any

// filled leaves out the fields without a value.
func filled(value object) object {
	for name, item := range value {
		switch item := item.(type) {
		case string:
			if item == "" {
				delete(value, name)
			}
		case []string:
			if len(item) == 0 {
				delete(value, name)
			}
		case object:
			if len(item) == 0 {
				delete(value, name)
			}
		}
	}
	return value
}

// structuredData repeats what the page shows and adds nothing a reader cannot see. html/template writes it
// as JSON and escapes it for the script element.
func (c *Config) structuredData(page *page, site *site, seo *pageSEO) object {
	address := c.absolute(page.Path)
	organization, website := object{"@id": c.origin + "/#organization"}, object{"@id": c.origin + "/#website"}
	place := filled(object{
		"streetAddress":   site.Address.Street,
		"postalCode":      site.Address.PostalCode,
		"addressLocality": site.Address.City,
		"addressCountry":  site.Address.Country,
	})
	if len(place) > 0 {
		place["@type"] = "PostalAddress"
	}
	logo := ""
	if site.Logo != nil && site.Logo.Asset != nil {
		logo = c.full(site.Logo.Asset.URL)
	}
	graph := []object{
		filled(object{
			"@type":     "Organization",
			"@id":       organization["@id"],
			"name":      site.Name,
			"url":       c.origin,
			"logo":      logo,
			"email":     site.Email,
			"telephone": site.Phone,
			"sameAs":    site.Profiles,
			"address":   place,
		}),
		{"@type": "WebSite", "@id": website["@id"], "url": c.origin, "name": site.Name, "publisher": organization},
		{
			"@type":        "WebPage",
			"@id":          address,
			"url":          address,
			"name":         page.Title,
			"description":  seo.Description,
			"inLanguage":   page.Language,
			"dateModified": page.UpdatedAt,
			"isPartOf":     website,
		},
	}
	if home := c.homePath(page.Language); page.Path != home {
		var steps []object
		step := func(title, path string) {
			steps = append(steps, object{
				"@type": "ListItem", "position": len(steps) + 1, "name": title, "item": c.absolute(path),
			})
		}
		step(site.Name, home)
		// kit:blog
		if page.Index != nil {
			step(page.Index.Title, page.Index.Path)
		}
		// /kit:blog
		step(page.Title, page.Path)
		graph = append(graph, object{"@type": "BreadcrumbList", "itemListElement": steps})
	}
	// kit:blog
	if page.Type == "article" {
		article := object{
			"@type":            "BlogPosting",
			"headline":         page.Title,
			"description":      page.Excerpt,
			"inLanguage":       page.Language,
			"datePublished":    page.PublishedAt,
			"dateModified":     page.UpdatedAt,
			"mainEntityOfPage": object{"@id": address},
			"publisher":        organization,
		}
		if seo.Image != nil {
			article["image"] = seo.Image.URL
		}
		if page.Author != nil {
			article["author"] = filled(object{"@type": "Person", "name": page.Author.Name, "url": page.Author.URL})
		}
		graph = append(graph, filled(article))
	}
	// /kit:blog
	var questions []object
	for _, section := range page.Sections {
		if section.Type != "questions" {
			continue
		}
		for _, item := range section.Items {
			answer := object{"@type": "Answer", "text": plainText(item.Body)}
			questions = append(questions, object{"@type": "Question", "name": item.Question, "acceptedAnswer": answer})
		}
	}
	if len(questions) > 0 {
		graph = append(graph, object{"@type": "FAQPage", "@id": address + "#questions", "mainEntity": questions})
	}
	return object{"@context": "https://schema.org", "@graph": graph}
}
