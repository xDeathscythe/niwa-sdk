<?php

namespace App\Site;

use Illuminate\Http\Response;
use Illuminate\Support\Str;

/** Files made from content: sitemap.xml, robots.txt, llms.txt, feed.xml and the Markdown pages. */
final class Files
{
    /** The file of a language, or null when the site has none with this name. */
    public static function of(string $name, string $language): ?Response
    {
        return match ($name) {
            'llms.txt' => self::llms($language),
            // kit:blog
            'feed.xml' => Feed::answer($language),
            // /kit:blog
            default => null,
        };
    }

    public static function sitemap(): Response
    {
        $row = function (array $item): string {
            $languages = array_map(
                fn (array $other): string => '<xhtml:link rel="alternate" hreflang="'.$other['language'].'" href="'.self::xml($other['url']).'"/>',
                Seo::alternates($item['translations'] ?? []),
            );
            $address = self::xml(Address::absolute($item['path']));

            return "<url><loc>{$address}</loc><lastmod>".self::xml($item['_updatedAt']).'</lastmod>'.implode('', $languages).'</url>';
        };

        return self::answer(
            '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                .'xmlns:xhtml="http://www.w3.org/1999/xhtml">'."\n".implode("\n", array_map($row, Content::inventory()))."\n</urlset>\n",
            'application/xml',
        );
    }

    public static function robots(): Response
    {
        $rules = config('site.password') ? 'Disallow: /' : "Allow: /\nDisallow: /api/\nDisallow: /studio";

        return self::answer("User-agent: *\n{$rules}\n\nSitemap: ".config('site.origin')."/sitemap.xml\n", 'text/plain');
    }

    /** One page as Markdown, for /about.md and for requests that accept text/markdown. */
    public static function markdown(string $address): Response
    {
        $path = Address::clean($address);
        $page = Content::page($path);
        $site = Content::site(Languages::of($path));
        if (! $page || ! $site) {
            return self::missing();
        }
        if (! ($page['serveMarkdown'] ?? true)) {
            return self::missing('This page has no Markdown version');
        }

        return self::answer(Markdown::page($page, $site), 'text/markdown')->withHeaders([
            'vary' => 'Accept',
            // The HTML page is the one to show in search results.
            'link' => '<'.Address::absolute($page['path']).'>; rel="canonical"',
            'content-language' => $page['language'],
        ]);
    }

    public static function answer(string $body, string $type): Response
    {
        // No shared cache may keep these files: the webhook could not clear it.
        return new Response($body, 200, ['content-type' => "{$type}; charset=utf-8", 'cache-control' => 'public, max-age=0, must-revalidate']);
    }

    public static function missing(string $text = 'Not found'): Response
    {
        return new Response($text, 404, ['content-type' => 'text/plain; charset=utf-8', 'cache-control' => 'no-store']);
    }

    public static function xml(string $text): string
    {
        // Control characters are not allowed in XML, escaped or not.
        return e((string) preg_replace('/[\x00-\x08\x0b\x0c\x0e-\x1f]/', '', $text));
    }

    /** The list of pages for AI agents, in the language of the address: /llms.txt and /it/llms.txt. */
    private static function llms(string $language): Response
    {
        $site = Content::site($language);
        if (! $site || ! ($site['serveLlms'] ?? true)) {
            return self::missing();
        }
        if ($text = $site['llms'] ?? null) {
            return self::answer(str_replace('{origin}', config('site.origin'), $text), 'text/plain');
        }
        $row = function (array $item): string {
            $about = ($item['description'] ?? null) ? ': '.Str::squish($item['description']) : '';

            return "- [{$item['title']}](".Address::absolute($item['path'])."){$about}";
        };
        $pages = array_filter(Content::inventory(), fn (array $item): bool => $item['language'] === $language);
        $others = array_filter(Languages::public(), fn (array $other): bool => $other['id'] !== $language);
        $groups = array_filter([
            'Pages' => array_map($row, array_filter($pages, fn (array $item): bool => $item['_type'] !== 'article')),
            'Articles' => array_map($row, array_filter($pages, fn (array $item): bool => $item['_type'] === 'article')),
            'Other languages' => array_map(
                fn (array $other): string => "- [{$other['title']}](".config('site.origin').rtrim(Languages::home($other['id']), '/').'/llms.txt)',
                $others,
            ),
        ]);
        $parts = [
            "# {$site['name']}",
            '> '.($site['metaDescription'] ?? ''),
            'Add .md to the address of a page, or ask for text/markdown, to read it as Markdown.',
        ];
        foreach ($groups as $title => $rows) {
            $parts[] = "## {$title}\n\n".implode("\n", $rows);
        }

        return self::answer(implode("\n\n", $parts)."\n", 'text/plain');
    }
}
