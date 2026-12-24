<?php

namespace App\Http\Controllers;

use App\Site\Address;
use App\Site\Languages;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Throwable;

/** The contact form: checks, then saves the message in Sanity and sends an email. */
final class ContactController
{
    /** Room for the longest message in every script, also in the longer encoding of a form without JavaScript. */
    private const MAX_BYTES = 60_000;

    /** The outcome is the key in src/i18n and the ID on the page. */
    private const STATUS = ['formSent' => 200, 'formInvalid' => 400, 'formTooMany' => 429, 'formFailed' => 502];

    private const PER_WINDOW = 5;

    private const WINDOW = 600;

    public function __invoke(Request $request): Response|JsonResponse
    {
        if (! self::sameSite($request)) {
            return response('Not allowed', 403);
        }
        if (self::isTooLarge($request)) {
            return response('Not allowed', 400);
        }
        $form = array_filter($request->request->all(), is_string(...));
        $language = isset(Languages::all()[$form['language'] ?? '']) ? $form['language'] : Languages::default();
        $page = self::isPage($form['page'] ?? '') ? $form['page'] : '/';
        $address = (string) $request->ip();
        $message = self::readMessage($form);

        $outcome = match (true) {
            ! $message => 'formInvalid',
            // A bot learns nothing from the answer.
            self::looksAutomatic($form) => 'formSent',
            self::tooMany($address) => 'formTooMany',
            self::isHuman($form, $address) => self::deliver([...$message, 'page' => $page, 'language' => $language]),
            default => 'formFailed',
        };

        $headers = ['cache-control' => 'no-store'];
        if (str_contains((string) $request->headers->get('accept'), 'application/json')) {
            $answer = ['sent' => $outcome === 'formSent', 'message' => __($outcome, locale: $language)];

            return response()->json($answer, self::STATUS[$outcome], $headers);
        }

        // Without JavaScript the browser goes back to the page, which shows the matching sentence.
        return response('', 303, [...$headers, 'location' => Address::encode($page)."#{$outcome}"]);
    }

    /**
     * @param  array<string, string>  $form
     * @return array{name: string, email: string, message: string}|null
     */
    public static function readMessage(array $form): ?array
    {
        $field = function (string $name, int $longest) use ($form): string {
            $value = mb_scrub($form[$name] ?? '', 'UTF-8');

            return mb_strlen($value) <= $longest ? Str::trim($value) : '';
        };
        $message = ['name' => Str::squish($field('name', 120)), 'email' => $field('email', 254), 'message' => $field('message', 5000)];
        $isEmail = preg_match('/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/Du', $message['email']);

        return $message['name'] !== '' && $isEmail && mb_strlen($message['message']) >= 5 ? $message : null;
    }

    /**
     * People leave the hidden field empty and need longer than two seconds.
     *
     * @param  array<string, string>  $form
     */
    public static function looksAutomatic(array $form): bool
    {
        $took = $form['took'] ?? null;

        return ($form['website'] ?? '') !== '' || ($took !== null && (trim($took) === '' || is_numeric($took)) && (float) $took < 2000);
    }

    /** The count is shared by all PHP processes. A publish in Sanity clears it with the cache, which does no harm. */
    public static function tooMany(string $address): bool
    {
        return ! RateLimiter::attempt("contact:{$address}", self::PER_WINDOW, fn (): bool => true, self::WINDOW);
    }

    public static function sameSite(Request $request): bool
    {
        $host = $request->headers->get('x-forwarded-host') ?? $request->headers->get('host');

        return $host && preg_match('~^https?://(.+)$~', (string) $request->headers->get('origin'), $found) && $found[1] === $host;
    }

    public static function isPage(string $path): bool
    {
        return (bool) preg_match('~^/(?!/)[^\s?#\\\\]{0,300}$~Du', $path);
    }

    /**
     * PHP reads the body before the site starts, up to `post_max_size`. The header with the size can be missing,
     * so what arrived counts.
     */
    public static function isTooLarge(Request $request): bool
    {
        $size = strlen(serialize($request->request->all()));
        $files = $request->allFiles();
        array_walk_recursive($files, function (UploadedFile $file) use (&$size): void {
            $size += $file->getSize();
        });

        return max($size, (int) $request->server('CONTENT_LENGTH')) > self::MAX_BYTES;
    }

    /** @param  array<string, string>  $form */
    private static function isHuman(array $form, string $address): bool
    {
        $secret = config('site.turnstile.secret');
        if (! $secret) {
            return true;
        }
        $body = ['secret' => $secret, 'response' => $form['cf-turnstile-response'] ?? '', 'remoteip' => $address];

        return rescue(
            fn (): bool => Http::asForm()->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', $body)->json('success') === true,
            false,
        );
    }

    /** @param  array{name: string, email: string, message: string, page: string, language: string}  $message */
    private static function deliver(array $message): string
    {
        $results = array_map(self::attempt(...), [fn (): bool => self::save($message), fn (): bool => self::send($message)]);
        if (in_array(true, $results, true)) {
            return 'formSent';
        }
        // `npm run dev`, with nothing configured.
        if (config('app.debug') && $results === [false, false]) {
            Log::info('Contact form works. Connect Sanity or Resend to receive messages (see .env.example).');

            return 'formSent';
        }
        // A message nobody receives must not look sent.
        Log::error('Contact form: set SANITY_WRITE_TOKEN, or RESEND_API_KEY with CONTACT_FROM and CONTACT_TO.');

        return 'formFailed';
    }

    /**
     * Whether the message arrived, or null after an error.
     *
     * @param  Closure(): bool  $work
     */
    private static function attempt(Closure $work): ?bool
    {
        try {
            return $work();
        } catch (Throwable $error) {
            Log::error('Contact form: '.$error->getMessage());

            return null;
        }
    }

    /**
     * False when the site has no key for it.
     *
     * @param  array{name: string, email: string, message: string, page: string, language: string}  $message
     */
    private static function save(array $message): bool
    {
        $token = config('site.write_token');
        if (! $token || ! config('site.project')) {
            return false;
        }
        // The dot in the ID keeps the message private, also in a public dataset.
        $document = ['_id' => 'submission.'.Str::uuid(), '_type' => 'submission', ...$message];
        $address = config('site.api').'/v'.config('site.version').'/data/mutate/'.config('site.dataset');
        Http::withToken($token)->post($address, ['mutations' => [['create' => $document]]])->throw();

        return true;
    }

    /**
     * False when the site has no key for it.
     *
     * @param  array{name: string, email: string, message: string, page: string, language: string}  $message
     */
    private static function send(array $message): bool
    {
        ['key' => $key, 'from' => $from, 'to' => $to] = config('site.mail');
        if (! $key || ! $from || ! $to) {
            return false;
        }
        Http::withToken($key)->post('https://api.resend.com/emails', [
            'from' => $from,
            'to' => [$to],
            'reply_to' => $message['email'],
            'subject' => "{$message['name']} ({$message['page']})",
            'text' => "{$message['message']}\n\n{$message['name']}\n{$message['email']}",
        ])->throw();

        return true;
    }
}
