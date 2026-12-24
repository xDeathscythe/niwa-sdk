<?php

namespace App\Site;

/** Addresses on the image CDN of Sanity, with the same numbers as `@sanity/image-url`. */
final class Image
{
    private const SIZES = [400, 640, 828, 1200, 1600, 2000, 2600];

    /**
     * Addresses of one image in several widths, cut the way the editor set it.
     *
     * @param  array<string, mixed>|null  $picture
     * @return array{src: string, srcset: ?string, width: int, height: int}|null
     */
    public static function source(?array $picture, int|float|null $ratio = null): ?array
    {
        $asset = $picture['asset'] ?? null;
        if (! $picture || ! $asset) {
            return null;
        }
        $crop = $picture['crop'] ?? [];
        $fullWidth = self::round($asset['width'] * (1 - ($crop['left'] ?? 0) - ($crop['right'] ?? 0)));
        $fullHeight = self::round($asset['height'] * (1 - ($crop['top'] ?? 0) - ($crop['bottom'] ?? 0)));
        $height = fn (int $width): int => self::round($ratio ? $width / $ratio : $width * $fullHeight / $fullWidth);
        $at = fn (int $width): string => self::url($picture, $width, $height($width));

        $largest = min($fullWidth, max(self::SIZES));
        $widths = [...array_filter(self::SIZES, fn (int $size): bool => $size < $largest), $largest];
        $width = min($fullWidth, 1600);
        $srcset = array_map(fn (int $size): string => "{$at($size)} {$size}w", $widths);

        return [
            'src' => $at($width),
            'srcset' => self::isSeed($asset) ? null : implode(', ', $srcset),
            'width' => $width,
            'height' => $height($width),
        ];
    }

    /**
     * 1200 by 630 around the hotspot, for link previews.
     *
     * @param  array<string, mixed>|null  $picture
     * @return array{url: string, width: int, height: int, alt: string}|null
     */
    public static function share(?array $picture): ?array
    {
        if (! $picture || ! ($picture['asset'] ?? null)) {
            return null;
        }
        $url = Address::full(self::url($picture, 1200, 630));

        return ['url' => $url, 'width' => 1200, 'height' => 630, 'alt' => $picture['alt'] ?? ''];
    }

    /**
     * One picture of an exact size: the largest part with that shape, around the hotspot, inside the crop.
     *
     * @param  array<string, mixed>  $picture
     */
    private static function url(array $picture, int $width, int $height): string
    {
        $asset = $picture['asset'];
        if (self::isSeed($asset)) {
            return $asset['url'];
        }
        // image-NAME-WIDTHxHEIGHT-KIND
        $file = preg_replace('/^image-(.+)-(\w+)$/', '$1.$2', $asset['_id']);
        $crop = $picture['crop'] ?? [];
        [$fullWidth, $fullHeight] = [$asset['width'], $asset['height']];
        $left = self::round(($crop['left'] ?? 0) * $fullWidth);
        $top = self::round(($crop['top'] ?? 0) * $fullHeight);
        $cropWidth = self::round($fullWidth - ($crop['right'] ?? 0) * $fullWidth - $left);
        $cropHeight = self::round($fullHeight - ($crop['bottom'] ?? 0) * $fullHeight - $top);
        $ratio = $width / $height;
        if ($cropWidth / $cropHeight > $ratio) {
            $part = self::round($cropHeight * $ratio);
            $rect = [self::place(($picture['hotspot']['x'] ?? 0.5) * $fullWidth, $part, $left, $cropWidth), $top, $part, $cropHeight];
        } else {
            $part = self::round($cropWidth / $ratio);
            $rect = [$left, self::place(($picture['hotspot']['y'] ?? 0.5) * $fullHeight, $part, $top, $cropHeight), $cropWidth, $part];
        }
        $cut = $rect === [0, 0, $fullWidth, $fullHeight] ? '' : 'rect='.implode(',', $rect).'&';
        $project = config('site.project') ?? 'demo';

        return "https://cdn.sanity.io/images/{$project}/".config('site.dataset')."/{$file}?{$cut}w={$width}&h={$height}&fit=crop&auto=format";
    }

    /** Moves a part of the picture over the hotspot, then back inside the crop. */
    private static function place(float $center, int $size, int $start, int $length): int
    {
        $wanted = max(0, self::round(self::round($center) - $size / 2));

        return max($start, min($wanted, $start + $length - $size));
    }

    /** JavaScript rounds halves up. */
    private static function round(int|float $value): int
    {
        return (int) floor($value + 0.5);
    }

    /**
     * Seed images are plain files without a resizing service.
     *
     * @param  array<string, mixed>  $asset
     */
    private static function isSeed(array $asset): bool
    {
        return str_starts_with($asset['url'], '/');
    }
}
