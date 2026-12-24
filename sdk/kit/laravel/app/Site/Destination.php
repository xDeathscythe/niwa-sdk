<?php

namespace App\Site;

use Symfony\Component\HttpFoundation\AcceptHeader;
use Symfony\Component\HttpFoundation\HeaderBag;

/** Decides what happens to an address before a page is made. */
final readonly class Destination
{
    private const CONTENT_FILES = ['llms.txt', 'feed.xml'];

    /**
     * - `redirect` goes to `to` with `status`
     * - `markdown` is the page at `to`
     * - `file` is llms.txt or feed.xml of one `language`, with its name in `to`
     * - `pass` is a file, the Studio or an API
     * - `invalid` cannot be read
     * - `page` is everything else
     *
     * @param  'redirect'|'markdown'|'file'|'pass'|'invalid'|'page'  $type
     */
    public function __construct(
        public string $type,
        public string $to = '',
        public int $status = 200,
        public string $language = '',
    ) {}

    public static function of(string $path, string $query, HeaderBag $headers): self
    {
        // Browsers read "//example.com" and "/\example.com" as the address of another site.
        if (Address::decode($path) === null || str_starts_with($path, '//') || str_contains($path, '\\')) {
            return new self('invalid');
        }
        [$first, $rest] = [...explode('/', substr($path, 1), 2), ''];
        if (in_array($first, ['api', 'studio'], true) || self::isFile($path)) {
            return new self('pass');
        }
        $search = $query === '' ? '' : "?{$query}";
        $default = Languages::default();
        $several = count(Languages::all()) > 1;
        // The default language has no prefix, so the prefixed address would be a second copy.
        if ($several && $first === $default) {
            return new self('redirect', '/'.ltrim($rest, '/').$search, 308);
        }
        if ($path !== '/' && str_ends_with($path, '/')) {
            return new self('redirect', rtrim($path, '/').$search, 308);
        }
        if (str_ends_with($path, '.md')) {
            return new self('markdown', $path === '/index.md' ? '/' : substr($path, 0, -3));
        }
        $language = Languages::of($path);
        $file = $language === $default ? substr($path, 1) : $rest;
        if (in_array($file, self::CONTENT_FILES, true)) {
            return new self('file', $file, language: $language);
        }
        if (self::wantsMarkdown($headers->get('accept'))) {
            return new self('markdown', $path);
        }
        // Only the homepage follows the browser language, and only for someone who arrives from outside.
        // Inside the site the visitor has already chosen, so no cookie is needed to remember it.
        if ($path === '/' && $several && $headers->get('sec-fetch-site') !== 'same-origin') {
            $preferred = self::preferredLanguage($headers->get('accept-language'), array_keys(Languages::public()));
            if ($preferred !== null && $preferred !== $default) {
                return new self('redirect', Languages::home($preferred).$search, 307);
            }
        }

        return new self('page');
    }

    /** Agents ask for text/markdown. Browsers never do. */
    public static function wantsMarkdown(?string $accept): bool
    {
        $wanted = self::weighted($accept);

        return isset($wanted['text/markdown']) && $wanted['text/markdown'] >= ($wanted['text/html'] ?? 0);
    }

    /**
     * The best language of the site for a visitor, or null when none matches.
     *
     * @param  list<string>  $available
     */
    public static function preferredLanguage(?string $header, array $available): ?string
    {
        // The longest name first: sr-Latn-RS finds sr-Latn before sr.
        $longest = collect($available)->sortByDesc(fn (string $id): int => strlen($id));
        foreach (array_keys(self::weighted($header)) as $tag) {
            // A reader of sr-RS still gets sr-Latn rather than another language.
            $found = $longest->first(fn (string $id): bool => str_starts_with("{$tag}-", strtolower($id).'-'))
                ?? array_find($available, fn (string $id): bool => explode('-', strtolower($id))[0] === explode('-', $tag)[0]);
            if ($found !== null) {
                return $found;
            }
        }

        return null;
    }

    /**
     * The entries of an Accept header with their quality, the best first.
     *
     * @return array<string, float>
     */
    private static function weighted(?string $header): array
    {
        $entries = [];
        foreach (AcceptHeader::fromString($header)->all() as $item) {
            $entries[strtolower($item->getValue())] ??= $item->getQuality();
        }

        return array_filter($entries, fn (float $quality): bool => $quality > 0);
    }

    private static function isFile(string $path): bool
    {
        $name = substr((string) strrchr($path, '/'), 1);

        return preg_match('/\.[a-z0-9]+$/i', $name) && ! str_ends_with($name, '.md') && ! in_array($name, self::CONTENT_FILES, true);
    }
}
