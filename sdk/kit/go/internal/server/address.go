package server

import (
	"net/url"
	"strings"
	"unicode/utf8"
)

// The characters that encodeURI in JavaScript leaves as they are, apart from letters and digits.
const (
	reserved   = ";/?:@&=+$,#"
	unreserved = "-_.!~*'()"
)

func escape(text, keep string) string {
	var out strings.Builder
	for _, b := range []byte(text) {
		if b >= '0' && b <= '9' || b >= 'A' && b <= 'Z' || b >= 'a' && b <= 'z' || strings.IndexByte(keep, b) >= 0 {
			out.WriteByte(b)
		} else {
			const hex = "0123456789ABCDEF"
			out.Write([]byte{'%', hex[b>>4], hex[b&15]})
		}
	}
	return out.String()
}

func encodeURI(text string) string { return escape(text, reserved+unreserved) }

// decodeURI is the one of JavaScript: signs with a meaning in an address, such as %2F, stay as they are.
func decodeURI(text string) (string, bool) {
	var out strings.Builder
	for i := 0; i < len(text); i++ {
		if text[i] != '%' {
			out.WriteByte(text[i])
			continue
		}
		if i+3 > len(text) {
			return "", false
		}
		code := text[i : i+3]
		sign, err := url.PathUnescape(code)
		if err != nil {
			return "", false
		}
		if strings.Contains(reserved, sign) {
			sign = code
		}
		out.WriteString(sign)
		i += 2
	}
	return out.String(), utf8.ValidString(out.String())
}

func cleanPath(path string) string {
	// An address that is not valid stays as it is and finds no page.
	if decoded, ok := decodeURI(path); ok {
		path = decoded
	}
	if path = strings.TrimRight(path, "/"); path == "" {
		return "/"
	}
	return path
}

// absolute is the public address of a page.
func (c *Config) absolute(path string) string {
	if path == "/" {
		return c.origin
	}
	return c.origin + encodeURI(path)
}

// full is the full address of a link or a file. A sign that is already encoded stays.
func (c *Config) full(href string) string {
	address, err := url.Parse(c.origin + "/")
	if err == nil {
		address, err = address.Parse(href)
	}
	if err != nil {
		return c.origin
	}
	return escape(address.String(), reserved+unreserved+"%")
}
