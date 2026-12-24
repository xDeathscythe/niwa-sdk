<?php

namespace App\Site;

use Closure;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/** Answers of other services, shared by all PHP processes. */
final class SharedCache
{
    /**
     * Every clearing starts a new generation. An answer that was asked for before it is saved under the old
     * one, where nobody looks.
     */
    private const GENERATION = 'generation';

    /** Keeps an answer for some seconds. Null is not kept, because any visitor can ask for pages that do not exist. */
    public static function remember(string $key, int $seconds, Closure $make): mixed
    {
        $generation = Cache::rememberForever(self::GENERATION, fn (): string => Str::random());
        $key = "{$generation}:{$key}";

        return Cache::get($key) ?? tap($make(), function (mixed $value) use ($key, $seconds): void {
            if ($value !== null) {
                Cache::put($key, $value, $seconds);
            }
        });
    }

    public static function clear(): void
    {
        Cache::forever(self::GENERATION, Str::random());
        // Nothing depends on this. It frees the space of the old generation.
        Cache::flush();
    }
}
