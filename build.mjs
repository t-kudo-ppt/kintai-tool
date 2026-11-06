// ビルドスクリプト: node build.mjs [--watch]
import { build, context } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

const watch = process.argv.includes('--watch');

const options = {
    entryPoints: {
        content: 'src/content/content.ts',
        'page-bridge': 'src/content/page-bridge.ts',
        options: 'src/options/options.ts',
    },
    outdir: 'dist',
    bundle: true,
    format: 'iife',
    target: 'chrome111',
    logLevel: 'info',
};

const STATIC_FILES = [
    ['src/options/options.html', 'dist/options.html'],
    ['src/options/options.css', 'dist/options.css'],
];

const copyStatic = async () => {
    await mkdir('dist', { recursive: true });
    await Promise.all(STATIC_FILES.map(([from, to]) => copyFile(from, to)));
};

await copyStatic();

if (watch) {
    const ctx = await context(options);
    await ctx.watch();
    console.log('watching... (HTML/CSS の変更は再実行で反映)');
} else {
    await build(options);
}
