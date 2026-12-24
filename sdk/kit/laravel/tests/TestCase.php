<?php

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as LaravelTestCase;

/** The site with its real languages, and without the settings of this computer. */
abstract class TestCase extends LaravelTestCase
{
    public function createApplication(): Application
    {
        /** @var Application $app */
        $app = require dirname(__DIR__).'/bootstrap/app.php';
        $app->loadEnvironmentFrom('.env.example');
        $app->make(Kernel::class)->bootstrap();
        config(['site.project' => 'testproj', 'site.api' => 'https://sanity.test']);

        return $app;
    }
}
