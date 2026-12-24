<?php

namespace Tests\Unit;

use App\Site\Languages;
use App\Site\Niwa;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class NiwaTest extends TestCase
{
    /**
     * @param  list<int>  $amounts
     * @return list<string>
     */
    private static function prices(string $language, string $currency, array $amounts, string $url = 'https://shop.example/bowl'): array
    {
        $product = fn (int $amount): array => ['id' => (string) $amount, 'title' => 'Bowl', 'price' => $amount, 'url' => $url, 'variant' => ['groupId' => 'bowl']];
        $offers = Niwa::read(['store' => ['currency' => $currency], 'products' => array_map($product, $amounts)], $language);

        return str_replace("\u{a0}", ' ', array_column($offers, 'price'));
    }

    /** @param  list<int>  $amounts */
    #[DataProvider('amounts')]
    public function test_offers_keep_the_price_the_shop_charges(string $language, string $currency, array $amounts, string $text): void
    {
        if (! isset(Languages::all()[$language])) {
            $this->markTestSkipped("no {$language}");
        }
        $this->assertSame([$text], self::prices($language, $currency, $amounts));
    }

    /** @return list<array{string, string, list<int>, string}> */
    public static function amounts(): array
    {
        return [
            ['en', 'EUR', [3250], '€32.50'],
            ['en', 'JPY', [1500], '¥1,500'],
            // Language data alone would show 150,000 dinars here.
            ['en', 'RSD', [150000], 'RSD 1,500'],
            ['en', 'EUR', [2000, 3000], '€20 – €30'],
            ['en', 'RSD', [150000, 240050], 'RSD 1,500.00–2,400.50'],
            ['it', 'EUR', [150000, 1500000], '1500-15.000 €'],
        ];
    }

    public function test_an_offer_needs_an_address_and_a_currency(): void
    {
        $this->assertSame([], self::prices(Languages::default(), 'EUR', [1], 'javascript:alert(1)'));
        $this->assertSame([], self::prices(Languages::default(), '', [1]));
    }
}
