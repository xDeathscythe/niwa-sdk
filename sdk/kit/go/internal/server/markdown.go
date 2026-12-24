package server

import (
	"cmp"
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// Markdown is made from the names of the fields, not from the types of the sections, so a new section
// with the usual fields appears here without a change.

var markdownSigns = regexp.MustCompile("([\\\\`*_\\[\\]<>])")

func escapeMarkdown(text string) string { return markdownSigns.ReplaceAllString(text, `\$1`) }

// oneLine turns white space into single spaces.
func oneLine(text string) string { return strings.Join(strings.Fields(text), " ") }

func line(text string) string { return escapeMarkdown(oneLine(text)) }

func joinFilled(separator string, parts ...string) string {
	var filled []string
	for _, part := range parts {
		if part != "" {
			filled = append(filled, part)
		}
	}
	return strings.Join(filled, separator)
}

// before puts a sign in front of a text that is not empty.
func before(sign, text string) string {
	if text == "" {
		return ""
	}
	return sign + text
}

func (c *Config) markdownLink(to *link) string {
	href := linkHref(to)
	if href == "" || to.Label == "" {
		return ""
	}
	return fmt.Sprintf("[%s](%s)", line(to.Label), c.full(href))
}

func (c *Config) markdownImage(picture *Picture) string {
	if picture == nil || picture.Asset == nil || picture.Alt == "" {
		return ""
	}
	return fmt.Sprintf("![%s](%s)", line(picture.Alt), c.full(picture.Asset.URL))
}

func (c *Config) markdownSpan(part *block, child span) string {
	core := strings.TrimSpace(child.Text)
	if core == "" {
		return child.Text
	}
	marks := map[string]bool{}
	for _, name := range child.Marks {
		marks[name] = true
	}
	text := escapeMarkdown(core)
	if marks["code"] {
		text = "`" + strings.ReplaceAll(core, "`", "'") + "`"
	}
	if marks["strong"] {
		text = "**" + text + "**"
	}
	if marks["em"] {
		text = "*" + text + "*"
	}
	for i := range part.MarkDefs {
		if href := linkHref(&part.MarkDefs[i]); marks[part.MarkDefs[i].ID] && href != "" {
			text = fmt.Sprintf("[%s](%s)", text, c.full(href))
			break
		}
	}
	return strings.Replace(child.Text, core, text, 1)
}

// richTextMarkdown moves headings down by "deeper" when the text sits under another heading.
func (c *Config) richTextMarkdown(blocks []block, deeper int) string {
	var lines []string
	number, list := 0, ""
	for i := range blocks {
		part := &blocks[i]
		if part.Type == "media" {
			lines = append(lines, c.markdownImage(part.Image))
			number, list = 0, ""
			continue
		}
		var out strings.Builder
		for _, child := range part.Children {
			out.WriteString(c.markdownSpan(part, child))
		}
		text := strings.ReplaceAll(out.String(), "\n", "  \n")
		if kind := part.ListItem; kind != "" {
			sign := "-"
			if kind == "number" {
				number++
				sign = strconv.Itoa(number) + "."
			} else {
				number = 0
			}
			level := max(part.Level, 1)
			row := strings.Repeat("  ", level-1) + sign + " " + text
			// Bullets and numbers on the first level are two lists.
			if list != "" && (level > 1 || list == kind) {
				lines[len(lines)-1] += "\n" + row
			} else {
				lines = append(lines, row)
			}
			if level == 1 || list == "" {
				list = kind
			}
			continue
		}
		number, list = 0, ""
		switch style := part.Style; {
		case strings.TrimSpace(text) == "":
		case len(style) == 2 && style[0] == 'h' && style[1] >= '1' && style[1] <= '6':
			lines = append(lines, strings.Repeat("#", min(6, int(style[1]-'0')+deeper))+" "+text)
		case style == "blockquote":
			lines = append(lines, "> "+strings.ReplaceAll(text, "\n", "\n> "))
		default:
			lines = append(lines, text)
		}
	}
	return joinFilled("\n\n", lines...)
}

func plainText(blocks []block) string {
	var texts []string
	for _, part := range blocks {
		text := ""
		for _, child := range part.Children {
			text += child.Text
		}
		texts = append(texts, text)
	}
	return joinFilled("\n", texts...)
}

func (c *Config) sectionMarkdown(value *section, level int) string {
	title := line(cmp.Or(value.Heading, value.Question))
	quote := before("> ", line(value.Quote))
	if quote != "" {
		quote += before("\n>\n> ", joinFilled(", ", line(value.Person), line(value.Position)))
	}
	number := line(value.Value)
	if number != "" {
		number = "**" + number + "** " + line(value.Label)
	}
	var moving *Picture
	if value.Media != nil {
		moving = value.Media.Image
	}
	var links []string
	for i := range value.Links {
		links = append(links, c.markdownLink(&value.Links[i]))
	}
	parts := []string{
		before(strings.Repeat("#", level)+" ", title),
		number,
		quote,
		line(value.Text),
		c.markdownImage(&value.Picture),
		c.markdownImage(value.Image),
		c.markdownImage(moving),
		line(value.Caption),
		c.richTextMarkdown(value.Body, level-1),
		joinFilled(" · ", links...),
		c.markdownLink(value.Link),
	}
	if title != "" {
		level++
	}
	for i := range value.Items {
		parts = append(parts, c.sectionMarkdown(&value.Items[i], level))
	}
	// kit:blog
	parts = append(parts, c.articleListMarkdown(value.Articles))
	// /kit:blog
	return joinFilled("\n\n", parts...)
}

func (c *Config) pageMarkdown(page *page, site *site) string {
	words := c.words[page.Language]
	var facts []string
	// kit:blog
	if page.Author != nil {
		facts = append(facts, words["by"]+" "+line(page.Author.Name))
	}
	if page.PublishedAt != "" {
		facts = append(facts, c.formatDate(page.PublishedAt, page.Language))
	}
	// /kit:blog
	if page.ValidFrom != "" {
		facts = append(facts, words["validFrom"]+" "+c.formatDate(page.ValidFrom, page.Language))
	}
	parts := []string{
		"# " + line(page.Title),
		before("> ", line(cmp.Or(page.SEO.MetaDescription, page.about()))),
		strings.Join(facts, " · "),
	}
	for i := range page.Sections {
		parts = append(parts, c.sectionMarkdown(&page.Sections[i], 2))
	}
	parts = append(parts, c.richTextMarkdown(page.Body, 0))
	// kit:blog
	parts = append(parts, c.articleListMarkdown(page.Articles))
	// /kit:blog
	parts = append(parts, fmt.Sprintf("---\n\n%s: %s", line(site.Name), c.absolute(page.Path)))
	return joinFilled("\n\n", parts...) + "\n"
}
