package server

import (
	"encoding/json"
	"io/fs"
	"path"
	"strings"
	"testing"
)

func textBlock(style string, children ...span) block {
	return block{Type: "block", Style: style, Children: children}
}

func htmlOf(blocks ...block) string {
	text := ""
	for _, part := range richTextParts(blocks) {
		if part.Media != nil {
			text += "[media]"
		}
		text += string(part.HTML)
	}
	return text
}

func TestLanguagesPointAtEachOtherAndOneLanguageAloneAtNothing(t *testing.T) {
	config := testConfig(t)
	public := config.publicLanguages()
	same(t, len(config.alternates([]translation{{public[0].ID, "/about"}})), 0)
	if len(public) == 1 {
		t.Skip("one language")
	}
	found := config.alternates([]translation{{public[0].ID, "/about"}, {public[1].ID, "/x"}, {"not-public", "/y"}})
	same(t, len(found), 3)
	same(t, found[2], alternate{"x-default", config.absolute("/about")})
}

func TestContentCannotLeaveItsPlace(t *testing.T) {
	config := testConfig(t)
	same(t, config.richTextMarkdown([]block{textBlock("normal", span{Text: "[x](javascript:1) <b>"})}, 0), `\[x\](javascript:1) \<b\>`)
	same(t, config.richTextMarkdown([]block{textBlock("normal", span{" bold ", []string{"strong"}})}, 0), " **bold** ")
	same(t, linkHref(&link{Kind: "url", URL: "javascript:alert(1)"}), "")
	same(t, linkHref(&link{Kind: "page", Path: "javascript:alert(1)"}), "")
	same(t, linkHref(&link{Kind: "phone", Phone: "+39 (055) 12-34"}), "tel:+390551234")
	same(t, linkHref(&link{Kind: "page"}), "")
}

func TestAPageHasMarkdownAndStructuredData(t *testing.T) {
	config := testConfig(t, "SITE_URL", "https://www.example.com/")
	care := &page{
		Type: "page", Title: "Care *", Path: "/care", Language: config.defaultLanguage(), Text: "All about care",
		Sections: []section{
			{Type: "anything", Heading: "Numbers", Items: []section{{Value: "12", Label: "years"}}},
			{Type: "questions", Heading: "Ask", Items: []section{{Question: "Why?", Body: []block{textBlock("h2", span{Text: "So"})}}}},
			{Type: "x", Links: []link{{Kind: "page", Path: "/a", Label: "A"}, {Kind: "page", Label: "Gone"}}},
		},
	}
	studio := &site{Name: "Studio", MetaDescription: "Gardens"}
	same(t, config.pageMarkdown(care, studio), "# Care \\*\n\n> All about care\n\n## Numbers\n\n**12** years\n\n## Ask\n\n### Why?\n\n#### So\n\n"+
		"[A](https://www.example.com/a)\n\n---\n\nStudio: https://www.example.com/care\n")
	seo := config.seoOf(care, studio)
	same(t, seo.Title, "Care * | Studio")
	same(t, seo.Canonical, "https://www.example.com/care")
	same(t, seo.Markdown, "https://www.example.com/care.md")
	same(t, testConfig(t, "SITE_PASSWORD", "a:b").seoOf(care, studio).Index, false)

	text, err := json.Marshal(config.structuredData(care, studio, seo))
	if err != nil {
		t.Fatal(err)
	}
	var data struct {
		Graph []struct {
			Type string `json:"@type"`
		} `json:"@graph"`
	}
	if err := json.Unmarshal(text, &data); err != nil {
		t.Fatal(err)
	}
	types := ""
	for _, item := range data.Graph {
		types += item.Type + " "
	}
	same(t, types, "Organization WebSite WebPage BreadcrumbList FAQPage ")
}

func TestMarksNestAndTextIsEscaped(t *testing.T) {
	text := textBlock("h2",
		span{"see ", []string{"a"}}, span{"<this>\nnow", []string{"strong", "a"}}, span{Text: " or "}, span{"that", []string{"gone"}})
	text.MarkDefs = []link{{ID: "a", Kind: "url", URL: `https://x.example/?a&"`}, {ID: "gone", Kind: "page"}}
	same(t, htmlOf(text), `<h2><a href="https://x.example/?a&amp;&#34;">see <strong>&lt;this&gt;<br>now</strong></a> or <span>that</span></h2>`)
}

func TestListsNestAndEndBeforeAnImage(t *testing.T) {
	item := func(text, kind string, level int) block {
		return block{Type: "block", ListItem: kind, Level: level, Children: []span{{Text: text}}}
	}
	same(t, htmlOf(item("a", "bullet", 1), item("b", "bullet", 2), item("c", "bullet", 1), item("d", "number", 1),
		block{Type: "media"}, item("e", "bullet", 2)),
		"<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li></ol>[media]<ul><li><ul><li>e</li></ul></li></ul>")
}

const pictureJSON = `{"alt": "A pond", "crop": {"top": 0.1, "bottom": 0.05, "left": 0.2, "right": 0}, "hotspot": {"x": 0.7, "y": 0.4},
	"asset": {"_id": "image-abc-1600x1200-png", "url": "https://cdn.sanity.io/x.png", "width": 1600, "height": 1200, "preview": "data:image/png;base64,aa+/="}}`

func TestAPictureIsCutAroundTheHotspotAndInsideTheCrop(t *testing.T) {
	config, value := testConfig(t), &Picture{}
	if err := json.Unmarshal([]byte(pictureJSON), value); err != nil {
		t.Fatal(err)
	}
	const address = "https://cdn.sanity.io/images/testproj/production/abc-1600x1200.png"
	source := config.imageSource(value, 21.0/9)
	same(t, source.Width, 1280)
	same(t, source.Height, 549)
	same(t, source.Src, address+"?rect=320,206,1280,549&w=1280&h=549&fit=crop&auto=format")
	if !strings.HasPrefix(string(source.Srcset), address+"?rect=320,207,1280,547&w=400&h=171") {
		t.Error(source.Srcset)
	}
	value.Asset.URL = "/seed/pond.png"
	same(t, config.imageSource(value, 0).Src, "/seed/pond.png")
	same(t, config.imageSource(value, 0).Srcset, "")
}

func TestDatesAndCountriesFollowTheLanguage(t *testing.T) {
	config := testConfig(t)
	for language, want := range map[string][2]string{"en": {"October 12, 2026", "Italy"}, "it": {"12 ottobre 2026", "Italia"}} {
		if config.language(language) == nil {
			continue
		}
		same(t, config.formatDate("2026-10-12T23:30:00Z", language), want[0])
		same(t, config.formatDate("2026-10-12", language), want[0])
		same(t, config.formatDate("soon", language), "soon")
		same(t, config.countryName("IT", language), want[1])
		same(t, config.countryName("Italy", language), "Italy")
	}
}

// Go finds a wrong name in a template only when it runs, so this fills in every field and runs them all.
func TestEverySectionHasAWorkingTemplate(t *testing.T) {
	const item = `{"heading": "Heading", "text": "Text", "caption": "Caption", "quote": "Quote", "person": "Person", "position": "Position",
		"value": "12", "label": "Label", "question": "Question", "count": 3, "alt": "A pond", "asset": {"_id": "image-a-9x9-png", "url": "/a.png", "width": 9, "height": 9},
		"link": {"kind": "url", "url": "https://x.example", "label": "Link", "newTab": true}, "links": [{"kind": "page", "path": "/über", "label": "Link"}],
		"image": ` + pictureJSON + `, "media": {"kind": "rive", "file": "https://x.example/a.riv", "loop": true, "image": ` + pictureJSON + `},
		"body": [{"_type": "block", "children": [{"text": "Body"}]}, {"_type": "media", "kind": "image", "image": ` + pictureJSON + `}],
		"articles": [{"_id": "a.b", "title": "Article", "path": "/a", "publishedAt": "2026-10-12", "category": "Ponds", "cover": ` + pictureJSON + `}]`
	config := testConfig(t, "NIWA_STORE", "demo", "TURNSTILE_SITE_KEY", "key")
	views, err := newViews(config, testFiles)
	if err != nil {
		t.Fatal(err)
	}
	render := func(kind, sections string) string {
		view := &View{Language: config.defaultLanguage(), Preview: true, TurnstileKey: "key", Site: &site{Name: "Studio", Logo: &Picture{}}}
		view.T = config.words[view.Language]
		view.Page = &page{Language: view.Language}
		text := `{"_id": "p", "_type": "` + kind + `", "path": "/p", "title": "</script>", "validFrom": "2026-10-12", "sections": [` + sections + `]}`
		if err := json.Unmarshal([]byte(text), view.Page); err != nil {
			t.Fatal(err)
		}
		view.SEO = config.seoOf(view.Page, view.Site)
		view.Structured = config.structuredData(view.Page, view.Site, view.SEO)
		body, err := views.render("shell.html", view)
		if err != nil {
			t.Fatal(kind, err)
		}
		html := string(body)
		// html/template writes this where a value could be dangerous.
		if strings.Contains(html, "ZgotmplZ") || strings.Contains(html, "<title></script>") {
			t.Error(html)
		}
		return html
	}
	files, err := fs.Glob(testFiles, "templates/sections/*.html")
	if err != nil || len(files) == 0 {
		t.Fatal("no sections", err)
	}
	for _, file := range files {
		name := strings.TrimSuffix(path.Base(file), ".html")
		for _, layout := range []string{"text", "cover", "split"} {
			html := render("page", item+`, "_type": "`+name+`", "_key": "k", "layout": "`+layout+`", "items": [`+item+`}, `+item+`}]}`)
			if !strings.Contains(html, "path=sections:k;") {
				t.Errorf("%s shows nothing", name)
			}
		}
	}
	for _, kind := range []string{"legal", "article", "blogIndex", "page"} {
		render(kind, `{"_type": "unknown"}`)
	}
}
