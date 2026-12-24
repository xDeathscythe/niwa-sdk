<?php

namespace App\Site;

use Illuminate\Http\Request;

/** Addresses, encoded and decoded the way browsers do it. */
final class Address
{
    /** `encodeURI` of JavaScript. */
    public static function encode(string $text): string
    {
        return self::escape('~[^\w.\~;/?:@&=+$,#!*\'()-]+~', $text);
    }

    /** `decodeURI` of JavaScript: signs with a meaning in an address, such as %2F, stay. Null when it is not valid. */
    public static function decode(string $text): ?string
    {
        if (preg_match('/%(?![0-9a-f]{2})/i', $text)) {
            return null;
        }
        $sign = fn (array $found): string => str_contains(';/?:@&=+$,#', $sign = rawurldecode($found[0])) ? $found[0] : $sign;
        $decoded = (string) preg_replace_callback('/%../', $sign, $text);

        return mb_check_encoding($decoded, 'UTF-8') ? $decoded : null;
    }

    /** The path as it is stored in Sanity. One that is not valid stays as it is and finds no page. */
    public static function clean(string $path): string
    {
        return rtrim(self::decode($path) ?? $path, '/') ?: '/';
    }

    /** The path of a request as the browser sent it. Laravel tidies its own version. */
    public static function raw(Request $request): string
    {
        return explode('?', $request->getRequestUri(), 2)[0];
    }

    public static function absolute(string $path): string
    {
        return config('site.origin').($path === '/' ? '' : self::encode($path));
    }

    /** The full address of a link or a file. A sign that is already encoded stays. */
    public static function full(string $href): string
    {
        $start = str_starts_with($href, '/') ? config('site.origin') : '';

        return $start.self::escape('~[^\w.\~;/?:@&=+$,#!*\'()%-]+~', $href);
    }

    private static function escape(string $signs, string $text): string
    {
        return (string) preg_replace_callback($signs, fn (array $found): string => rawurlencode($found[0]), $text);
    }
}
