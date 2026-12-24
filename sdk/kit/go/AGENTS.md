## Go

- `net/http` answers every page in `internal/server/pages.go`. Content does not get routes. `internal/server/server.go` lists the few API routes.
- The HTML is in `templates/`, written for `html/template`. `internal/server/views.go` lists the functions that templates can call and the fields they get.
- A template name is the path of its file: `{{template "article-list.html" …}}`. A section gets `.Section` and everything of the page, such as `.T` for the words and `.Language`.
- A field that a query returns is empty until it has a line in `internal/server/content.go`. Sections and their items share the type `section`, because most of their fields are the same.
- `html/template` escapes each value for its place. Use `template.HTML`, `template.URL` and `template.CSS` only for text that Go made from checked parts.
- The build puts templates, words, queries and `public/` into the program. `npm run dev` uses the build tag `dev`, which reads them from the folder, so a change of a template needs only a reload.
- `internal/server/content_test.go` renders every section with every field. A wrong name in a template fails there, not in the compiler.
- `npm run check` runs gofmt, go vet and staticcheck. `go tool staticcheck` is pinned in `go.mod`. An editor shows an error in `files.go` until `npm run export` has run once.
