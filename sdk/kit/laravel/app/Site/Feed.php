<?php

namespace App\Site;

use Illuminate\Http\Response;

/** /feed.xml: the newest articles for feed readers, one feed for each language. */
final class Feed
{
    public static function answer(string $language): Response
    {
        $site = Content::site($language) ?? [];
        $articles = collect(Content::inventory())
            ->filter(fn (array $item): bool => $item['_type'] === 'article' && $item['language'] === $language)
            ->sortByDesc(fn (array $item): ?int => Languages::moment($item['publishedAt'])?->getTimestamp())
            ->take(50);
        $row = function (array $item): string {
            $address = Files::xml(Address::absolute($item['path']));
            $date = Languages::moment($item['publishedAt'])?->format('D, d M Y H:i:s \G\M\T');

            return '<item><title>'.Files::xml($item['title'])."</title><link>{$address}</link><guid>{$address}</guid>"
                ."<pubDate>{$date}</pubDate><description>".Files::xml($item['excerpt'] ?? '').'</description></item>';
        };

        return Files::answer(
            '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<rss version="2.0"><channel><title>'.Files::xml($site['name'] ?? '').'</title>'
                .'<link>'.Files::xml(Address::absolute(Languages::home($language))).'</link>'
                .'<description>'.Files::xml($site['metaDescription'] ?? '')."</description><language>{$language}</language>"
                .$articles->map($row)->implode('')."</channel></rss>\n",
            'application/rss+xml',
        );
    }
}
