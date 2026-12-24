<?php

namespace App\Site;

use Illuminate\Support\Str;

/**
 * Turns a page into Markdown. It reads field names, not section types, so a new section that uses the
 * field factories appears here without a change.
 */
final class Markdown
{
    /**
     * @param  array<string, mixed>  $page
     * @param  array<string, mixed>  $site
     */
    public static function page(array $page, array $site): string
    {
        $language = $page['language'];
        $about = ($page['seo']['metaDescription'] ?? null) ?: ($page['excerpt'] ?? null) ?: ($page['text'] ?? null);
        $author = $page['author']['name'] ?? null;
        $published = $page['publishedAt'] ?? null;
        $valid = $page['validFrom'] ?? null;
        $facts = [
            $author ? __('by', locale: $language).' '.self::line($author) : '',
            $published ? Languages::date($published, $language) : '',
            $valid ? __('validFrom', locale: $language).' '.Languages::date($valid, $language) : '',
        ];

        return self::filled([
            '# '.self::line($page['title']),
            $about ? '> '.self::line($about) : '',
            self::filled($facts, ' · '),
            ...array_map(fn (array $section): string => self::fields($section, 2), $page['sections'] ?? []),
            self::richText($page['body'] ?? null),
            self::articles($page['articles'] ?? null),
            "---\n\n".self::line($site['name'] ?? '').': '.Address::absolute($page['path']),
        ])."\n";
    }

    /**
     * Rich text as Markdown. `deeper` moves headings down when the text sits under another heading.
     *
     * @param  list<array<string, mixed>>|null  $blocks
     */
    public static function richText(?array $blocks, int $deeper = 0): string
    {
        $lines = [];
        $number = 0;
        $list = '';
        foreach ($blocks ?? [] as $block) {
            if (($block['_type'] ?? null) === 'media') {
                $lines[] = self::image($block['image'] ?? null);
                [$number, $list] = [0, ''];

                continue;
            }
            $spans = array_map(fn (array $child): string => self::span($block, $child), $block['children'] ?? []);
            $text = str_replace("\n", "  \n", implode('', $spans));
            if ($kind = $block['listItem'] ?? null) {
                $number = $kind === 'number' ? $number + 1 : 0;
                $level = max(1, $block['level'] ?? 1);
                $row = str_repeat('  ', $level - 1).($number ? "{$number}." : '-')." {$text}";
                // Bullets and numbers on the first level are two lists.
                if ($list && ($level > 1 || $list === $kind)) {
                    $lines[] = array_pop($lines)."\n{$row}";
                } else {
                    $lines[] = $row;
                }
                if ($level === 1 || ! $list) {
                    $list = $kind;
                }

                continue;
            }
            [$number, $list] = [0, ''];
            $style = $block['style'] ?? '';
            $lines[] = match (true) {
                trim($text) === '' => '',
                preg_match('/^h(\d)$/', $style, $heading) === 1 => str_repeat('#', min(6, (int) $heading[1] + $deeper)).' '.$text,
                $style === 'blockquote' => '> '.str_replace("\n", "\n> ", $text),
                default => $text,
            };
        }

        return self::filled($lines);
    }

    /** @param  list<array<string, mixed>>|null  $blocks */
    public static function plainText(?array $blocks): string
    {
        $text = fn (array $block): string => implode('', array_column($block['children'] ?? [], 'text'));

        return self::filled(array_map($text, $blocks ?? []), "\n");
    }

    /**
     * One section or item, from the names of its fields.
     *
     * @param  array<string, mixed>  $value
     */
    private static function fields(array $value, int $level): string
    {
        $text = fn (string $name): string => is_string($value[$name] ?? null) ? self::line($value[$name]) : '';
        $title = $text('heading') ?: $text('question');
        $person = self::filled([$text('person'), $text('position')], ', ');
        $items = array_map(fn (array $item): string => self::fields($item, $title ? $level + 1 : $level), $value['items'] ?? []);

        return self::filled([
            $title ? str_repeat('#', $level).' '.$title : '',
            $text('value') ? "**{$text('value')}** {$text('label')}" : '',
            $text('quote') ? "> {$text('quote')}".($person ? "\n>\n> {$person}" : '') : '',
            $text('text'),
            $text('excerpt'),
            self::image($value),
            self::image($value['image'] ?? null),
            self::image($value['media']['image'] ?? null),
            $text('caption'),
            self::richText($value['body'] ?? null, $level - 1),
            self::filled(array_map(self::link(...), $value['links'] ?? []), ' · '),
            self::link($value['link'] ?? null),
            ...$items,
            self::articles($value['articles'] ?? null),
        ]);
    }

    /** @param  list<array<string, mixed>>|null  $articles */
    private static function articles(?array $articles): string
    {
        $row = function (array $article): string {
            $about = ($article['excerpt'] ?? null) ? ': '.self::line($article['excerpt']) : '';

            return '- ['.self::line($article['title'] ?? '').']('.Address::absolute($article['path']).')'.$about;
        };

        return implode("\n", array_map($row, $articles ?? []));
    }

    /**
     * @param  array<string, mixed>  $block
     * @param  array<string, mixed>  $child
     */
    private static function span(array $block, array $child): string
    {
        $text = $child['text'] ?? '';
        $marks = $child['marks'] ?? [];
        if (! preg_match('/^(\s*)(\S.*?)(\s*)$/su', $text, $found)) {
            return $text;
        }
        [, $before, $core, $after] = $found;
        $result = in_array('code', $marks, true) ? '`'.str_replace('`', "'", $core).'`' : self::escape($core);
        if (in_array('strong', $marks, true)) {
            $result = "**{$result}**";
        }
        if (in_array('em', $marks, true)) {
            $result = "*{$result}*";
        }
        $href = Links::href(array_find($block['markDefs'] ?? [], fn (array $mark): bool => in_array($mark['_key'], $marks, true)));

        return $before.($href === null ? $result : "[{$result}](".Address::full($href).')').$after;
    }

    /** @param  array<string, mixed>|null  $link */
    private static function link(?array $link): string
    {
        $href = Links::href($link);

        return $href !== null && ($link['label'] ?? null) ? '['.self::line($link['label']).']('.Address::full($href).')' : '';
    }

    /** @param  array<string, mixed>|null  $picture */
    private static function image(?array $picture): string
    {
        $url = $picture['asset']['url'] ?? null;

        return $url && ($picture['alt'] ?? null) ? '!['.self::line($picture['alt']).']('.Address::full($url).')' : '';
    }

    private static function line(string $text): string
    {
        return self::escape(Str::squish($text));
    }

    private static function escape(string $text): string
    {
        return (string) preg_replace('/[\\\\`*_\[\]<>]/', '\\\\$0', $text);
    }

    /** @param  array<string>  $parts */
    private static function filled(array $parts, string $separator = "\n\n"): string
    {
        return implode($separator, array_filter($parts, fn (string $part): bool => $part !== ''));
    }
}
