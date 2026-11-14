<?php

namespace Tests\Support;

use App\Core\Tenancy\TenantModel;
use Symfony\Component\Finder\Finder;

/** Finds every concrete TenantModel in app/ and tests/Support and the table it maps to. */
final class TenantModels
{
    /** @return array<class-string, string> class => table */
    public static function all(): array
    {
        $found = [];

        foreach (['app' => 'App', 'tests/Support' => 'Tests\\Support'] as $dir => $namespace) {
            foreach (Finder::create()->files()->name('*.php')->in(base_path($dir)) as $file) {
                $relative = str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());
                $class = $namespace.'\\'.$relative;

                if (class_exists($class) && is_subclass_of($class, TenantModel::class) && ! (new \ReflectionClass($class))->isAbstract()) {
                    $found[$class] = (new $class)->getTable();
                }
            }
        }

        return $found;
    }

    /** @return list<string> */
    public static function tables(): array
    {
        return array_values(array_unique(self::all()));
    }
}
