<?php

namespace Tests\Unit;

use App\Http\Controllers\ContactController;
use App\Http\Controllers\PreviewController;
use App\Http\Controllers\WebhookController;
use App\Http\Middleware\Gate;
use App\Site\Content;
use App\Site\Destination;
use App\Site\Languages;
use App\Site\SharedCache;
use Illuminate\Http\Client\Request as SanityRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\HttpFoundation\HeaderBag;
use Tests\TestCase;

/** What happens to a request: destination, password, webhook, cache, redirects, form and preview. */
class RequestsTest extends TestCase
{
    private const PERSON = ['name' => " Ana\nBell ", 'email' => 'ana@example.com', 'message' => 'Hello there'];

    /** @param  array<string, string>  $headers */
    private static function to(string $path, array $headers = [], string $query = ''): Destination
    {
        return Destination::of($path, $query, new HeaderBag($headers));
    }

    #[DataProvider('accepts')]
    public function test_only_a_client_that_prefers_markdown_gets_it(?string $accept, bool $wanted): void
    {
        $this->assertSame($wanted, Destination::wantsMarkdown($accept));
    }

    /** @return list<array{?string, bool}> */
    public static function accepts(): array
    {
        return [
            ['text/markdown', true],
            ['text/markdown, text/html;q=0.9', true],
            ['text/html, text/markdown;q=0.5', false],
            ['text/markdown;q=0', false],
            ['text/html,application/xhtml+xml,*/*;q=0.8', false],
            [null, false],
        ];
    }

    public function test_addresses_go_to_the_right_place(): void
    {
        $this->assertEquals(new Destination('markdown', '/about'), self::to('/about.md'));
        $this->assertEquals(new Destination('markdown', '/'), self::to('/index.md'));
        $this->assertEquals(new Destination('file', 'llms.txt', language: Languages::default()), self::to('/llms.txt'));
        // A redirect stays on this site.
        $this->assertEquals(new Destination('redirect', '/about', 308), self::to('/about/'));
        $types = [
            '/api/contact' => 'pass',
            '/studio/structure' => 'pass',
            '/logo.svg' => 'pass',
            '/about' => 'page',
            '/none/llms.txt' => 'page',
            '/%E0%A4%A' => 'invalid',
            '//evil.example/' => 'invalid',
            '/\\evil.example/x' => 'invalid',
        ];
        $this->assertSame($types, array_map(fn (string $path): string => self::to($path)->type, array_combine(array_keys($types), array_keys($types))));
    }

    public function test_the_homepage_follows_the_browser_language_only_on_arrival(): void
    {
        [$default, $other] = [...array_keys(Languages::public()), null];
        if ($other === null) {
            $this->markTestSkipped('one language');
        }
        $headers = ['accept-language' => "{$other}-XX,{$default};q=0.5"];
        $this->assertEquals(new Destination('redirect', "/{$other}?a=1", 307), self::to('/', $headers, 'a=1'));
        $this->assertSame('page', self::to('/', [...$headers, 'sec-fetch-site' => 'same-origin'])->type);
        $this->assertSame('page', self::to('/about', $headers)->type);
        $this->assertEquals(new Destination('redirect', '/about', 308), self::to("/{$default}/about"));
        $this->assertEquals(new Destination('redirect', '/evil.example/x', 308), self::to("/{$default}//evil.example/x"));
    }

    /** @param  list<string>  $available */
    #[DataProvider('visitors')]
    public function test_the_best_language_wins_not_the_first(?string $header, array $available, ?string $best): void
    {
        $this->assertSame($best, Destination::preferredLanguage($header, $available));
    }

    /** @return list<array{?string, list<string>, ?string}> */
    public static function visitors(): array
    {
        return [
            ['fr;q=0.9, it;q=0.8, en;q=0.2', ['en', 'it'], 'it'],
            ['sr-Latn-RS', ['en', 'sr', 'sr-Latn'], 'sr-Latn'],
            ['sr-RS', ['en', 'sr-Latn'], 'sr-Latn'],
            ['de', ['en', 'it'], null],
            ['*', ['en', 'it'], null],
            [null, ['en', 'it'], null],
        ];
    }

    public function test_the_password_is_asked_everywhere_except_on_the_signed_webhook(): void
    {
        $basic = fn (string $text): string => 'Basic '.base64_encode($text);
        $this->assertTrue(Gate::allowed('/', ''));
        config(['site.password' => 'client:p:ä']);
        $this->assertTrue(Gate::allowed('/', $basic('client:p:ä')));
        $this->assertFalse(Gate::allowed('/', ''));
        $this->assertFalse(Gate::allowed('/', $basic('client:')));
        $this->assertFalse(Gate::allowed('/', 'Basic a'));
        $this->assertTrue(Gate::allowed('/api/revalidate', ''));
        $this->get('/icon.svg')->assertStatus(401);
        // Laravel would find the webhook at this address too.
        $this->get('/index.php/api/revalidate')->assertStatus(401);
    }

    public function test_the_webhook_refuses_a_message_without_a_signature(): void
    {
        // Made with encodeSignatureHeader("{}", 1700000000000, "secret") of @sanity/webhook.
        $good = 't=1700000000000,v1=g5khbRESh-O7KOJcD08x3_34McaMnuK5bC9nybgdNBs';
        $this->assertTrue(WebhookController::isSigned('secret', $good, '{}'));
        $this->assertFalse(WebhookController::isSigned('secret', $good, '{ }'));
        $this->assertFalse(WebhookController::isSigned('other', $good, '{}'));
        $this->assertFalse(WebhookController::isSigned('secret', '', '{}'));
        $this->post('/api/revalidate')->assertStatus(503);
        config(['site.webhook_secret' => 'secret']);
        $this->post('/api/revalidate')->assertStatus(401);
    }

    public function test_an_answer_from_before_a_publish_is_not_kept(): void
    {
        $texts = ['old', 'new', 'an hour later'];
        Http::fake(function () use (&$texts) {
            $text = array_shift($texts);
            if ($text === 'old') {
                // The publish arrives while the site waits for this answer.
                SharedCache::clear();
            }

            return Http::response(['result' => ['name' => $text]]);
        });
        $this->assertSame('old', Content::site('en')['name'] ?? null);
        $this->assertSame('new', Content::site('en')['name'] ?? null);
        // Reading does not make the hour longer.
        $this->travel(40)->minutes();
        $this->assertSame('new', Content::site('en')['name'] ?? null);
        $this->travel(40)->minutes();
        $this->assertSame('an hour later', Content::site('en')['name'] ?? null);
    }

    public function test_a_missing_page_is_asked_for_again_and_a_broken_answer_is_an_error(): void
    {
        Http::fakeSequence()->push(['result' => null])->push(['result' => ['title' => 'Here']])->push('<html>', 200);
        $this->assertNull(Content::page('/new'));
        $this->assertSame('Here', Content::page('/new')['title'] ?? null);
        $this->expectExceptionMessage('without a result');
        Content::page('/other');
    }

    public function test_a_redirect_works_with_and_without_a_slash_at_the_end(): void
    {
        Http::fake(fn (SanityRequest $request) => Http::response(['result' => [
            ['from' => '/blog/', 'to' => '/über', 'permanent' => null],
            ['from' => '/away', 'to' => '//evil.example', 'permanent' => null],
            ['from' => '/soon', 'to' => 'https://example.com/a%20b', 'permanent' => false],
        ]]));
        $this->assertSame(['/%C3%BCber', true], Content::redirect('/blog'));
        $this->assertNull(Content::redirect('/away'));
        $this->assertSame(['https://example.com/a%20b', false], Content::redirect('/soon'));
        $this->assertNull(Content::redirect('/nothing'));
    }

    public function test_the_form_accepts_people_and_slows_down_everybody_else(): void
    {
        $this->assertSame('Ana Bell', ContactController::readMessage(self::PERSON)['name'] ?? null);
        $wrong = [
            ['email' => 'ana'],
            ['email' => "a@b.co\nBcc: c@d.co"],
            ['message' => 'Hi'],
            ['name' => ''],
            ['message' => str_repeat('x', 5001)],
        ];
        foreach ($wrong as $fields) {
            $this->assertNull(ContactController::readMessage([...self::PERSON, ...$fields]));
        }
        // The limit counts letters, not bytes.
        $this->assertNotNull(ContactController::readMessage([...self::PERSON, 'message' => str_repeat('ж', 5000)]));
        $this->assertFalse(ContactController::looksAutomatic(self::PERSON));
        $this->assertTrue(ContactController::looksAutomatic(['website' => 'x']));
        $this->assertTrue(ContactController::looksAutomatic(['took' => '900']));
        $this->assertFalse(ContactController::looksAutomatic(['took' => '9000']));

        $answers = array_map(fn (): bool => ContactController::tooMany('192.0.2.1'), range(1, 7));
        $this->assertSame([false, false, false, false, false, true, true], $answers);
        $this->travel(11)->minutes();
        $this->assertFalse(ContactController::tooMany('192.0.2.1'));
    }

    public function test_a_form_comes_from_this_site_and_goes_back_to_it(): void
    {
        $from = function (string $origin, string $host): bool {
            $request = Request::create('/');
            $request->headers->add(['origin' => $origin, 'host' => $host]);

            return ContactController::sameSite($request);
        };
        $this->assertTrue($from('http://example.com:3000', 'example.com:3000'));
        $this->assertFalse($from('https://evil.example', 'example.com'));
        $this->assertFalse($from('null', 'example.com'));
        $this->assertTrue(ContactController::isPage('/it/über'));
        foreach (['//evil.example', 'https://evil.example', '/a b', '/\\evil.example', "/a\n"] as $path) {
            $this->assertFalse(ContactController::isPage($path), $path);
        }
    }

    public function test_a_form_has_a_limit_also_without_a_length_in_the_header(): void
    {
        $sized = fn (int $size): bool => ContactController::isTooLarge(Request::create('/', 'POST', ['message' => str_repeat('x', $size)]));
        $this->assertFalse($sized(20));
        $this->assertTrue($sized(70_000));
        $this->assertTrue(ContactController::isTooLarge(Request::create('/', 'POST', server: ['CONTENT_LENGTH' => '70000'])));
    }

    public function test_a_message_that_nobody_receives_does_not_look_sent(): void
    {
        config(['logging.default' => 'null']);
        $send = fn () => $this->post('/api/contact', self::PERSON, ['origin' => 'http://localhost', 'accept' => 'application/json']);
        $send()->assertStatus(502)->assertJson(['sent' => false]);

        config(['site.write_token' => 'token']);
        Http::fakeSequence()->push(['error' => 'no'], 403)->push(['results' => []]);
        $send()->assertStatus(502);
        $send()->assertStatus(200)->assertJson(['sent' => true]);
        Http::assertSent(fn (SanityRequest $request): bool => str_starts_with($request['mutations'][0]['create']['_id'], 'submission.'));
    }

    public function test_a_preview_needs_the_read_token_and_stays_on_the_site(): void
    {
        $isPreview = fn (string $value): bool => PreviewController::isPreview(Request::create('/', cookies: [PreviewController::COOKIE => $value]));
        $this->assertFalse($isPreview(PreviewController::proof('')));
        config(['site.read_token' => 'token']);
        $this->assertTrue($isPreview(PreviewController::proof('token')));
        $this->assertFalse($isPreview(PreviewController::proof('other')));
        $this->assertFalse($isPreview(''));

        $this->assertSame('/it/chi%20siamo', PreviewController::path('https://evil.example/it/chi siamo?x=1'));
        $this->assertSame('/%C3%BCber', PreviewController::path('/%C3%BCber'));
        $this->assertSame('/evil.example', PreviewController::path('//evil.example'));
        $this->assertSame('/evil.example', PreviewController::path('/\\evil.example'));
        $this->assertSame('/', PreviewController::path(''));
    }
}
