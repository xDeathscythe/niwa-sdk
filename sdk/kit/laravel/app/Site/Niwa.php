<?php

namespace App\Site;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use NumberFormatter;
use Throwable;

/** Niwa: the live catalog in the "offers" section. shell.blade.php adds the chat. */
final class Niwa
{
    // Niwa keeps amounts in the unit that Stripe charges. Language data disagrees with it for some currencies
    // (it writes RSD without decimals), so the number of decimals is never taken from there.
    private const NO_DECIMALS = ['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'];

    private const THREE_DECIMALS = ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'];

    /**
     * Public offers of the store. Empty when Niwa does not answer: the page is made either way.
     *
     * @return list<array{title: string, price: string, image: ?string, alt: string, url: string}>
     */
    public static function offers(string $language): array
    {
        if (! config('site.niwa.store')) {
            return [];
        }
        $address = config('site.niwa.base').'/api/stores/'.config('site.niwa.store');
        try {
            // Five minutes: prices change without a publish in Sanity.
            $catalog = SharedCache::remember($address, 300, fn (): mixed => Http::get($address)->throw()->json());

            return self::read($catalog, $language);
        } catch (Throwable $error) {
            Log::warning('Niwa offers: '.$error->getMessage());

            return [];
        }
    }

    /**
     * Variants of one product become one card with the range of their prices.
     *
     * @param  array{store?: array{currency?: string}, products?: list<array<string, mixed>>}  $catalog
     * @return list<array{title: string, price: string, image: ?string, alt: string, url: string}>
     */
    public static function read(array $catalog, string $language): array
    {
        $currency = $catalog['store']['currency'] ?? '';
        if ($currency === '') {
            return [];
        }
        $groups = [];
        foreach ($catalog['products'] ?? [] as $product) {
            $groups[$product['variant']['groupId'] ?? $product['id']][] = $product;
        }
        $offers = [];
        foreach ($groups as $products) {
            $first = $products[0];
            if (! self::isWebAddress($first['url'] ?? '')) {
                continue;
            }
            /** @var non-empty-list<int> $amounts */
            $amounts = array_column($products, 'price');
            $offers[] = [
                'title' => $first['title'],
                'price' => self::price($amounts, $currency, $language),
                'image' => ($first['image'] ?? null) ?: null,
                'alt' => $first['imageAlt'] ?? '',
                'url' => $first['url'],
            ];
        }

        return $offers;
    }

    /**
     * One price, or the lowest and the highest.
     *
     * @param  non-empty-list<int>  $amounts
     */
    private static function price(array $amounts, string $currency, string $language): string
    {
        $digits = in_array($currency, self::NO_DECIMALS, true) ? 0 : (in_array($currency, self::THREE_DECIMALS, true) ? 3 : 2);
        $unit = 10 ** $digits;
        $whole = array_all($amounts, fn (int $amount): bool => $amount % $unit === 0);
        ['range' => $range, 'groupFrom' => $groupFrom] = Languages::all()[$language];

        $format = new NumberFormatter(Languages::locale($language), NumberFormatter::CURRENCY);
        $format->setTextAttribute(NumberFormatter::CURRENCY_CODE, $currency);
        $format->setAttribute(NumberFormatter::FRACTION_DIGITS, $whole ? 0 : $digits);
        // The text before the number, the number and the text after it.
        $parts = function (int $amount) use ($format, $unit, $groupFrom): array {
            $value = $amount / $unit;
            $format->setAttribute(NumberFormatter::GROUPING_USED, (int) ($value >= $groupFrom));
            preg_match('/^(\P{Nd}*)(.*\p{Nd})(\P{Nd}*)$/u', (string) $format->format($value), $found);

            return [$found[1] ?? '', $found[2] ?? '', $found[3] ?? ''];
        };
        [$before, $low, $after] = $parts(min($amounts));
        if (min($amounts) === max($amounts)) {
            return $before.$low.$after;
        }
        $high = $parts(max($amounts))[1];
        // Browsers repeat a symbol of one character: "€20 – €30", but "RSD 20–30".
        if (mb_strlen($before.$after) > 1) {
            return $before.$low.$range.$high.$after;
        }

        return "{$before}{$low}{$after} ".trim($range)." {$before}{$high}{$after}";
    }

    private static function isWebAddress(string $url): bool
    {
        $parts = parse_url($url);
        [$scheme, $host] = [$parts['scheme'] ?? '', $parts['host'] ?? ''];

        return $host !== '' && ($scheme === 'https' || ($scheme === 'http' && in_array($host, ['localhost', '127.0.0.1'], true)));
    }
}
