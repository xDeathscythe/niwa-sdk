<?php

namespace App\Site;

/** What search engines and link previews read. */
final class Seo
{
    /**
     * Addresses of a page in every language. Empty on a site with one language.
     *
     * @param  list<array{language: string, path: string}>  $translations
     * @return list<array{language: string, url: string}>
     */
    public static function alternates(array $translations): array
    {
        $paths = array_intersect_key(array_column($translations, 'path', 'language'), Languages::public());
        if (count($paths) < 2) {
            return [];
        }
        if (isset($paths[Languages::default()])) {
            $paths['x-default'] = $paths[Languages::default()];
        }

        return array_map(
            fn (string $language, string $path): array => ['language' => $language, 'url' => Address::absolute($path)],
            array_keys($paths),
            $paths,
        );
    }

    /**
     * head.blade.php prints it.
     *
     * @param  array<string, mixed>  $page
     * @param  array<string, mixed>  $site
     * @return array<string, mixed>
     */
    public static function page(array $page, array $site): array
    {
        $seo = $page['seo'] ?? [];
        $path = $page['path'];

        return [
            'title' => ($seo['metaTitle'] ?? null) ?: "{$page['title']} | {$site['name']}",
            'description' => ($seo['metaDescription'] ?? null) ?: ($page['excerpt'] ?? null) ?: ($page['text'] ?? null) ?: ($site['metaDescription'] ?? ''),
            'canonical' => Address::absolute($path),
            // Password-protected copies stay out of search engines.
            'index' => ! config('site.password') && ! ($seo['noIndex'] ?? false),
            'alternates' => self::alternates($page['translations'] ?? []),
            'locale' => Languages::all()[$page['language']]['locale'],
            'type' => $page['_type'] === 'article' ? 'article' : 'website',
            'image' => Image::share($seo['shareImage'] ?? null) ?? Image::share($page['cover'] ?? null) ?? Image::share($site['shareImage'] ?? null),
            'markdown' => ($page['serveMarkdown'] ?? true) ? Address::absolute($path === '/' ? '/index.md' : "{$path}.md") : null,
        ];
    }

    /**
     * Structured data. It repeats what the page shows and adds nothing a reader cannot see.
     *
     * @param  array<string, mixed>  $page
     * @param  array<string, mixed>  $site
     * @return array{'@context': string, '@graph': list<array<string, mixed>>}
     */
    public static function structured(array $page, array $site): array
    {
        $origin = config('site.origin');
        $url = Address::absolute($page['path']);
        $seo = self::page($page, $site);
        $organization = ['@id' => "{$origin}/#organization"];
        $website = ['@id' => "{$origin}/#website"];
        $home = ['title' => $site['name'], 'path' => Languages::home($page['language'])];
        $logo = $site['logo']['asset']['url'] ?? null;
        $address = self::filled([
            'streetAddress' => $site['address']['street'] ?? null,
            'postalCode' => $site['address']['postalCode'] ?? null,
            'addressLocality' => $site['address']['city'] ?? null,
            'addressCountry' => $site['address']['country'] ?? null,
        ]);
        $graph = [
            self::filled([
                '@type' => 'Organization',
                ...$organization,
                'name' => $site['name'],
                'url' => $origin,
                'logo' => $logo ? Address::full($logo) : null,
                'email' => $site['email'] ?? null,
                'telephone' => $site['phone'] ?? null,
                'sameAs' => $site['profiles'] ?? null,
                'address' => $address ? ['@type' => 'PostalAddress', ...$address] : null,
            ]),
            ['@type' => 'WebSite', ...$website, 'url' => $origin, 'name' => $site['name'], 'publisher' => $organization],
            [
                '@type' => 'WebPage',
                '@id' => $url,
                'url' => $url,
                'name' => $page['title'],
                'description' => $seo['description'],
                'inLanguage' => $page['language'],
                'dateModified' => $page['_updatedAt'],
                'isPartOf' => $website,
            ],
        ];
        if ($page['path'] !== $home['path']) {
            $trail = array_values(array_filter([$home, $page['index'] ?? null, $page]));
            $step = fn (array $step, int $index): array => [
                '@type' => 'ListItem',
                'position' => $index + 1,
                'name' => $step['title'],
                'item' => Address::absolute($step['path']),
            ];
            $graph[] = ['@type' => 'BreadcrumbList', 'itemListElement' => array_map($step, $trail, array_keys($trail))];
        }
        // kit:blog
        if ($page['_type'] === 'article') {
            $author = $page['author'] ?? null;
            $graph[] = self::filled([
                '@type' => 'BlogPosting',
                'headline' => $page['title'],
                'description' => $page['excerpt'] ?? null,
                'inLanguage' => $page['language'],
                'datePublished' => $page['publishedAt'] ?? null,
                'dateModified' => $page['_updatedAt'],
                'mainEntityOfPage' => ['@id' => $url],
                'publisher' => $organization,
                'image' => $seo['image']['url'] ?? null,
                'author' => $author ? self::filled(['@type' => 'Person', 'name' => $author['name'], 'url' => $author['url'] ?? null]) : null,
            ]);
        }
        // /kit:blog
        $questions = [];
        foreach ($page['sections'] ?? [] as $section) {
            foreach ($section['_type'] === 'questions' ? $section['items'] ?? [] : [] as $item) {
                $questions[] = [
                    '@type' => 'Question',
                    'name' => $item['question'] ?? '',
                    'acceptedAnswer' => ['@type' => 'Answer', 'text' => Markdown::plainText($item['body'] ?? null)],
                ];
            }
        }
        if ($questions) {
            $graph[] = ['@type' => 'FAQPage', '@id' => "{$url}#questions", 'mainEntity' => $questions];
        }

        return ['@context' => 'https://schema.org', '@graph' => $graph];
    }

    /**
     * JSON for a script element. A closing tag inside the content cannot end the script.
     *
     * @param  array<string, mixed>  $value
     */
    public static function json(array $value): string
    {
        return json_encode($value, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    /**
     * @param  array<string, mixed>  $value
     * @return array<string, mixed>
     */
    private static function filled(array $value): array
    {
        return array_filter($value, fn (mixed $item): bool => $item !== null && $item !== '' && $item !== []);
    }
}
