//go:build !dev

package main

import "embed"

// The program carries its files, so a deploy is one file. "npm run build" makes the ones that are not in git.
//
//go:embed templates sanity/export.json src/i18n all:public
var files embed.FS
