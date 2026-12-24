//go:build dev

package main

import "os"

// "npm run dev" reads the folder of the project, so a change shows without a new build.
var files = os.DirFS(".")
