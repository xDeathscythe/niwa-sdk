package server

import (
	"cmp"
	"html/template"
	"slices"
	"strings"
)

// Only the tags in this file can come out of a rich text, and every text is escaped. Images and videos
// stay data, because templates/media.html renders them.
type richTextPart struct {
	HTML  template.HTML
	Media *media
}

type mark struct{ name, tag string }

// The order says which mark stands inside when two of them cover the same text.
var decorators = []mark{
	{"strong", "strong"}, {"em", "em"}, {"code", "code"}, {"underline", "u"}, {"strike-through", "s"},
}

var headings = []string{"h1", "h2", "h3", "h4", "h5", "h6", "blockquote"}

func rank(name string) int {
	return slices.IndexFunc(decorators, func(item mark) bool { return item.name == name })
}

// openMark returns the opening tag of a mark and its name. A link without a published page keeps its text.
func openMark(part *block, name string) (string, string) {
	if at := rank(name); at >= 0 {
		return "<" + decorators[at].tag + ">", decorators[at].tag
	}
	at := slices.IndexFunc(part.MarkDefs, func(item link) bool { return item.ID == name })
	if at < 0 {
		return "<span>", "span"
	}
	href := linkHref(&part.MarkDefs[at])
	if href == "" {
		return "<span>", "span"
	}
	target := ""
	if part.MarkDefs[at].NewTab {
		target = ` target="_blank" rel="noopener"`
	}
	return `<a href="` + template.HTMLEscapeString(href) + `"` + target + ">", "a"
}

// writeSpans writes the text of a block. A mark that several spans share opens once, so a link with a
// bold word is one link.
func writeSpans(out *strings.Builder, part *block) {
	var opened []mark
	closeTo := func(keep int) {
		for len(opened) > keep {
			out.WriteString("</" + opened[len(opened)-1].tag + ">")
			opened = opened[:len(opened)-1]
		}
	}
	for i, child := range part.Children {
		// How many spans in a row have the mark.
		run := func(name string) int {
			end := i
			for end < len(part.Children) && slices.Contains(part.Children[end].Marks, name) {
				end++
			}
			return end - i
		}
		order := slices.Clone(child.Marks)
		slices.SortStableFunc(order, func(a, b string) int {
			return cmp.Or(cmp.Compare(run(b), run(a)), cmp.Compare(rank(a), rank(b)))
		})
		keep := slices.IndexFunc(opened, func(item mark) bool { return !slices.Contains(child.Marks, item.name) })
		if keep >= 0 {
			closeTo(keep)
		}
		for _, name := range order {
			if !slices.ContainsFunc(opened, func(item mark) bool { return item.name == name }) {
				start, tag := openMark(part, name)
				out.WriteString(start)
				opened = append(opened, mark{name, tag})
			}
		}
		out.WriteString(strings.ReplaceAll(template.HTMLEscapeString(child.Text), "\n", "<br>"))
	}
	closeTo(0)
}

func writeBlock(out *strings.Builder, part *block) {
	tag := "p"
	if slices.Contains(headings, part.Style) {
		tag = part.Style
	}
	out.WriteString("<" + tag + ">")
	writeSpans(out, part)
	out.WriteString("</" + tag + ">")
}

func richTextParts(blocks []block) []richTextPart {
	var parts []richTextPart
	var out strings.Builder
	// The lists that are open, from the outside in.
	var lists []string
	closeLists := func(keep int) {
		for len(lists) > keep {
			out.WriteString("</li></" + lists[len(lists)-1] + ">")
			lists = lists[:len(lists)-1]
		}
	}
	end := func() {
		closeLists(0)
		if out.Len() > 0 {
			parts = append(parts, richTextPart{HTML: template.HTML(out.String())})
			out.Reset()
		}
	}
	for i := range blocks {
		part := &blocks[i]
		if part.Type == "media" {
			end()
			parts = append(parts, richTextPart{Media: &part.media})
			continue
		}
		if part.ListItem == "" {
			closeLists(0)
			writeBlock(&out, part)
			continue
		}
		tag := "ul"
		if part.ListItem == "number" {
			tag = "ol"
		}
		level := min(max(part.Level, 1), 10)
		closeLists(level)
		if len(lists) == level && lists[level-1] != tag {
			closeLists(level - 1)
		}
		if len(lists) == level {
			out.WriteString("</li><li>")
		}
		for len(lists) < level {
			out.WriteString("<" + tag + "><li>")
			lists = append(lists, tag)
		}
		if slices.Contains(headings, part.Style) {
			writeBlock(&out, part)
		} else {
			writeSpans(&out, part)
		}
	}
	end()
	return parts
}
