package server

import (
	"bytes"
	"fmt"
	"html/template"
	"io/fs"
	"regexp"
	"strings"
)

// View is what templates/shell.html gets, for a page and for the answer "not found".
type View struct {
	Language string
	// The words of the interface from src/i18n.
	T    map[string]string
	Home string
	Site *site
	// Nil when nothing has the address.
	Page         *page
	SEO          *pageSEO
	Structured   object
	Languages    []languageLink
	Preview      bool
	TurnstileKey string
	// kit:niwa
	Niwa   *niwaStore
	Offers []offer
	// /kit:niwa
}

type languageLink struct{ ID, Title, Path string }

// sectionView is what a file in templates/sections gets: the section and everything of the page.
type sectionView struct {
	*View
	Section *section
}

// views renders templates/ with html/template, which escapes every value for the place where it stands.
type views struct {
	config *Config
	files  fs.FS
	parsed *template.Template
}

func newViews(config *Config, files fs.FS) (*views, error) {
	v := &views{config: config, files: files}
	var err error
	v.parsed, err = v.parse()
	return v, err
}

// parse reads every template. A template has the name of its file, for example "sections/hero.html".
func (v *views) parse() (*template.Template, error) {
	set := template.New("").Option("missingkey=error")
	set.Funcs(template.FuncMap{
		"date":     v.config.formatDate,
		"country":  v.config.countryName,
		"picture":  v.config.pictureView,
		"media":    v.config.mediaView,
		"first":    pictureView.first,
		"moves":    func(id string, v pictureView) pictureView { return v.moves(id) },
		"logo":     func(logo *Picture) *imageSource { return v.config.imageSource(logo, 0) },
		"address":  v.config.address,
		"href":     func(path string) template.URL { return safeHref(&link{Path: path}) },
		"email":    func(to string) template.URL { return safeHref(&link{Kind: "email", Email: to}) },
		"phone":    func(to string) template.URL { return safeHref(&link{Kind: "phone", Phone: to}) },
		"siteLink": func(to link, class string) linkView { return linkView{safeHref(&to), class, to} },
		"richText": func(blocks []block, class string) richTextView {
			return richTextView{class, richTextParts(blocks)}
		},
		// kit:blog
		"articleList": func(view *View, articles []articleCard) articleListView { return articleListView{view, articles} },
		// /kit:blog
		"section": func(view *View, item section) (template.HTML, error) {
			// The file has the name of the section. A section without a file is left out.
			file := set.Lookup("sections/" + item.Type + ".html")
			if file == nil {
				return "", nil
			}
			var out strings.Builder
			err := file.Execute(&out, sectionView{view, &item})
			return template.HTML(strings.TrimSpace(out.String())), err
		},
	})
	err := fs.WalkDir(v.files, "templates", func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		text, err := fs.ReadFile(v.files, path)
		if err != nil {
			return err
		}
		_, err = set.New(strings.TrimPrefix(path, "templates/")).Parse(string(text))
		return err
	})
	return set, err
}

func (v *views) render(name string, data *View) ([]byte, error) {
	set := v.parsed
	if v.config.dev {
		// A change of a template shows at once.
		var err error
		if set, err = v.parse(); err != nil {
			return nil, err
		}
	}
	var out bytes.Buffer
	err := set.ExecuteTemplate(&out, name, data)
	return out.Bytes(), err
}

// address is one line for the reader, without the parts that are empty.
func (c *Config) address(site *site, language string) string {
	own := site.Address
	return joinFilled(", ", own.Street, joinFilled(" ", own.PostalCode, own.City), c.countryName(own.Country, language))
}

// safeHref is for the attribute href. linkHref lets only safe kinds of addresses through.
func safeHref(to *link) template.URL {
	return template.URL(escape(linkHref(to), reserved+unreserved+"%"))
}

type linkView struct {
	Href  template.URL
	Class string
	link
}

type richTextView struct {
	Class string
	Parts []richTextPart
}

// pictureView is what the templates "picture" and "media" get.
type pictureView struct {
	Source *imageSource
	Alt    string
	Sizes  string
	Class  string
	Style  template.CSS
	First  bool
	// Set for a video or an animation, with the picture inside until it plays.
	Player *player
}

type player struct {
	Kind, Src string
	Loop      bool
	Style     template.CSS
}

// An address that a style can hold.
var previewForm = regexp.MustCompile(`^data:image/[a-z+.-]+;base64,[A-Za-z0-9+/=]+$`)

// pictureView cuts a picture to a shape such as 3 by 2, and the hotspot stays in the picture. 0 by 0 keeps
// the shape of the picture.
func (c *Config) pictureView(value *Picture, width, height int, sizes, class string) pictureView {
	if value == nil || value.Asset == nil {
		return pictureView{}
	}
	ratio, style := 0.0, ""
	if width > 0 {
		ratio = float64(width) / float64(height)
		style = fmt.Sprintf("aspect-ratio:%d / %d;object-fit:cover;", width, height)
	}
	if preview := value.Asset.Preview; previewForm.MatchString(preview) {
		style += "background-image:url(" + preview + ");background-size:cover;"
	}
	return pictureView{
		Source: c.imageSource(value, ratio), Alt: value.Alt, Sizes: sizes, Class: class, Style: template.CSS(style),
	}
}

// first is for the first image of a page.
func (v pictureView) first() pictureView {
	v.First = true
	return v
}

// moves gives the cover of an article the same name on both pages, so the browser moves it from the list
// to the article.
func (v pictureView) moves(id string) pictureView {
	name := strings.Map(func(sign rune) rune {
		if sign == '-' || sign == '_' || sign >= '0' && sign <= '9' || sign >= 'A' && sign <= 'Z' || sign >= 'a' && sign <= 'z' {
			return sign
		}
		return -1
	}, id)
	v.Style += template.CSS("view-transition-name:cover-" + name)
	return v
}

// mediaView is an image, a Mux video, a Rive or a Lottie animation.
func (c *Config) mediaView(value *media, width, height int, sizes, class string) pictureView {
	if value == nil {
		return pictureView{}
	}
	view := c.pictureView(value.Image, width, height, sizes, class)
	if value.Image != nil {
		view.Alt = value.Image.Alt
	}
	// The space is reserved before the file arrives.
	if value.File != "" && value.Kind != "image" {
		shape := fmt.Sprintf("aspect-ratio:%g / %g", max(value.Width, 0), max(value.Height, 0))
		if value.Width <= 0 || value.Height <= 0 {
			shape = "aspect-ratio:16 / 9"
		}
		view.Player = &player{value.Kind, value.File, value.Loop, template.CSS(shape)}
	}
	// kit:mux
	if value.Kind == "mux" && value.Video.PlaybackID != "" {
		var width, height int
		if _, err := fmt.Sscanf(value.Video.Ratio, "%d:%d", &width, &height); err != nil {
			width, height = 16, 9
		}
		shape := fmt.Sprintf("aspect-ratio:%d / %d", width, height)
		view.Player = &player{value.Kind, value.Video.PlaybackID, value.Loop, template.CSS(shape)}
	}
	// /kit:mux
	return view
}
