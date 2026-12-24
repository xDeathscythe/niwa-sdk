## Laravel

- Every page is answered by `app/Http/Controllers/PageController.php`. Content does not get routes. `routes/web.php` lists the few API routes.
- There is no database, no session, no login and no queue, and the `web` middleware group is empty. The contact form compares the origin with the host, so it needs no CSRF token. A feature that needs a session has to put the middleware back in `bootstrap/app.php`.
- Views are in `resources/views`. In a section every field of its query is a variable (`$heading`, `$items`). A field without a value is null, and a name that the query lacks is an error.
- Print with `{{ }}`. Only the parts of `RichText`, `Seo::json` and finished views may use `{!! !!}`.
- Settings are in `config/site.php`. `env()` works only in `config/`, because `php artisan optimize` freezes the values on a server. Never run it on your own computer, or a change of `.env` does nothing. `php artisan optimize:clear` undoes it.
- The cache is in files that all PHP processes share. A publish clears all of it, so do not keep anything there that cannot be made again.
- PHP needs the extensions intl, curl and mbstring. A value with a space needs quotes in `.env`.
- Composer manages the PHP packages: `composer require NAME:VERSION`, then `npm run format`. Pint formats, Larastan checks the types, and the PHP tests are in `tests/Unit`.
- A change of PHP or a view needs only a reload. After a change of the schema run `npm run studio`.
