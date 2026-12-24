package server

import (
	"time"

	"github.com/romshark/cldr/datetime"
	"github.com/romshark/cldr/display"
)

// moment reads a date, or a date with a time, from Sanity.
func moment(text string) (time.Time, error) {
	if day, err := time.Parse(time.DateOnly, text); err == nil {
		return day, nil
	}
	at, err := time.Parse(time.RFC3339, text)
	return at.UTC(), err
}

// formatDate writes "October 12, 2026" in the way of the language. A text that is not a date stays as it is.
func (c *Config) formatDate(text, language string) string {
	day, err := moment(text)
	if err != nil {
		return text
	}
	return datetime.Date(c.language(language).tag, datetime.Long).Format(day)
}

// countryName is for the reader, because the Studio stores a country code. Another text stays as it is.
func (c *Config) countryName(code, language string) string {
	if name := display.In(c.language(language).tag).Region(code); name != "" {
		return name
	}
	return code
}
