<?php

namespace App\Http\Controllers;

use App\Site\Address;
use App\Site\Content;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\Cookie;

/** Shows drafts to an editor who comes from the Studio. */
final class PreviewController
{
    public const COOKIE = 'site-preview';

    /**
     * The same check as `@sanity/preview-url-secret`: a secret that Sanity made for one signed-in editor in the
     * last hour, or the one of a shared preview.
     */
    private const IS_VALID = <<<'GROQ'
        count(*[_type == "sanity.previewUrlSecret" && secret == $secret
            && dateTime(_updatedAt) > dateTime(now()) - 3600]
          + *[_id == "sanity-preview-url-secret.share-access" && _type == "sanity.previewUrlShareAccess"
            && secret == $secret]) > 0
        GROQ;

    /** The Studio opens this. */
    public function enable(Request $request): Response
    {
        $token = config('site.read_token');
        if (! $token) {
            return response('SANITY_READ_TOKEN is missing', 503);
        }
        $secret = $request->string('sanity-preview-secret')->toString();
        if (trim($secret) === '' || Content::ask('2025-02-19', 'raw', self::IS_VALID, ['secret' => $secret]) !== true) {
            return response('Wrong secret', 401);
        }

        return $this->go($request->string('sanity-preview-pathname')->toString(), 307, self::proof($token));
    }

    /** The Studio opens the address, the bar on the page sends a form. */
    public function disable(): Response
    {
        return $this->go('/', 303, '');
    }

    public static function isPreview(Request $request): bool
    {
        $token = config('site.read_token');

        return $token && hash_equals(self::proof($token), (string) $request->cookies->get(self::COOKIE));
    }

    /** Nobody can make this value without the read token. A new token ends every preview. */
    public static function proof(string $token): string
    {
        return hash_hmac('sha256', 'preview', $token);
    }

    /** Only the path of the address is used, so it cannot lead to another site. */
    public static function path(string $address): string
    {
        $path = (string) preg_replace('~^[a-z][a-z0-9+.-]*://[^/]*|[?#].*$~is', '', $address);

        return substr(Address::full('/'.ltrim($path, '/\\')), strlen(config('site.origin')));
    }

    private function go(string $address, int $status, string $proof): Response
    {
        // The Studio can be on another domain, and it shows the site in a frame.
        $secure = str_starts_with(config('site.origin'), 'https:');
        $cookie = new Cookie(
            self::COOKIE,
            $proof,
            $proof === '' ? 1 : 0,
            secure: $secure,
            sameSite: $secure ? Cookie::SAMESITE_NONE : Cookie::SAMESITE_LAX,
            partitioned: $secure,
        );

        return response('', $status, ['location' => self::path($address)])->withCookie($cookie);
    }
}
