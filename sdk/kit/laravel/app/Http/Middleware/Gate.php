<?php

namespace App\Http\Middleware;

use App\Site\Address;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** The password for the whole site, and the headers of every answer. */
final class Gate
{
    /** The Studio shows the site in a frame on the same origin. */
    private const HEADERS = [
        'x-content-type-options' => 'nosniff',
        'referrer-policy' => 'strict-origin-when-cross-origin',
        'x-frame-options' => 'SAMEORIGIN',
        'permissions-policy' => 'camera=(), geolocation=()',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = self::allowed(Address::raw($request), (string) $request->headers->get('authorization'))
            ? $next($request)
            : response('Password required', 401, [
                'content-type' => 'text/plain; charset=utf-8',
                'www-authenticate' => 'Basic realm="Preview", charset="UTF-8"',
                'cache-control' => 'no-store',
            ]);
        $response->headers->add(self::HEADERS);

        return $response;
    }

    /** With SITE_PASSWORD="user:password" the whole site asks for it. */
    public static function allowed(string $path, string $authorization): bool
    {
        $password = config('site.password');
        // Sanity signs its request to the webhook itself.
        if (! $password || $path === '/api/revalidate') {
            return true;
        }
        $given = preg_match('/^basic +(\S+)$/i', $authorization, $found) ? (string) base64_decode($found[1]) : '';

        // Hashes have one length, so the time says nothing about the length of the password either.
        return hash_equals(hash('sha256', $password), hash('sha256', $given));
    }
}
