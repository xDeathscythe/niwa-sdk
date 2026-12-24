<?php

namespace Tests\Unit;

use App\Site\Address;
use App\Site\Image;
use App\Site\Languages;
use App\Site\Links;
use App\Site\Markdown;
use App\Site\RichText;
use App\Site\Seo;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** What becomes of content: Markdown, structured data, rich text, links, pictures and dates. */
class ContentTest extends TestCase
{
    /**
     * @param  list<string|list<string>>  $children  a text, or a text and its marks
     * @param  array<string, mixed>  $more
     * @return array<string, mixed>
     */
    private static function block(array $children, array $more = []): array
    {
        $span = fn (array $child): array => ['_type' => 'span', 'text' => $child[0], 'marks' => array_slice($child, 1)];

        return ['_type' => 'block', 'style' => 'normal', 'children' => array_map(fn (string|array $child): array => $span((array) $child), $children), ...$more];
    }

    /** @param  list<array<string, mixed>>  $blocks */
    private static function html(array $blocks): string
    {
        return implode('', array_map(fn (array $part): string => $part['html'] ?? '[media]', RichText::parts($blocks)));
    }

    public function test_languages_point_at_each_other_and_one_language_alone_at_nothing(): void
    {
        [$first, $second] = [...array_keys(Languages::public()), null];
        if ($second !== null) {
            $found = Seo::alternates([
                ['language' => $first, 'path' => '/about'],
                ['language' => $second, 'path' => '/x'],
                ['language' => 'not-public', 'path' => '/not-public'],
            ]);
            $this->assertSame([$first, $second, 'x-default'], array_column($found, 'language'));
        }
        $this->assertSame([], Seo::alternates([['language' => (string) $first, 'path' => '/about']]));
    }

    public function test_content_cannot_leave_its_place(): void
    {
        $this->assertSame('\\[x\\](javascript:1) \\<b\\>', Markdown::richText([self::block(['[x](javascript:1) <b>'])]));
        $this->assertSame(' **bold** ', Markdown::richText([self::block([[' bold ', 'strong']])]));
        $this->assertStringNotContainsString('</script', Seo::json(['a' => '</script><script>']));
        $this->assertNull(Links::href(['kind' => 'url', 'url' => 'javascript:alert(1)']));
        $this->assertSame('tel:+390551234', Links::href(['kind' => 'phone', 'phone' => '+39 (055) 12-34']));
        $this->assertNull(Links::href(['kind' => 'page', 'path' => null]));
        $this->assertNull(Links::href(null));
    }

    public function test_a_page_has_markdown_and_structured_data(): void
    {
        config(['site.origin' => 'https://www.example.com']);
        $page = [
            '_type' => 'page',
            '_updatedAt' => '2026-12-24T09:00:00Z',
            'title' => 'Care *',
            'path' => '/care',
            'language' => Languages::default(),
            'text' => 'All about care',
            'sections' => [
                ['_type' => 'anything', 'heading' => 'Numbers', 'items' => [['value' => '12', 'label' => 'years']]],
                ['_type' => 'questions', 'heading' => 'Ask', 'items' => [['question' => 'Why?', 'body' => [self::block(['So'], ['style' => 'h2'])]]]],
                ['_type' => 'x', 'links' => [['kind' => 'page', 'path' => '/a', 'label' => 'A'], ['kind' => 'page', 'label' => 'Gone']]],
            ],
        ];
        $site = ['name' => 'Studio', 'metaDescription' => 'Gardens'];
        $this->assertSame(
            "# Care \\*\n\n> All about care\n\n## Numbers\n\n**12** years\n\n## Ask\n\n### Why?\n\n#### So\n\n"
            ."[A](https://www.example.com/a)\n\n---\n\nStudio: https://www.example.com/care\n",
            Markdown::page($page, $site),
        );
        $seo = Seo::page($page, $site);
        $this->assertSame('Care * | Studio', $seo['title']);
        $this->assertSame('https://www.example.com/care', $seo['canonical']);
        $this->assertSame('https://www.example.com/care.md', $seo['markdown']);
        $graph = Seo::structured($page, $site)['@graph'];
        $this->assertSame(['Organization', 'WebSite', 'WebPage', 'BreadcrumbList', 'FAQPage'], array_column($graph, '@type'));
        $this->assertSame('So', $graph[4]['mainEntity'][0]['acceptedAnswer']['text']);

        config(['site.password' => 'a:b']);
        $this->assertFalse(Seo::page($page, $site)['index']);
    }

    public function test_marks_nest_and_text_is_escaped(): void
    {
        $marks = [
            // A key can look like a number.
            ['_key' => '12', '_type' => 'textLink', 'kind' => 'url', 'url' => 'https://x.example/?a&"'],
            ['_key' => 'gone', '_type' => 'textLink', 'kind' => 'page'],
        ];
        $text = self::block([['see ', '12'], ["<this>\nnow", 'strong', '12'], ' or ', ['that', 'gone']], ['style' => 'h2', 'markDefs' => $marks]);
        $this->assertSame(
            '<h2><a href="https://x.example/?a&amp;&quot;">see <strong>&lt;this&gt;<br>now</strong></a> or <span>that</span></h2>',
            self::html([$text]),
        );
    }

    public function test_lists_nest_and_end_before_an_image(): void
    {
        $item = fn (string $text, string $kind, int $level): array => self::block([$text], ['listItem' => $kind, 'level' => $level]);
        $blocks = [
            $item('a', 'bullet', 1),
            $item('b', 'bullet', 2),
            $item('c', 'bullet', 1),
            $item('d', 'number', 1),
            ['_type' => 'media', 'kind' => 'image'],
            $item('e', 'bullet', 2),
        ];
        $this->assertSame(
            '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li></ol>[media]<ul><li><ul><li>e</li></ul></li></ul>',
            self::html($blocks),
        );
    }

    public function test_a_picture_is_cut_around_the_hotspot_and_inside_the_crop(): void
    {
        $asset = ['_id' => 'image-abc-1600x1200-png', 'url' => 'https://cdn.sanity.io/x.png', 'width' => 1600, 'height' => 1200];
        $picture = [
            'crop' => ['top' => 0.1, 'bottom' => 0.05, 'left' => 0.2, 'right' => 0],
            'hotspot' => ['x' => 0.7, 'y' => 0.4, 'width' => 0.3, 'height' => 0.3],
            'asset' => $asset,
        ];
        $source = Image::source($picture, 21 / 9) ?? [];
        $address = 'https://cdn.sanity.io/images/testproj/production/abc-1600x1200.png';
        $this->assertSame([1280, 549], [$source['width'], $source['height']]);
        $this->assertSame("{$address}?rect=320,206,1280,549&w=1280&h=549&fit=crop&auto=format", $source['src']);
        $this->assertStringStartsWith("{$address}?rect=320,207,1280,547&w=400&h=171", (string) $source['srcset']);
        $seed = Image::source(['asset' => [...$asset, 'url' => '/seed/pond.png']]) ?? [];
        $this->assertSame(['/seed/pond.png', null], [$seed['src'], $seed['srcset']]);
        $this->assertNull(Image::source(['asset' => null]));
    }

    #[DataProvider('dates')]
    public function test_dates_and_countries_follow_the_language(string $language, string $date, string $country): void
    {
        if (! isset(Languages::all()[$language])) {
            $this->markTestSkipped("no {$language}");
        }
        $this->assertSame($date, Languages::date('2026-10-12T23:30:00Z', $language));
        $this->assertSame($date, Languages::date('2026-10-12', $language));
        // PHP reads this word as a date.
        $this->assertSame('tomorrow', Languages::date('tomorrow', $language));
        $this->assertSame($country, Languages::country('IT', $language));
        $this->assertSame('Italy', Languages::country('Italy', $language));
    }

    /** @return list<array{string, string, string}> */
    public static function dates(): array
    {
        return [['en', 'October 12, 2026', 'Italy'], ['it', '12 ottobre 2026', 'Italia']];
    }

    public function test_an_address_is_encoded_and_decoded_like_in_a_browser(): void
    {
        $this->assertSame('/%C3%BCber/a%20b?x=1&y=(2)#c', Address::encode('/über/a b?x=1&y=(2)#c'));
        $this->assertSame('/über-uns', Address::clean('/%C3%BCber-uns/'));
        $this->assertSame('/a%2Fb', Address::clean('/a%2Fb'));
        $this->assertSame('/', Address::clean('/'));
        $this->assertNull(Address::decode('/%E0%A4%A'));
        $this->assertNull(Address::decode('/%E0%A4'));
        $this->assertNull(Address::decode('/%'));
    }
}
