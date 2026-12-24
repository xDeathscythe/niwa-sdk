<?php

namespace App\Site;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Reads content from Sanity. The fields of the answers are in sanity/types.ts, and one without a value is null. */
final class Content
{
    /** For articles with a future date: nothing is published at that moment, so no webhook comes. */
    private const HOUR = 3600;

    /** One sentence for the owner when the site cannot work yet. */
    public static function problem(): ?string
    {
        return match (true) {
            ! config('site.api') => 'No Sanity project yet. Connect one with "npm run setup", or see the example content with "npm run dev".',
            ! config('site.queries') => 'sanity/export.json is missing. Run "npm run build" first.',
            ! config('site.origin') => 'SITE_URL is not an address. Write it with https://',
            default => null,
        };
    }

    /** @return array<string, mixed>|null */
    public static function page(string $path, bool $draft = false): ?array
    {
        $page = self::load('page', ['path' => $path, 'language' => Languages::of($path), 'preview' => $draft], $draft);

        // A draft can still be without a title.
        return $page ? ['title' => $page['title'] ?? '', ...$page] : null;
    }

    /** @return array<string, mixed>|null */
    public static function site(string $language, bool $draft = false): ?array
    {
        return self::load('site', ['language' => $language], $draft);
    }

    /**
     * Every public page that search engines may list.
     *
     * @return list<array<string, mixed>>
     */
    public static function inventory(): array
    {
        $items = self::load('inventory', ['languages' => array_keys(Languages::public()), 'language' => Languages::default()]);

        return array_values(array_filter($items, fn (array $item): bool => ! $item['noIndex']));
    }

    /**
     * Where an old address leads, and whether for good.
     *
     * @return array{string, bool}|null
     */
    public static function redirect(string $path): ?array
    {
        $found = array_find(self::load('redirects'), fn (array $item): bool => Address::clean($item['from']) === $path);
        // The Studio checks this too. Never send a visitor to an address with an unexpected form.
        if (! $found || ! preg_match('~^(/(?![/\\\\])|https://)~', $found['to'])) {
            return null;
        }

        return [Address::encode(Address::decode($found['to']) ?? $found['to']), $found['permanent'] ?? true];
    }

    /**
     * The one function that reads content. A preview neither reads nor fills the cache.
     *
     * @param  array<string, mixed>  $params
     */
    public static function load(string $name, array $params = [], bool $draft = false): mixed
    {
        $query = config("site.queries.{$name}");
        $version = config('site.version');
        if ($draft) {
            return self::ask($version, 'drafts', $query, $params);
        }
        // The project is part of the key, because the cache outlives the server.
        $key = hash('sha256', serialize([config('site.api'), config('site.dataset'), $query, $params]));

        return SharedCache::remember($key, self::HOUR, fn (): mixed => self::ask($version, 'published', $query, $params));
    }

    /** @param  array<string, mixed>  $params */
    public static function ask(string $version, string $perspective, string $query, array $params): mixed
    {
        if ($problem = self::problem()) {
            throw new RuntimeException($problem);
        }
        $address = config('site.api')."/v{$version}/data/query/".config('site.dataset')."?perspective={$perspective}";
        $token = config('site.read_token');
        $http = $token ? Http::withToken($token) : Http::createPendingRequest();
        $answer = $http->post($address, ['query' => $query, 'params' => (object) $params])->throw()->json();
        if (! is_array($answer) || ! array_key_exists('result', $answer)) {
            throw new RuntimeException('Sanity sent an answer without a result');
        }

        return $answer['result'];
    }
}
