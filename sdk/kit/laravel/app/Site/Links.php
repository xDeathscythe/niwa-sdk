<?php

namespace App\Site;

final class Links
{
    /**
     * The address of a link, or null when its page is not published.
     *
     * @param  array<string, mixed>|null  $link
     */
    public static function href(?array $link): ?string
    {
        $value = fn (string $name): string => $link[$name] ?? '';

        return match ($link['kind'] ?? null) {
            'url' => preg_match('~^https?://~i', $value('url')) ? $value('url') : null,
            'email' => $value('email') ? 'mailto:'.$value('email') : null,
            'phone' => $value('phone') ? 'tel:'.preg_replace('/[^0-9+]/', '', $value('phone')) : null,
            'file' => $value('file') ?: null,
            default => $value('path') ? $value('path').($value('anchor') ? '#'.$value('anchor') : '') : null,
        };
    }
}
