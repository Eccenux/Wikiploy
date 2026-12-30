import { promises as fs } from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import DeployConfig from './DeployConfig.js';

/**
 * Strip `//` and `/* ... *\/` comments from JSONC text while preserving strings.
 * @param {string} text JSON or JSONC source.
 * @returns {string} Valid JSON text without comments.
 */
export function stripJsonComments(text) {
	let result = '';
	let inString = false;
	let inLineComment = false;
	let inBlockComment = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		const next = text[i + 1];

		if (inLineComment) {
			if (ch === '\n' || ch === '\r') {
				inLineComment = false;
				result += ch;
			}
			continue;
		}
		if (inBlockComment) {
			if (ch === '*' && next === '/') {
				inBlockComment = false;
				i++;
			}
			continue;
		}
		if (inString) {
			result += ch;
			if (ch === '\\' && i + 1 < text.length) {
				result += next;
				i++;
			} else if (ch === '"') {
				inString = false;
			}
			continue;
		}

		if (ch === '"') {
			inString = true;
			result += ch;
		} else if (ch === '/' && next === '/') {
			inLineComment = true;
			i++;
		} else if (ch === '/' && next === '*') {
			inBlockComment = true;
			i++;
		} else {
			result += ch;
		}
	}

	return result;
}

/**
 * Normalize a plain config entry into a DeployConfig instance.
 * Supports `source`/`destination` aliases alongside `src`/`dst`.
 * @param {object} entry Raw entry object.
 * @returns {DeployConfig}
 */
function normalizeEntry(entry) {
	if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
		throw new Error('Each deploy config entry must be an object.');
	}
	const src = entry.src ?? entry.source;
	if (typeof src !== 'string' || !src.trim()) {
		throw new Error('Each deploy config entry must specify a non-empty "src" (or "source") string.');
	}
	const dst = entry.dst ?? entry.destination;
	return new DeployConfig({
		...entry,
		src,
		dst,
	});
}

/**
 * Determine whether a plain object represents a single config entry rather than a target map.
 * @param {object} obj Candidate object.
 * @returns {boolean}
 */
function isSingleConfigEntry(obj) {
	return typeof obj.src === 'string' || typeof obj.source === 'string';
}

/**
 * Convert a raw declarative configuration into an array of DeployConfig instances.
 * Accepts:
 * - a single config object,
 * - an array of config objects,
 * - a named-target map (`{ dev: { ... } | [...], prod: { ... } | [...] }`).
 * @param {object | Array} rawConfig Parsed configuration value.
 * @param {string} [targetName] Optional target name when using a named-target map.
 * @returns {DeployConfig[]}
 */
export function parseDeployConfigs(rawConfig, targetName = '') {
	if (!rawConfig || typeof rawConfig !== 'object') {
		throw new Error('Deploy configuration must be an object or array.');
	}

	if (Array.isArray(rawConfig)) {
		return rawConfig.map(normalizeEntry);
	}

	if (isSingleConfigEntry(rawConfig)) {
		if (targetName) {
			throw new Error(`Target "${targetName}" requested, but configuration does not define named targets.`);
		}
		return [normalizeEntry(rawConfig)];
	}

	if (targetName) {
		if (!Object.prototype.hasOwnProperty.call(rawConfig, targetName)) {
			throw new Error(`Deploy target "${targetName}" was not found in configuration.`);
		}
		const target = rawConfig[targetName];
		return Array.isArray(target) ? target.map(normalizeEntry) : [normalizeEntry(target)];
	}

	const entries = [];
	for (const target of Object.values(rawConfig)) {
		if (Array.isArray(target)) {
			entries.push(...target.map(normalizeEntry));
		} else {
			entries.push(normalizeEntry(target));
		}
	}
	return entries;
}

/**
 * Load declarative deploy configurations from a `.json`, `.jsonc`, `.js`, `.mjs`, or `.cjs` file.
 * @param {string} filePath Path to the configuration file.
 * @param {string} [targetName] Optional named target (e.g. "dev" or "prod").
 * @returns {Promise<DeployConfig[]>}
 */
export async function loadDeployConfigs(filePath, targetName = '') {
	const resolved = path.resolve(filePath);
	const ext = path.extname(resolved).toLowerCase();

	if (ext === '.json' || ext === '.jsonc') {
		const rawText = await fs.readFile(resolved, 'utf8');
		const parsed = JSON.parse(stripJsonComments(rawText));
		return parseDeployConfigs(parsed, targetName);
	}

	if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
		const mod = await import(pathToFileURL(resolved).href);
		const rawConfig = mod.default ?? mod;
		return parseDeployConfigs(rawConfig, targetName);
	}

	throw new Error(`Unsupported config file extension "${ext}". Use .json, .jsonc, .js, .mjs, or .cjs.`);
}
