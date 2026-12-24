<?php

namespace App\Http\Controllers;

use App\Site\SharedCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Clears the cache when Sanity says that something was published, changed or deleted. */
final class WebhookController
{
    /** The filter in scripts/setup.mjs leaves out drafts and messages from the contact form. */
    public function __invoke(Request $request): JsonResponse
    {
        $secret = config('site.webhook_secret');
        if (! $secret) {
            return response()->json(['error' => 'SANITY_WEBHOOK_SECRET is missing'], 503);
        }
        if (! self::isSigned($secret, (string) $request->headers->get('sanity-webhook-signature'), $request->getContent())) {
            return response()->json(['error' => 'Wrong signature'], 401);
        }
        SharedCache::clear();

        return response()->json(['cleared' => true]);
    }

    /** The header is `t=TIME,v1=SIGNATURE`, and the signature covers `TIME.BODY`. */
    public static function isSigned(string $secret, string $signature, string $body): bool
    {
        if (! preg_match('/^t=(\d+)[, ]+v1=([^, ]+)$/', trim($signature), $found)) {
            return false;
        }
        $wanted = base64_encode(hash_hmac('sha256', "{$found[1]}.{$body}", $secret, true));

        return hash_equals(rtrim(strtr($wanted, '+/', '-_'), '='), $found[2]);
    }
}
