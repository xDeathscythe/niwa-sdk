<?php

namespace App\Site;

use DateTimeImmutable;
use DateTimeZone;
use IntlDateFormatter;
use Locale;

/** The languages of the site, from sanity/languages.ts, and how they write dates and countries. */
final class Languages
{
    /** @return array<string, array{id: string, title: string, locale: string, draft?: bool, range: string, digits: string, groupFrom: int}> */
    public static function all(): array
    {
        return config('site.languages');
    }

    /**
     * The languages that visitors and search engines find.
     *
     * @return array<string, array{id: string, title: string}>
     */
    public static function public(): array
    {
        return array_filter(self::all(), fn (array $language): bool => ! ($language['draft'] ?? false));
    }

    public static function default(): string
    {
        return config('site.default_language');
    }

    public static function home(string $language): string
    {
        return $language === self::default() ? '/' : "/{$language}";
    }

    /** The language of a public address. */
    public static function of(string $path): string
    {
        $first = explode('/', $path)[1] ?? '';

        return isset(self::all()[$first]) ? $first : self::default();
    }

    /** A date or a date with time from Sanity, in UTC. */
    public static function moment(?string $text): ?DateTimeImmutable
    {
        // PHP also reads words such as "tomorrow" as dates.
        if (! preg_match('/^\d{4}-\d\d-\d\d(T[\d:.]+(Z|[+-]\d\d:?\d\d))?$/', $text ?? '')) {
            return null;
        }
        $utc = new DateTimeZone('UTC');

        return (new DateTimeImmutable((string) $text, $utc))->setTimezone($utc);
    }

    /** "October 12, 2026" in the way of the language. A text that is not a date stays as it is. */
    public static function date(string $text, string $language): string
    {
        $moment = self::moment($text);
        // Some countries count the years differently, and browsers follow them.
        $format = new IntlDateFormatter(self::locale($language), IntlDateFormatter::LONG, IntlDateFormatter::NONE, 'UTC', IntlDateFormatter::TRADITIONAL);

        return $moment ? (string) $format->format($moment) : $text;
    }

    /** The name of a language for the intl extension, with the digits that browsers use for it. */
    public static function locale(string $language): string
    {
        return $language.'@numbers='.(str_starts_with(self::all()[$language]['digits'], '0') ? 'latn' : 'native');
    }

    /** The Studio stores a country code, and the reader sees its name. Another text stays as it is. */
    public static function country(?string $code, string $language): string
    {
        return preg_match('/^[A-Z]{2}$/', $code ?? '') ? (string) Locale::getDisplayRegion("-{$code}", $language) : (string) $code;
    }
}
