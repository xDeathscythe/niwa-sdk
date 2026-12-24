package server

import (
	"fmt"
	"html/template"
	"math"
	"net/url"
	"slices"
	"strings"
)

var sizes = []int{400, 640, 828, 1200, 1600, 2000, 2600}

// imageSource holds the addresses of one image in several widths, cut the way the editor set it.
type imageSource struct {
	Src           string
	Srcset        template.Srcset
	Width, Height int
}

func whole(value float64) int { return int(math.Floor(value + 0.5)) }

// place moves a part of the picture over the hotspot, then back inside the crop.
func place(center float64, size, start, length int) int {
	wanted := max(0, whole(math.Floor(center+0.5)-float64(size)/2))
	return max(start, min(wanted, start+length-size))
}

// imageURL is one picture of an exact size: the largest part with that shape, around the hotspot, inside
// the crop. The numbers are the ones of @sanity/image-url.
func (c *Config) imageURL(picture *Picture, width, height int) string {
	asset, crop := picture.Asset, picture.Crop
	// Seed images are plain files without a resizing service.
	if strings.HasPrefix(asset.URL, "/") {
		return asset.URL
	}
	name := strings.TrimPrefix(asset.ID, "image-")
	if at := strings.LastIndex(name, "-"); at >= 0 {
		name = name[:at] + "." + name[at+1:]
	}
	x, y := 0.5, 0.5
	if picture.Hotspot != nil {
		x, y = picture.Hotspot.X, picture.Hotspot.Y
	}
	left, top := whole(crop.Left*asset.Width), whole(crop.Top*asset.Height)
	cropWidth := whole(asset.Width - crop.Right*asset.Width - float64(left))
	cropHeight := whole(asset.Height - crop.Bottom*asset.Height - float64(top))
	ratio := float64(width) / float64(height)
	rect := [4]int{left, top, cropWidth, cropHeight}
	if float64(cropWidth)/float64(cropHeight) > ratio {
		rect[2] = whole(float64(cropHeight) * ratio)
		rect[0] = place(x*asset.Width, rect[2], left, cropWidth)
	} else {
		rect[3] = whole(float64(cropWidth) / ratio)
		rect[1] = place(y*asset.Height, rect[3], top, cropHeight)
	}
	cut := ""
	if rect != [4]int{0, 0, int(asset.Width), int(asset.Height)} {
		cut = fmt.Sprintf("rect=%d,%d,%d,%d&", rect[0], rect[1], rect[2], rect[3])
	}
	project := c.projectID
	if project == "" {
		project = "demo"
	}
	return fmt.Sprintf("https://cdn.sanity.io/images/%s/%s/%s?%sw=%d&h=%d&fit=crop&auto=format",
		project, c.dataset, url.PathEscape(name), cut, width, height)
}

// imageSource returns nil without an image. The ratio is width divided by height, and 0 keeps the shape.
func (c *Config) imageSource(picture *Picture, ratio float64) *imageSource {
	if picture == nil || picture.Asset == nil {
		return nil
	}
	asset, crop := picture.Asset, picture.Crop
	fullWidth := whole(asset.Width * (1 - crop.Left - crop.Right))
	fullHeight := whole(asset.Height * (1 - crop.Top - crop.Bottom))
	height := func(width int) int {
		if ratio > 0 {
			return whole(float64(width) / ratio)
		}
		return whole(float64(width) * float64(fullHeight) / float64(fullWidth))
	}
	at := func(width int) string { return c.imageURL(picture, width, height(width)) }

	width := min(fullWidth, 1600)
	source := &imageSource{Src: at(width), Width: width, Height: height(width)}
	if !strings.HasPrefix(asset.URL, "/") {
		largest := min(fullWidth, sizes[len(sizes)-1])
		smaller := slices.DeleteFunc(slices.Clone(sizes), func(size int) bool { return size >= largest })
		var parts []string
		for _, size := range append(smaller, largest) {
			parts = append(parts, fmt.Sprintf("%s %dw", at(size), size))
		}
		// Nothing in these addresses can hold a space or a quote: url.PathEscape wrote the name.
		source.Srcset = template.Srcset(strings.Join(parts, ", "))
	}
	return source
}

type sharedImage struct {
	URL           string
	Width, Height int
	Alt           string
}

// shareImage is 1200 by 630 around the hotspot, for link previews.
func (c *Config) shareImage(picture *Picture) *sharedImage {
	if picture == nil || picture.Asset == nil {
		return nil
	}
	return &sharedImage{c.full(c.imageURL(picture, 1200, 630)), 1200, 630, picture.Alt}
}
