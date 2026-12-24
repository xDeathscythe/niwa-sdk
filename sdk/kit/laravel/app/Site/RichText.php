<?php

namespace App\Site;

/**
 * Portable Text as HTML. Only the tags in this file can come out, and every text is escaped.
 * Images and videos stay data, because components/media.blade.php renders them.
 */
final class RichText
{
    private const DECORATORS = ['strong' => 'strong', 'em' => 'em', 'code' => 'code', 'underline' => 'u', 'strike-through' => 's'];

    private const STYLES = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'];

    /**
     * @param  list<array<string, mixed>>|null  $blocks
     * @return list<array{html?: string, media?: array<string, mixed>}>
     */
    public static function parts(?array $blocks): array
    {
        $parts = [];
        $html = '';
        // The lists that are open, from the outside in.
        $lists = [];
        $close = function (int $keep) use (&$html, &$lists): void {
            while (count($lists) > $keep) {
                $html .= '</li></'.array_pop($lists).'>';
            }
        };
        $end = function () use (&$parts, &$html, $close): void {
            $close(0);
            if ($html !== '') {
                $parts[] = ['html' => $html];
            }
            $html = '';
        };
        foreach ($blocks ?? [] as $block) {
            if (($block['_type'] ?? null) === 'media') {
                $end();
                $parts[] = ['media' => $block];
            } elseif ($block['listItem'] ?? null) {
                $tag = $block['listItem'] === 'number' ? 'ol' : 'ul';
                $level = min(max((int) ($block['level'] ?? 1), 1), 10);
                $close(count($lists) >= $level && $lists[$level - 1] !== $tag ? $level - 1 : $level);
                if (count($lists) === $level) {
                    $html .= '</li><li>';
                }
                while (count($lists) < $level) {
                    $html .= "<{$tag}><li>";
                    $lists[] = $tag;
                }
                $html .= in_array($block['style'] ?? null, self::STYLES, true) ? self::block($block) : self::spans($block);
            } else {
                $close(0);
                $html .= self::block($block);
            }
        }
        $end();

        return $parts;
    }

    /** @param  array<string, mixed>  $block */
    private static function block(array $block): string
    {
        $tag = in_array($block['style'] ?? null, self::STYLES, true) ? $block['style'] : 'p';

        return "<{$tag}>".self::spans($block)."</{$tag}>";
    }

    /**
     * The text of a block. A mark that several spans share opens once, so a link with a bold word is one link.
     *
     * @param  array<string, mixed>  $block
     */
    private static function spans(array $block): string
    {
        $children = $block['children'] ?? [];
        $ranks = array_flip(array_keys(self::DECORATORS));
        $html = '';
        /** @var list<array{string, string}> $open The marks that are open, each with its tag, from the outside in. */
        $open = [];
        $close = function (int $keep) use (&$html, &$open): void {
            foreach (array_reverse(array_splice($open, $keep)) as [, $tag]) {
                $html .= '</'.$tag.'>';
            }
        };
        foreach ($children as $index => $child) {
            $marks = array_values(array_unique($child['marks'] ?? []));
            $close((int) (array_find_key($open, fn (array $item): bool => ! in_array($item[0], $marks, true)) ?? count($open)));
            // The mark that goes on for the most spans is the outer one, and links come before bold.
            $length = function (string $mark) use ($children, $index): int {
                $rest = array_slice($children, $index);

                return (int) (array_find_key($rest, fn (array $next): bool => ! in_array($mark, $next['marks'] ?? [], true)) ?? count($rest));
            };
            usort($marks, fn (string $a, string $b): int => $length($b) <=> $length($a) ?: ($ranks[$a] ?? -1) <=> ($ranks[$b] ?? -1));
            foreach ($marks as $mark) {
                if (! in_array($mark, array_column($open, 0), true)) {
                    [$start, $tag] = self::tag($block, $mark);
                    $html .= $start;
                    $open[] = [$mark, $tag];
                }
            }
            $html .= str_replace("\n", '<br>', e($child['text'] ?? ''));
        }
        $close(0);

        return $html;
    }

    /**
     * The opening tag of a mark, and its name. A link without a published page keeps its text.
     *
     * @param  array<string, mixed>  $block
     * @return array{string, string}
     */
    private static function tag(array $block, string $mark): array
    {
        if ($tag = self::DECORATORS[$mark] ?? null) {
            return ["<{$tag}>", $tag];
        }
        $link = array_find($block['markDefs'] ?? [], fn (array $item): bool => $item['_key'] === $mark);
        $href = Links::href($link);
        if (! $link || $href === null) {
            return ['<span>', 'span'];
        }
        $target = ($link['newTab'] ?? false) ? ' target="_blank" rel="noopener"' : '';

        return ['<a href="'.e($href).'"'.$target.'>', 'a'];
    }
}
