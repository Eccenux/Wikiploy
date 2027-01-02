import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, it } from 'vitest';
import { assert } from 'chai';
import DeployConfig from '../src/DeployConfig.js';
import { loadDeployConfigs, parseDeployConfigs, stripJsonComments } from '../src/configLoader.js';

const tempDirs = [];

async function makeTempDir() {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wikiploy-config-'));
	tempDirs.push(dir);
	return dir;
}

afterEach(async function () {
	while (tempDirs.length) {
		const dir = tempDirs.pop();
		await fs.rm(dir, { recursive: true, force: true });
	}
});

describe('configLoader', function () {
	describe('stripJsonComments', function () {
		it('should remove line and block comments while preserving URLs and escaped quotes', function () {
			const input = [
				'{',
				'  // line comment',
				'  "site": "https://test.wikipedia.org", /* inline block */',
				'  "summary": "escaped \\"quote\\" // not a comment"',
				'  /* multi-line',
				'     comment */',
				'}',
			].join('\n');
			const parsed = JSON.parse(stripJsonComments(input));
			assert.equal(parsed.site, 'https://test.wikipedia.org');
			assert.equal(parsed.summary, 'escaped "quote" // not a comment');
		});
	});

	describe('parseDeployConfigs', function () {
		it('should parse a single config object with source/destination aliases', function () {
			const configs = parseDeployConfigs({
				source: 'src/app.js',
				destination: 'User:Demo/app.js',
				site: 'test.wikipedia.org',
				nowiki: true,
			});
			assert.equal(configs.length, 1);
			assert.instanceOf(configs[0], DeployConfig);
			assert.equal(configs[0].src, 'src/app.js');
			assert.equal(configs[0].dst, 'User:Demo/app.js');
			assert.equal(configs[0].site, 'test.wikipedia.org');
			assert.isTrue(configs[0].nowiki);
		});

		it('should parse an array of config objects using native src/dst fields', function () {
			const configs = parseDeployConfigs([
				{ src: 'a.js', dst: '~/a.js' },
				{ src: 'b.css', dst: 'User:Demo/b.css', site: 'en.wikipedia.org' },
			]);
			assert.equal(configs.length, 2);
			assert.equal(configs[0].src, 'a.js');
			assert.equal(configs[0].dst, '~/a.js');
			assert.equal(configs[1].site, 'en.wikipedia.org');
		});

		it('should select a named target or flatten all targets', function () {
			const map = {
				dev: { site: 'test.wikipedia.org', source: 'src/xyz.js', destination: 'User:Demo/xyz.js' },
				prod: [
					{ site: 'en.wikipedia.org', src: 'dist/xyz.js', dst: '~/xyz.js' },
				],
			};
			const devConfigs = parseDeployConfigs(map, 'dev');
			assert.equal(devConfigs.length, 1);
			assert.equal(devConfigs[0].site, 'test.wikipedia.org');

			const allConfigs = parseDeployConfigs(map);
			assert.equal(allConfigs.length, 2);
			assert.equal(allConfigs[0].src, 'src/xyz.js');
			assert.equal(allConfigs[1].src, 'dist/xyz.js');
		});

		it('should reject unknown targets and entries without src/source', function () {
			assert.throws(() => parseDeployConfigs({ dev: { src: 'a.js' } }, 'staging'), /staging/);
			assert.throws(() => parseDeployConfigs({ src: 'a.js' }, 'dev'), /named targets/);
			assert.throws(() => parseDeployConfigs([{}]), /src/);
		});
	});

	describe('loadDeployConfigs', function () {
		it('should load .json, .jsonc, and .mjs configuration files', async function () {
			const dir = await makeTempDir();

			const jsonFile = path.join(dir, 'wikiploy.json');
			await fs.writeFile(jsonFile, JSON.stringify({ src: 'dist/a.js', site: 'pl.wikipedia.org' }), 'utf8');
			const fromJson = await loadDeployConfigs(jsonFile);
			assert.equal(fromJson.length, 1);
			assert.equal(fromJson[0].src, 'dist/a.js');

			const jsoncFile = path.join(dir, 'wikiploy.jsonc');
			await fs.writeFile(jsoncFile, '{\n// dev target\n"dev": { "source": "src/b.js", "site": "test.wikipedia.org" }\n}', 'utf8');
			const fromJsonc = await loadDeployConfigs(jsoncFile, 'dev');
			assert.equal(fromJsonc.length, 1);
			assert.equal(fromJsonc[0].src, 'src/b.js');
			assert.equal(fromJsonc[0].site, 'test.wikipedia.org');

			const mjsFile = path.join(dir, 'wikiploy.config.mjs');
			await fs.writeFile(mjsFile, 'export default [{ src: "src/c.js", summary: () => "custom" }];\n', 'utf8');
			const fromMjs = await loadDeployConfigs(mjsFile);
			assert.equal(fromMjs.length, 1);
			assert.equal(fromMjs[0].summary(), 'custom');
		});

		it('should reject unsupported file extensions', async function () {
			const dir = await makeTempDir();
			const yamlFile = path.join(dir, 'wikiploy.yml');
			await fs.writeFile(yamlFile, 'src: a.js\n', 'utf8');
			let err = null;
			try {
				await loadDeployConfigs(yamlFile);
			} catch (e) {
				err = e;
			}
			assert.isNotNull(err);
			assert.match(err.message, /Unsupported config file extension/);
		});
	});
});
