package server

import (
	"errors"
	"io/fs"
	"os"
	"regexp"
	"strings"
)

// A value in quotes can hold any sign. Without quotes it ends at a "#" or at the end of the line.
var envLine = regexp.MustCompile(`(?m)^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*(?:"([^"]*)"|'([^']*)'|([^#\r\n]*))`)

// LoadEnv reads a .env file the way Node does. Variables that are already set win over the file.
func LoadEnv(name string) error {
	text, err := os.ReadFile(name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	for name, value := range parseEnv(string(text)) {
		if os.Getenv(name) == "" {
			if err := os.Setenv(name, value); err != nil {
				return err
			}
		}
	}
	return nil
}

func parseEnv(text string) map[string]string {
	values := map[string]string{}
	for _, line := range envLine.FindAllStringSubmatch(text, -1) {
		values[line[1]] = strings.ReplaceAll(line[2], `\n`, "\n") + line[3] + strings.TrimSpace(line[4])
	}
	return values
}
