package server

import (
	"regexp"
	"strings"
)

var webAddress = regexp.MustCompile(`(?i)^https?://`)

// linkHref returns the address of a link, or "" when its page is not published.
func linkHref(to *link) string {
	if to == nil {
		return ""
	}
	switch to.Kind {
	case "url":
		if webAddress.MatchString(to.URL) {
			return to.URL
		}
		return ""
	case "email":
		if to.Email == "" {
			return ""
		}
		return "mailto:" + to.Email
	case "phone":
		if to.Phone == "" {
			return ""
		}
		return "tel:" + strings.Map(func(sign rune) rune {
			if sign >= '0' && sign <= '9' || sign == '+' {
				return sign
			}
			return -1
		}, to.Phone)
	case "file":
		if strings.HasPrefix(to.File, "/") || webAddress.MatchString(to.File) {
			return to.File
		}
		return ""
	default:
		if !strings.HasPrefix(to.Path, "/") {
			return ""
		}
		if to.Anchor != "" {
			return to.Path + "#" + to.Anchor
		}
		return to.Path
	}
}
